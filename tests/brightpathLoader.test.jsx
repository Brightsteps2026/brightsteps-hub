import { it, expect } from "vitest";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { supabase } from "../src/lib/supabaseClient";
import { AdminStarter } from "../src/BrightPath";
import starter from "../src/data/brightpathStarter.json";
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

it("new content is completed after an interruption, and never added twice", async () => {
  const db = { bp_skills: [], bp_items: [] };
  let stopAfter = 1, writes = 0;
  // like the database: fields of a picture come back in another order
  const flip = (r) => ({ ...r, visual: r.visual ? Object.fromEntries(Object.entries(r.visual).reverse()) : null });
  supabase.from = (t) => ({
    select: () => ({
      order: () => ({ range: async (a, b) => ({ data: db[t].slice(a, b + 1).map(flip), error: null }) }),
      then: (ok) => ok({ data: db[t].slice(), error: null })
    }),
    upsert: async (rows) => { rows.forEach((r) => db[t].push({ ...r, id: `s${db[t].length}` })); return { error: null }; },
    insert: async (rows) => { if (writes >= stopAfter) return { error: new Error("page closed") }; writes += 1; db[t].push(...rows); return { error: null }; }
  });
  const total = starter.skills.reduce((n, s) => n + s.items.length, 0);
  const open = async () => {
    const h = document.createElement("div"); const r = createRoot(h);
    await act(async () => { r.render(<AdminStarter />); });
    await act(async () => { await new Promise((x) => setTimeout(x, 300)); });
    const text = h.textContent; await act(async () => r.unmount()); return text;
  };
  await open();
  expect(db.bp_items.length).toBe(300);
  stopAfter = 1000;
  expect(await open()).toMatch(/ready for you to review/);
  expect(db.bp_items.length).toBe(total);
  await open();
  expect(db.bp_items.length).toBe(total);
  expect(db.bp_skills.length).toBe(starter.skills.length);
});

// Canteen and school bus registrations 2027-2028: 4 payments, never on a tuition date; the office preview saves nothing.
import { describe, it, expect, vi, afterEach } from "vitest";
import { createRoot } from "react-dom/client";
import { act } from "react";
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const db = vi.hoisted(() => ({ rpc: null, open: false, lang: "en" }));
vi.mock("../src/lib/i18n", () => ({ useLanguage: () => ({ language: db.lang }) }));
vi.mock("../src/lib/supabaseClient", () => ({ supabase: {
  from: (t) => {
    const one = { reg_open: false, reg_year: "2027-2028", reg_deadline: null, annual_fee: 450000 };
    const many = { students: [{ id: "s1", full_name: "Awa K", first_name: "Awa", last_name: "K", grade: "Grade 4" }] }[t] || [];
    const q = { select: () => q, eq: () => q, is: () => q, order: () => q, single: () => Promise.resolve({ data: one, error: null }), then: (ok) => Promise.resolve({ data: many, error: null }).then(ok) };
    return q;
  },
  rpc: (...a) => db.rpc(...a)
} }));
import { REG_DUE } from "../src/ui/registration";
import { CanteenRegistrationsOffice, CanteenRegistrationCard } from "../src/CanteenRegistration";
import { BusRegistrationsOffice, BusRegistrationCard } from "../src/BusRegistration";
let root, host;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; db.lang = "en"; });
const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 10)); });
async function show(el) { host = document.createElement("div"); document.body.append(host); root = createRoot(host); await act(async () => { root.render(el); }); await wait(); }
const click = async (t) => { const b = [...host.querySelectorAll("button")].find((x) => x.textContent === t); expect(b, t).toBeTruthy(); await act(async () => b.click()); await wait(); };
const text = () => host.textContent.replace(/\u00a0/g, " ");

describe("2027-2028 registrations", () => {
  it("has 4 due dates, none in a tuition month", () => {
    expect(REG_DUE).toHaveLength(4);
    for (const m of ["2027-07", "2027-11", "2028-01"]) expect(REG_DUE.some((d) => d.startsWith(m))).toBe(false);
  });
  for (const [name, Office, each] of [["canteen", CanteenRegistrationsOffice, "112,500"], ["bus", BusRegistrationsOffice, "137,500"]]) {
    it(`${name}: office page, preview in both languages, nothing saved`, async () => {
      db.rpc = vi.fn(async () => ({ data: null, error: null }));
      await show(<Office />);
      expect(text()).toContain("Closed"); expect(text()).toContain(each);
      await click("See what parents will see");
      expect(text()).toContain("Due by June 30, 2027"); expect(text()).toContain("Due by March 15, 2028");
      await click("FR");
      expect(text()).toContain("Au plus tard le 30 juin 2027"); expect(text()).toContain(each.replace(",", " "));
      expect(text()).not.toMatch(/undefined|NaN/);
      await click("Back");
      expect(text()).toContain("Open and notify parents");
      expect(db.rpc).not.toHaveBeenCalled();
    });
  }
  it("parents see nothing while closed, and a card they can open once it is open", async () => {
    const kid = { student_id: "s1", name: "Awa K", school_year: "2027-2028", deadline: null, annual_fee: 450000, open: false };
    db.rpc = vi.fn(async () => ({ data: [kid], error: null }));
    await show(<><CanteenRegistrationCard /><BusRegistrationCard /></>);
    expect(text()).toBe("");
    act(() => root.unmount()); host.remove();
    db.rpc = vi.fn(async () => ({ data: [{ ...kid, open: true }], error: null }));
    await show(<BusRegistrationCard />);
    await click("See details and register"); await click("Yaou");
    expect(text()).toContain("650,000 FCFA"); expect(text()).toContain("162,500");
    await click("Register for the bus");
    expect(text()).toContain("4 × 162,500");
  });
});

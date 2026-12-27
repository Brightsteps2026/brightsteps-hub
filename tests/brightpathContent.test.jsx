import { describe, it, expect } from "vitest";
import starter from "../src/data/brightpathStarter.json";
import { itemKey, GROUPS, ICONS } from "../src/BrightPath";

const items = starter.skills.flatMap((s) => s.items.map((it) => ({ s, it })));

describe("BrightPath content", () => {
  it("recognizes a question whatever the order of the fields (jsonb reorders them)", () => {
    const a = { prompt: "How many dots?", visual: { type: "array", rows: 2, cols: 3 }, choices: [] };
    const b = { choices: [], visual: { cols: 3, rows: 2, type: "array" }, audio_text: null, prompt: "How many dots?" };
    expect(itemKey(a)).toBe(itemKey(b));
    expect(itemKey({ prompt: "Listen", audio_text: "cat" })).not.toBe(itemKey({ prompt: "Listen", audio_text: "dog" }));
  });
  it("has one group per standard and no repeated code", () => {
    const keys = starter.skills.map((s) => `${s.subject}|${s.code}`);
    expect(new Set(keys).size).toBe(keys.length);
    starter.skills.forEach((s) => { expect(s.grades).toHaveLength(1); expect(GROUPS).toContain(s.grades[0]); });
  });
  it("every question has a right answer among its choices, and known pictures", () => {
    for (const { s, it: q } of items) {
      const where = `${s.code}: ${q.prompt}`;
      if (q.kind !== "say") expect(q.answer.length, where).toBeGreaterThan(0);
      if (["choice", "listen"].includes(q.kind)) {
        const ids = q.choices.map((c) => c.id);
        q.answer.forEach((a) => expect(ids, where).toContain(a));
        expect(new Set(q.choices.map((c) => c.label)).size, where).toBe(q.choices.length);
      }
      if (q.kind === "listen") expect(q.audio_text, where).toBeTruthy();
      q.choices.forEach((c) => c.icon && expect(ICONS[c.icon], where).toBeTruthy());
      if (q.visual?.type === "icon") expect(ICONS[q.visual.name], where).toBeTruthy();
    }
  });
  it("word problems are math only", () => items.filter((x) => x.it.word_problem).forEach((x) => expect(x.s.subject).toBe("math")));
});

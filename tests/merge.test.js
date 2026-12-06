// The three-way merge protects everyone's changes when two people save at the same time.
import { describe, it, expect } from "vitest";
import { mergeSchoolValue } from "../src/data/useSchoolData";

describe("saving the shared school record (three-way merge)", () => {
  it("keeps a change made by someone else when I changed something different", () => {
    const base = { announcements: [{ id: "a", title: "Old" }], events: [] };
    const mine = { announcements: [{ id: "a", title: "Old" }], events: [{ id: "e1", title: "Sports day" }] };
    const theirs = { announcements: [{ id: "a", title: "New title" }], events: [] };
    expect(mergeSchoolValue(base, mine, theirs)).toEqual({
      announcements: [{ id: "a", title: "New title" }],
      events: [{ id: "e1", title: "Sports day" }]
    });
  });

  it("keeps items that someone else added", () => {
    const base = { plans: [{ id: "u1" }] };
    const mine = { plans: [{ id: "u1" }, { id: "u2" }] };
    const theirs = { plans: [{ id: "u1" }, { id: "u3" }] };
    expect(mergeSchoolValue(base, mine, theirs).plans.map((x) => x.id)).toEqual(["u1", "u2", "u3"]);
  });

  it("keeps an item deleted by someone else deleted, when I did not touch it", () => {
    const base = { plans: [{ id: "u1", t: "A" }, { id: "u2", t: "B" }] };
    const mine = { plans: [{ id: "u1", t: "A" }, { id: "u2", t: "B" }], x: 1 };
    const theirs = { plans: [{ id: "u1", t: "A" }] };
    expect(mergeSchoolValue(base, mine, theirs).plans.map((x) => x.id)).toEqual(["u1"]);
  });

  it("my delete wins over an unchanged item", () => {
    const base = { plans: [{ id: "u1" }, { id: "u2" }] };
    const mine = { plans: [{ id: "u1" }] };
    const theirs = { plans: [{ id: "u1" }, { id: "u2" }] };
    expect(mergeSchoolValue(base, mine, theirs).plans.map((x) => x.id)).toEqual(["u1"]);
  });

  it("my edit wins on the same field", () => {
    const base = { settings: { schoolName: "A" } };
    const mine = { settings: { schoolName: "Mine" } };
    const theirs = { settings: { schoolName: "Theirs" } };
    expect(mergeSchoolValue(base, mine, theirs).settings.schoolName).toBe("Mine");
  });

  it("removing a key I had removes it", () => {
    const base = { a: 1, b: 2 };
    const mine = { a: 1 };
    const theirs = { a: 1, b: 2 };
    expect(mergeSchoolValue(base, mine, theirs)).toEqual({ a: 1 });
  });
});

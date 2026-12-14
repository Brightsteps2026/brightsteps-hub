import { describe, it, expect } from "vitest";
import { reportGaps, STATUS_LABEL } from "../src/lib/reportReadiness";

describe("report card readiness", () => {
  it("lists what is missing on a Grade report", () => {
    const gaps = reportGaps({ grade: "Grade 3", content: { core: [{ subject: "Math", level: 3, comment: "" }], skills: [] } });
    expect(gaps).toContain("No comment: Math");
    expect(gaps).toContain("ATL, SEL and life skills not rated");
    expect(gaps).toContain("Homeroom comment");
  });
  it("is empty for a complete report", () => {
    expect(reportGaps({ grade: "Grade 3", content: { core: [{ subject: "Math", level: 3, comment: "Good" }], skills: [{ id: 1 }], homeroomNote: "Well done" } })).toEqual([]);
  });
  it("ignores leaving students", () => {
    expect(reportGaps({ content: { leaving: true } })).toEqual([]);
  });
  it("has a label for every status", () => {
    for (const s of ["draft", "ready", "changes", "final", "published"]) expect(STATUS_LABEL[s].label).toBeTruthy();
  });
});

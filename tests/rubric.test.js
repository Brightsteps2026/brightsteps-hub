import { describe, it, expect } from "vitest";
import { rubricResultText } from "../src/RubricMarker";

const a = { grading: "marks", max_points: 12, rubric: { levels: ["E", "D", "P", "C"], rows: [{}, {}, {}] } };
describe("rubric results in the gradebook", () => {
  it("shows the mark out of rows x levels", () => {
    expect(rubricResultText(a, { rubric_levels: [3, 2, 1], points: 9 })).toBe("9/12");
  });
  it("shows progress when not every criterion is graded", () => {
    expect(rubricResultText(a, { rubric_levels: [3, null, 1] })).toBe("2/3 done");
  });
  it("shows the level for the early years", () => {
    expect(rubricResultText({ ...a, grading: "level" }, { rubric_levels: [2, 2, 1], level: "meeting" })).toBe("Meeting");
  });
  it("shows nothing before grading", () => {
    expect(rubricResultText(a, undefined)).toBe("");
  });
});

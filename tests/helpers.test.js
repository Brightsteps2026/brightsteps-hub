import { describe, it, expect } from "vitest";
import { staffDailyGrades, meetingGrades, DAILY_GRADES } from "../src/lib/access";
import { minsToTime } from "../src/lib/busTime";
import { isChunkError } from "../src/lib/errorReporter";
import { formatCurrency, isWeekendStr, attendanceCountsForRange, computeFeeBreakdown, gradeLabel } from "../src/lib/format";

describe("who sees which screens", () => {
  it("Pre-N journal: admin, and staff of Pre-N only", () => {
    expect(staffDailyGrades({ role: "admin" })).toEqual(DAILY_GRADES);
    expect(staffDailyGrades({ role: "teacher", grades_assigned: ["Pre-N"] })).toEqual(["Pre-N"]);
    expect(staffDailyGrades({ role: "teacher", grades_assigned: ["Grade 3"] })).toEqual([]);
    expect(staffDailyGrades({ role: "parent", grades_assigned: ["Pre-N"] })).toEqual([]);
    expect(staffDailyGrades(null)).toEqual([]);
  });
  it("conferences: staff see their own grades, in school order", () => {
    expect(meetingGrades({ role: "teacher", grades_assigned: ["Grade 7", "Grade 6"] })).toEqual(["Grade 6", "Grade 7"]);
    expect(meetingGrades({ role: "parent" })).toEqual([]);
    expect(meetingGrades({ role: "admin" })).toContain("Grade 8");
  });
});

describe("formatting", () => {
  it("money in FCFA with spaces", () => {
    expect(formatCurrency(1519000)).toBe("1 519 000 FCFA");
    expect(formatCurrency(-2500)).toBe("-2 500 FCFA");
    expect(formatCurrency("abc")).toBe("0 FCFA");
  });
  it("bus times", () => {
    expect(minsToTime(425)).toBe("7:05");
    expect(minsToTime(427, true)).toBe("7:05");
    expect(minsToTime(null)).toBe("");
  });
  it("weekends", () => {
    expect(isWeekendStr("2026-12-05")).toBe(true); // Saturday
    expect(isWeekendStr("2026-12-07")).toBe(false); // Monday
  });
  it("French grade names", () => {
    expect(gradeLabel("Grade 3", "en")).toBe("Grade 3");
    expect(gradeLabel("Grade 3", "fr")).not.toBe("Grade 3");
  });
});

describe("attendance counts", () => {
  it("counts excused as absent, skips weekends and dates outside the range", () => {
    const map = {
      "2026-12-04": { s1: "present" },
      "2026-12-05": { s1: "absent" }, // Saturday: ignored
      "2026-12-07": { s1: "excused" },
      "2026-12-08": { s1: "late" },
      "2026-12-20": { s1: "absent" }
    };
    expect(attendanceCountsForRange(map, "s1", "2026-12-01", "2026-12-10")).toEqual({ present: 1, absent: 1, late: 1 });
  });
});

describe("fees", () => {
  it("discount, payments and status", () => {
    const data = {
      feeSchedule: [{ studentId: "s1", category: "Tuition", listPrice: 1000000, discountAmount: 100000 }],
      billing: [{ studentId: "s1", category: "Tuition", type: "payment", amount: 400000 }]
    };
    const [t] = computeFeeBreakdown(data, "s1");
    expect(t.charged).toBe(900000);
    expect(t.due).toBe(500000);
    expect(t.status).toBe("Partially paid");
    expect(t.pct).toBe(44);
  });
  it("waived fees are not due", () => {
    const [t] = computeFeeBreakdown({ feeSchedule: [{ studentId: "s1", category: "Tuition", listPrice: 500, waived: true }] }, "s1");
    expect(t.due).toBe(0);
    expect(t.status).toBe("Waived");
  });
});

describe("after an update", () => {
  it("recognizes a missing screen file so the page reloads instead of breaking", () => {
    expect(isChunkError(new Error("Failed to fetch dynamically imported module: /assets/Planning-x.js"))).toBe(true);
    expect(isChunkError(new Error("Importing a module script failed."))).toBe(true);
    expect(isChunkError(new Error("Cannot read properties of undefined"))).toBe(false);
  });
});

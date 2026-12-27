// Smoke test: every main screen opens without crashing, for the Director, a teacher
// and a parent, with a small sample school record. The database is replaced by empty
// answers (see setup.js), so this checks the screens, not the data.
import { describe, it, expect, beforeAll, afterEach } from "vitest";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { emptyData } from "../src/data/constants";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
beforeAll(() => {
  window.matchMedia = window.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
});

const sample = () => ({
  ...emptyData,
  students: [
    { id: "s1", firstName: "Ama", lastName: "Kouassi", name: "Ama Kouassi", grade: "Grade 3", studentIdNumber: "BS001", parentIds: ["p1"] },
    { id: "s2", firstName: "Yao", lastName: "Konan", name: "Yao Konan", grade: "Pre-N", studentIdNumber: "BS002" }
  ],
  plans: [
    { id: "u1", title: "Our stories", grades: ["Grade 3"], theme: "Who We Are", startDate: "2026-09-21", status: "approved", subjects: ["Literacy"],
      successCriteria: ["I can retell a story"], rubric: { levels: ["Emerging", "Developing", "Proficient", "Confident"], rows: [{ criterion: "I can retell", descriptors: ["a", "b", "c", "d"] }] } },
    { id: "u2", title: "Ratios", grades: ["Grade 6"], globalContext: "Fairness and development", startDate: "2026-10-05", status: "submitted" }
  ],
  announcements: [{ id: "a1", title: "Welcome", body: "Hello", date: "2026-12-01" }],
  // Always two weeks ahead, so screens that only show upcoming dates have something to show.
  events: [{ id: "e1", title: "Sports day", date: new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10), type: "Event" }],
  attendance: { "2026-12-04": { s1: "present", s2: "absent" } }
});

const PROFILES = {
  admin: { id: "a1", role: "admin", full_name: "Myriam Test" },
  teacher: { id: "t1", role: "teacher", full_name: "Test Teacher", grades_assigned: ["Grade 3"], unit_grades: ["Grade 3"] },
  parent: { id: "p1", role: "parent", full_name: "Test Parent", student_ids: ["s1"] }
};

let root, host;
afterEach(() => { act(() => root && root.unmount()); host && host.remove(); });

async function renderScreen(load, props) {
  const mod = await load();
  const C = props.__name ? mod[props.__name] : mod.default;
  const { __name, ...rest } = props;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  const errors = [];
  const orig = console.error;
  console.error = (...a) => { errors.push(a.map(String).join(" ")); };
  try {
    await act(async () => { root.render(<C {...rest} />); });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  } finally { console.error = orig; }
  const crashes = errors.filter((e) => /The above error occurred|Uncaught|is not a function|Cannot read prop|is not defined/i.test(e));
  return { html: host.innerHTML, crashes };
}

const SCREENS = [
  ["Dashboard", () => import("../src/screens/Dashboard"), (d, p) => ({ __name: "Dashboard", data: d, profile: p, persist: () => {}, onNavigate: () => {} }), ["admin", "teacher", "parent"]],
  ["Attendance", () => import("../src/screens/Attendance"), (d, p) => ({ __name: "AttendanceTab", data: d, profile: p, patchLocal: () => {} }), ["admin", "teacher"]],
  ["Planning", () => import("../src/screens/Planning"), (d, p) => ({ __name: "PlanningTab", data: d, profile: p, persist: () => {} }), ["admin", "teacher"]],
  ["Program of inquiry", () => import("../src/screens/ProgramOfInquiry"), (d) => ({ plans: d.plans, students: d.students, canCreate: () => true, onOpen: () => {}, onNew: () => {} }), ["admin"]],
  ["Unit planner", () => import("../src/screens/UnitPlanner"), (d) => ({ plan: d.plans[0], data: d, onSave: () => {}, onClose: () => {}, initialStage: 1, onAddRubric: () => {} }), ["teacher"]],
  ["Leadership", () => import("../src/screens/Leadership"), () => ({ onNavigate: () => {} }), ["admin"]],
  ["Students", () => import("../src/screens/Students"), (d, p) => ({ __name: "StudentsTab", data: d, profile: p, persist: () => {} }), ["admin", "teacher"]],
  ["Classes", () => import("../src/screens/Classes"), (d, p) => ({ __name: "ClassesTab", data: { ...d, classes: [{ id: "c1", name: "Grade 3/4", studentIds: ["s1"] }, { id: "c2", name: "Pre-N", studentIds: ["s2"] }] }, profile: p, persist: () => {} }), ["admin", "teacher"]],
  ["Calendar", () => import("../src/screens/Calendar"), (d, p) => ({ __name: "CalendarTab", data: d, profile: p, persist: () => {} }), ["admin", "parent"]],
  ["Professional development", () => import("../src/ProfessionalDevelopment"), (d, p) => ({ profile: p }), ["admin", "teacher"]],
  ["Staff deadlines", () => import("../src/StaffDeadlines"), (d, p) => ({ profile: p, events: d.events, onNavigate: () => {} }), ["admin", "teacher"]],
  ["Weekly updates", () => import("../src/WeeklyUpdates"), (d, p) => ({ data: d, profile: p }), ["teacher"]],
  ["Curriculum overview", () => import("../src/screens/CurriculumMaps"), (d) => ({ __name: "CurriculumOverview", plans: d.plans, documents: [], grades: ["Grade 3", "Grade 6"], onYearPlan: () => {} }), ["admin"]],
  ["Year plan", () => import("../src/screens/CurriculumMaps"), (d) => ({ __name: "YearPlan", plans: d.plans, grades: ["Grade 3", "Grade 6"], grade: "Grade 3", setGrade: () => {}, onOpen: () => {} }), ["teacher"]],
  ["Across grades", () => import("../src/screens/CurriculumMaps"), (d) => ({ __name: "AcrossGrades", plans: d.plans, grades: ["Grade 3", "Grade 6"], onOpen: () => {} }), ["teacher"]],
  ["Gradebook", () => import("../src/SchoolGradebook"), (d, p) => ({ data: d, profile: p, persist: () => {} }), ["admin", "teacher"]],
  ["Canteen", () => import("../src/CanteenTab"), (d, p) => ({ profile: p }), ["admin", "parent"]],
  ["School bus", () => import("../src/BusTab"), (d, p) => ({ office: p.role === "admin" }), ["admin", "parent"]],
  ["Uniforms", () => import("../src/UniformsTab"), (d, p) => ({ office: p.role === "admin" }), ["admin", "parent"]],
  ["Pick-up", () => import("../src/PickupTab"), (d, p) => ({ profile: p }), ["admin", "teacher", "parent"]],
  ["BrightPath", () => import("../src/BrightPath"), (d, p) => ({ profile: p, data: d }), ["admin", "teacher", "parent"]],
  ["Bus registrations office", () => import("../src/BusRegistration"), () => ({ __name: "BusRegistrationsOffice" }), ["admin"]],
  ["Canteen registrations office", () => import("../src/CanteenRegistration"), () => ({ __name: "CanteenRegistrationsOffice" }), ["admin"]],
  ["Rubric marker", () => import("../src/RubricMarker"), (d) => ({ assessment: { title: "Retell", grading: "marks", max_points: 4, rubric: d.plans[0].rubric }, student: { id: "s1", full_name: "Ama Kouassi" }, mark: { rubric_levels: [2] }, onSave: async () => null, onClose: () => {} }), ["teacher"]]
];

describe("main screens open without crashing", () => {
  for (const [name, load, props, roles] of SCREENS) {
    for (const role of roles) {
      it(`${name} · ${role}`, async () => {
        globalThis.__testProfile = PROFILES[role];
        const { html, crashes } = await renderScreen(load, props(sample(), PROFILES[role]));
        expect(crashes).toEqual([]);
        expect(html.length).toBeGreaterThan(0);
      });
    }
  }
});

describe("canteen office tabs", () => {
  it("each tab opens without crashing", async () => {
    globalThis.__testProfile = PROFILES.admin;
    await renderScreen(() => import("../src/CanteenTab"), { profile: PROFILES.admin });
    const errors = [];
    const orig = console.error;
    console.error = (...a) => { errors.push(a.map(String).join(" ")); };
    try {
      for (const label of ["Today", "Payments", "Staff meals", "2027–28", "Payments"]) {
        const btn = [...host.querySelectorAll("button")].find((b) => b.textContent === label);
        expect(btn, label).toBeTruthy();
        await act(async () => { btn.click(); await new Promise((r) => setTimeout(r, 20)); });
      }
    } finally { console.error = orig; }
    expect(errors.filter((e) => /The above error occurred|Uncaught|is not a function|Cannot read prop|is not defined/i.test(e))).toEqual([]);
  });
});

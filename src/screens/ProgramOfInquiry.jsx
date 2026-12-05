import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { GRADES, THEMES } from "../data/constants";
import { STATUS, GLOBAL_CONTEXTS, isMiddleUnit, planSubjects } from "./UnitPlanner";

// Program of inquiry map (staff only): every unit of the school year on one grid.
// Pre-N to Grade 5: one row per grade, one column per theme.
// Grades 6 to 8: one row per grade, one column per global context.
// An empty cell is a gap; a teacher who plans for that grade can start a unit
// there with the grade and theme already filled in.

const MIDDLE = ["Grade 6", "Grade 7", "Grade 8"];

const schoolYearOf = (date) => {
  if (!date || !/^\d{4}-\d{2}/.test(date)) return null;
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  return m >= 8 ? `${y}–${y + 1}` : `${y - 1}–${y}`;
};
const thisYear = () => {
  const d = new Date();
  const s = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  return schoolYearOf(s);
};
const shortDate = (d) => {
  if (!d) return "";
  const dt = new Date(`${d}T12:00:00`);
  return Number.isNaN(dt.getTime()) ? "" : dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

const th = { textAlign: "left", fontSize: 12, fontWeight: 700, color: "#3B4A4C", padding: "8px 8px", borderBottom: "2px solid #E8E4E6", verticalAlign: "bottom", minWidth: 150 };
const rowHead = { position: "sticky", left: 0, background: "#fff", zIndex: 1, padding: "10px 8px", borderBottom: "1px solid #E8E4E6", verticalAlign: "top", minWidth: 96 };
const cell = { padding: 6, borderBottom: "1px solid #E8E4E6", borderLeft: "1px solid #F3E9EB", verticalAlign: "top" };

function UnitChip({ p, onOpen }) {
  const st = STATUS[p.status] || STATUS.draft;
  const dates = [shortDate(p.startDate), shortDate(p.endDate)].filter(Boolean).join(" – ");
  return (
    <button type="button" onClick={() => onOpen(p.id)}
      style={{ display: "block", width: "100%", textAlign: "left", background: "#fff", border: "1px solid #E8E4E6", borderLeft: `4px solid ${st.fg}`, borderRadius: 8, padding: "6px 8px", marginBottom: 6, cursor: "pointer", fontFamily: "inherit" }}>
      <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#1E2A2C", lineHeight: 1.3 }}>{(p.title || "Untitled").trim()}</span>
      <span style={{ display: "block", fontSize: 11, color: "#5F6B6D", marginTop: 2 }}>
        {[planSubjects(p), dates || "no dates", st.label].filter(Boolean).join(" · ")}
      </span>
    </button>
  );
}

function Grid({ title, sub, rows, columns, colOf, units, canCreate, onOpen, onNew, newField }) {
  return (
    <section className="bsf-card" style={{ padding: 12 }}>
      <h2 style={{ margin: "0 0 2px" }}>{title}</h2>
      <p className="bsf-muted" style={{ margin: "0 0 10px", fontSize: 13 }}>{sub}</p>
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr>
              <th style={{ ...th, position: "sticky", left: 0, background: "#fff", zIndex: 2, minWidth: 96 }}>Grade</th>
              {columns.map((c) => <th key={c} style={th}>{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((g) => {
              const mine = units.filter((p) => (p.grades || []).includes(g));
              const covered = columns.filter((c) => mine.some((p) => colOf(p) === c)).length;
              const loose = mine.filter((p) => !columns.includes(colOf(p)));
              return (
                <tr key={g}>
                  <td style={rowHead}>
                    <strong style={{ display: "block", fontSize: 14 }}>{g}</strong>
                    <span style={{ fontSize: 12, color: covered === columns.length ? "#2F7A5C" : "#946200" }}>{covered} of {columns.length}</span>
                    {loose.length > 0 && (
                      <div style={{ marginTop: 8 }}>
                        <span style={{ fontSize: 11, color: "#801524", fontWeight: 600 }}>Not placed yet</span>
                        {loose.map((p) => <UnitChip key={p.id} p={p} onOpen={onOpen} />)}
                      </div>
                    )}
                  </td>
                  {columns.map((c) => {
                    const here = mine.filter((p) => colOf(p) === c);
                    return (
                      <td key={c} style={{ ...cell, background: here.length ? "#fff" : "#FBF7F2" }}>
                        {here.map((p) => <UnitChip key={p.id} p={p} onOpen={onOpen} />)}
                        {here.length === 0 && <span style={{ display: "block", fontSize: 12, color: "#B39A6B", padding: "4px 2px" }}>Not planned</span>}
                        {canCreate(g) && (
                          <button type="button" className="bsf-textbtn" style={{ fontSize: 12 }}
                            onClick={() => onNew({ grades: [g], [newField]: c })}>+ Plan a unit</button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// Standards coverage: for one grade, which standards in the Standards library are
// picked in at least one unit of the chosen school year, and which are not yet.
function Coverage({ units, grades, year }) {
  const [lib, setLib] = useState(null);
  const [grade, setGrade] = useState(grades[0] || "");
  const [showCovered, setShowCovered] = useState(false);
  useEffect(() => {
    let live = true;
    supabase.from("gb_standards").select("id, legacy_id, code, subject, grade, description, sort")
      .order("subject").order("sort").order("code")
      .then(({ data, error }) => { if (live) setLib(error ? [] : data || []); });
    return () => { live = false; };
  }, []);
  useEffect(() => { if (!grades.includes(grade)) setGrade(grades[0] || ""); }, [grades, grade]);
  if (lib === null) return <section className="bsf-card"><p className="bsf-muted">Loading standards…</p></section>;

  const gradeUnits = units.filter((p) => (p.grades || []).includes(grade));
  const unitsFor = (st) => gradeUnits.filter((p) => (p.standardIds || []).some((x) => x === st.id || (st.legacy_id && x === st.legacy_id)));
  const mine = lib.filter((st) => st.grade === grade);
  const subjects = [...new Set(mine.map((st) => st.subject || "Other"))];
  const total = mine.length;
  const covered = mine.filter((st) => unitsFor(st).length > 0).length;
  const withStandards = gradeUnits.filter((p) => (p.standardIds || []).length > 0).length;

  return (
    <section className="bsf-card">
      <h2 style={{ margin: "0 0 2px" }}>Standards coverage</h2>
      <p className="bsf-muted" style={{ margin: "0 0 10px", fontSize: 13 }}>
        Standards from the Standards library that at least one {year} unit says it teaches (Stage 2 of the planner).
      </p>
      <div className="bsf-chiprow">
        {grades.map((g) => <button key={g} type="button" className={`bsf-chip ${grade === g ? "active" : ""}`} onClick={() => setGrade(g)}>{g}</button>)}
      </div>
      {total === 0 ? <p className="bsf-empty">No standards in the library for {grade} yet.</p> : (
        <>
          <p style={{ fontSize: 14, margin: "10px 0" }}>
            <strong>{covered} of {total}</strong> {grade} standards are planned in a unit.{" "}
            <span className="bsf-muted">{withStandards} of {gradeUnits.length} unit{gradeUnits.length === 1 ? "" : "s"} for {grade} list their standards.</span>
          </p>
          {subjects.map((sub) => {
            const list = mine.filter((st) => (st.subject || "Other") === sub);
            const done = list.filter((st) => unitsFor(st).length > 0);
            const gaps = list.filter((st) => unitsFor(st).length === 0);
            const pct = list.length ? Math.round((done.length / list.length) * 100) : 0;
            return (
              <div key={sub} style={{ marginTop: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, marginBottom: 4 }}>
                  <strong>{sub}</strong><span className="bsf-muted">{done.length} of {list.length}</span>
                </div>
                <div style={{ background: "#EEE9EA", borderRadius: 999, height: 8, overflow: "hidden" }}>
                  <div style={{ width: `${pct}%`, background: pct === 100 ? "#2F7A5C" : "#946200", height: "100%" }} />
                </div>
                {gaps.length > 0 && (
                  <div style={{ marginTop: 6 }}>
                    <span style={{ fontSize: 12, color: "#801524", fontWeight: 600 }}>Not in any unit yet</span>
                    {gaps.map((st) => (
                      <p key={st.id} style={{ margin: "4px 0", fontSize: 13 }}><strong>{st.code || "—"}</strong> {st.description}</p>
                    ))}
                  </div>
                )}
                {showCovered && done.map((st) => (
                  <p key={st.id} style={{ margin: "4px 0", fontSize: 13, color: "#2F7A5C" }}>
                    <strong>{st.code || "—"}</strong> {st.description} <span className="bsf-muted">· {unitsFor(st).map((p) => (p.title || "").trim()).join("; ")}</span>
                  </p>
                ))}
              </div>
            );
          })}
          <button type="button" className="bsf-textbtn" style={{ marginTop: 10 }} onClick={() => setShowCovered(!showCovered)}>
            {showCovered ? "Hide" : "Show"} the standards already planned, with their units
          </button>
        </>
      )}
    </section>
  );
}

export default function ProgramOfInquiry({ plans, students, canCreate, onOpen, onNew }) {
  const current = thisYear();
  const years = useMemo(() => {
    const set = new Set([current]);
    plans.forEach((p) => { const y = schoolYearOf(p.startDate); if (y) set.add(y); });
    return [...set].sort().reverse();
  }, [plans, current]);
  const [year, setYear] = useState(current);

  // Units of the chosen year. Units with no start date show in the current year.
  const units = plans.filter((p) => (schoolYearOf(p.startDate) || current) === year);
  const activeGrades = new Set([
    ...(students || []).filter((s) => !s.withdrawn_on).map((s) => s.grade),
    ...units.flatMap((p) => p.grades || [])
  ]);
  const shownGrades = GRADES.filter((g) => activeGrades.has(g));
  const primaryRows = shownGrades.filter((g) => !MIDDLE.includes(g));
  const middleRows = shownGrades.filter((g) => MIDDLE.includes(g));
  // A unit that mixes primary and middle grades is shown on both grids.
  const primaryUnits = units.filter((p) => !isMiddleUnit(p.grades));
  const middleUnits = units.filter((p) => isMiddleUnit(p.grades) || (p.grades || []).some((g) => MIDDLE.includes(g)));

  const cells = primaryRows.length * THEMES.length + middleRows.length * GLOBAL_CONTEXTS.length;
  const filled = primaryRows.reduce((n, g) => n + THEMES.filter((t) => primaryUnits.some((p) => (p.grades || []).includes(g) && p.theme === t)).length, 0)
    + middleRows.reduce((n, g) => n + GLOBAL_CONTEXTS.filter((c) => middleUnits.some((p) => (p.grades || []).includes(g) && p.globalContext === c)).length, 0);

  return (
    <>
      <section className="bsf-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
          <div>
            <h2 style={{ margin: 0 }}>Program of inquiry</h2>
            <p className="bsf-muted" style={{ margin: "4px 0 0", fontSize: 13 }}>
              {units.length} unit{units.length === 1 ? "" : "s"} in {year} · {filled} of {cells} grade and theme boxes planned.
              Tap a unit to open it.
            </p>
          </div>
          <label style={{ fontSize: 13 }}>
            School year{" "}
            <select value={year} onChange={(e) => setYear(e.target.value)} aria-label="School year">
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
        </div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 10, fontSize: 12 }}>
          {Object.values(STATUS).map((s) => (
            <span key={s.label} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 12, height: 12, borderRadius: 3, background: s.fg }} />{s.label}
            </span>
          ))}
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 12, height: 12, borderRadius: 3, background: "#FBF7F2", border: "1px solid #E8D9BF" }} />Not planned yet
          </span>
        </div>
      </section>

      {primaryRows.length > 0 && (
        <Grid title="Pre-N to Grade 5 · themes" sub="Each grade aims to explore all six themes across the year (younger classes may do fewer)."
          rows={primaryRows} columns={THEMES} colOf={(p) => p.theme} units={primaryUnits}
          canCreate={canCreate} onOpen={onOpen} onNew={onNew} newField="theme" />
      )}
      {middleRows.length > 0 && (
        <Grid title="Grades 6 to 8 · global contexts" sub="Each grade aims to use all six global contexts across the year."
          rows={middleRows} columns={GLOBAL_CONTEXTS} colOf={(p) => p.globalContext} units={middleUnits}
          canCreate={canCreate} onOpen={onOpen} onNew={onNew} newField="globalContext" />
      )}
      {primaryRows.length + middleRows.length === 0 && <p className="bsf-empty">No units planned for {year} yet.</p>}
      {shownGrades.length > 0 && <Coverage units={units} grades={shownGrades} year={year} />}
    </>
  );
}

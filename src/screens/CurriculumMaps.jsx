import { useMemo, useState } from "react";
import { GRADES, THEMES } from "../data/constants";
import { STATUS, GLOBAL_CONTEXTS, UNIT_SUBJECTS, isMiddleUnit } from "./UnitPlanner";

// Curriculum maps (Myri, 6 Dec 2026), organized the way a curriculum coordinator reads a
// curriculum:
//   Overview       one card per grade: units by term, themes covered, standards, documents
//   Year plan      one grade, the whole year: subjects down the side, months across (horizontal alignment)
//   Across grades  one subject, every grade: what is taught each term (vertical alignment / progression)
// Units are read from the shared school record; nothing here changes data.

// 2026-2027 terms (same dates as the school calendar).
export const TERMS = [
  { id: 1, name: "Term 1", start: "2026-09-07", end: "2026-12-15" },
  { id: 2, name: "Term 2", start: "2027-01-11", end: "2027-03-19" },
  { id: 3, name: "Term 3", start: "2027-03-30", end: "2027-06-08" }
];
const YEAR_START = "2026-08-01";
const MONTHS = ["2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"];
const MIDDLE = ["Grade 6", "Grade 7", "Grade 8"];

export const termOf = (date) => {
  if (!date) return null;
  const t = TERMS.find((x) => date <= x.end);
  return t ? t.id : 3;
};
const inThisYear = (p) => !p.startDate || p.startDate >= YEAR_START;
const subjectsOf = (p) => {
  const list = (p.subjects && p.subjects.length) ? p.subjects : p.subject ? [p.subject] : [];
  return list.length ? list : ["Unit of inquiry"];
};
const monthLabel = (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString("en-US", { month: "short" });
const shortDate = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");

const card = { background: "#fff", border: "1px solid #E8E4E6", borderRadius: 14, padding: 14 };

// Length in calendar weeks, start and end days included (Myri, 7 Dec 2026).
export const weeksBetween = (start, end) => {
  if (!start || !end) return null;
  const days = (new Date(`${end}T12:00:00`) - new Date(`${start}T12:00:00`)) / 86400000 + 1;
  return days > 0 ? Math.max(1, Math.round(days / 7)) : null;
};
export const weeksLabel = (n) => (n == null ? "" : `${n} week${n === 1 ? "" : "s"}`);
// "Sep 21 – Dec 15 · 12 weeks", or a warning when the end date is missing.
export const unitLength = (p) => {
  if (!p.startDate) return { text: "no dates", warn: true };
  if (!p.endDate) return { text: `${shortDate(p.startDate)} · no end date`, warn: true };
  return { text: `${shortDate(p.startDate)} – ${shortDate(p.endDate)} · ${weeksLabel(weeksBetween(p.startDate, p.endDate))}`, warn: false };
};
const statusColor = (p) => (STATUS[p.status] || STATUS.draft).fg;

function UnitPill({ p, onOpen, compact }) {
  return (
    <button type="button" onClick={() => onOpen(p.id)} title={p.title}
      style={{ display: "block", width: "100%", textAlign: "left", background: "#fff", border: "1px solid #E8E4E6", borderLeft: `4px solid ${statusColor(p)}`,
        borderRadius: 8, padding: compact ? "4px 6px" : "6px 8px", marginBottom: 4, cursor: "pointer", fontFamily: "inherit", minHeight: 36 }}>
      <span style={{ display: compact ? "-webkit-box" : "block", WebkitLineClamp: compact ? 2 : undefined, WebkitBoxOrient: compact ? "vertical" : undefined,
        fontSize: compact ? 12 : 13, fontWeight: 600, color: "#1E2A2C", lineHeight: 1.25, overflow: "hidden" }}>
        {(p.title || "Untitled").trim()}
      </span>
      {(() => {
        const len = unitLength(p);
        const text = compact ? (len.warn ? (p.startDate ? "no end date" : "no dates") : weeksLabel(weeksBetween(p.startDate, p.endDate))) : len.text;
        return <span style={{ display: "block", fontSize: 11, color: len.warn ? "#B23A3A" : "#5F6B6D" }}>{text}</span>;
      })()}
    </button>
  );
}

// ---------- Overview ----------
export function CurriculumOverview({ plans, documents, grades, onYearPlan }) {
  const units = plans.filter(inThisYear);
  return (
    <>
      <p className="bsf-muted" style={{ margin: "0 0 10px", fontSize: 14 }}>
        Each grade's curriculum for 2026–2027 at a glance. Tap a grade to see its year plan.
      </p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 10, marginBottom: 16 }}>
        {grades.map((g) => {
          const mine = units.filter((p) => (p.grades || []).includes(g));
          const middle = MIDDLE.includes(g);
          const cols = middle ? GLOBAL_CONTEXTS : THEMES;
          const covered = cols.filter((c) => mine.some((p) => (middle ? p.globalContext : p.theme) === c)).length;
          const byTerm = [1, 2, 3].map((t) => mine.filter((p) => termOf(p.startDate) === t).length);
          const withStd = mine.filter((p) => (p.standardIds || []).length > 0).length;
          const approved = mine.filter((p) => p.status === "approved").length;
          const docs = documents.filter((d) => (d.grades || []).includes(g)).length;
          return (
            <button key={g} type="button" onClick={() => onYearPlan(g)} style={{ ...card, textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <strong style={{ fontSize: 16 }}>{g}</strong>
                <span className="bsf-muted" style={{ fontSize: 12 }}>{mine.length} unit{mine.length === 1 ? "" : "s"}</span>
              </div>
              <div style={{ display: "flex", gap: 6, margin: "8px 0" }}>
                {byTerm.map((n, i) => (
                  <span key={i} style={{ flex: 1, textAlign: "center", borderRadius: 8, padding: "4px 0", fontSize: 12, background: n ? "#E6F2EC" : "#FBF7F2", color: n ? "#2F7A5C" : "#946200" }}>
                    T{i + 1}: {n}
                  </span>
                ))}
              </div>
              <div style={{ fontSize: 12, color: "#3B4A4C", lineHeight: 1.6 }}>
                <div>{middle ? "Global contexts" : "Themes"}: <strong style={{ color: covered >= 4 ? "#2F7A5C" : "#946200" }}>{covered} of 6</strong></div>
                <div>Approved: {approved} of {mine.length}</div>
                <div>Units with standards: <strong style={{ color: withStd === mine.length && mine.length ? "#2F7A5C" : "#801524" }}>{withStd} of {mine.length}</strong></div>
                <div>Documents: {docs}</div>
              </div>
            </button>
          );
        })}
      </div>
    </>
  );
}

// ---------- Year plan (one grade, months across) ----------
export function YearPlan({ plans, grades, grade, setGrade, onOpen }) {
  const units = plans.filter((p) => inThisYear(p) && (p.grades || []).includes(grade));
  const dated = units.filter((p) => p.startDate);
  const undated = units.filter((p) => !p.startDate);
  const subjects = [...new Set([...UNIT_SUBJECTS, "Unit of inquiry"].filter((s) => dated.some((p) => subjectsOf(p).includes(s))))];
  const colOf = (d) => {
    const i = MONTHS.indexOf((d || "").slice(0, 7));
    return i < 0 ? (d && d < MONTHS[0] ? 0 : MONTHS.length - 1) : i;
  };
  // Terms can start in the month the previous one ends (Term 3 starts 30 March): start the band
  // one month later so the bands never overlap.
  const termSpans = [];
  TERMS.forEach((t, i) => {
    const prev = termSpans[i - 1];
    const from = prev ? Math.max(colOf(t.start), prev.to + 1) : colOf(t.start);
    termSpans.push({ ...t, from, to: Math.max(from, colOf(t.end)) });
  });
  const gridCols = `120px repeat(${MONTHS.length}, minmax(64px, 1fr))`;

  return (
    <>
      <div className="bsf-chiprow" style={{ marginBottom: 10 }}>
        {grades.map((g) => <button key={g} type="button" className={`bsf-chip ${grade === g ? "active" : ""}`} onClick={() => setGrade(g)}>{g}</button>)}
      </div>
      <p className="bsf-muted" style={{ margin: "0 0 10px", fontSize: 14 }}>
        What {grade} learns in each subject, month by month. Read across a column to see what students study at the same time in every subject.
      </p>
      <div style={{ ...card, padding: 8, overflowX: "auto" }}>
        <div style={{ display: "grid", gridTemplateColumns: gridCols, minWidth: 120 + MONTHS.length * 64, rowGap: 4 }}>
          <div />
          {termSpans.map((t) => (
            <div key={t.id} style={{ gridColumn: `${t.from + 2} / ${t.to + 3}`, background: "#F7EEEF", color: "#801524", fontSize: 12, fontWeight: 700, textAlign: "center", borderRadius: 6, padding: "3px 0", margin: "0 2px" }}>
              {t.name} · {weeksLabel(weeksBetween(t.start, t.end))}
            </div>
          ))}
          <div />
          {MONTHS.map((m) => <div key={m} style={{ fontSize: 11, color: "#5F6B6D", textAlign: "center", paddingBottom: 4, borderBottom: "1px solid #E8E4E6" }}>{monthLabel(m)}</div>)}
          {subjects.length === 0 && <div style={{ gridColumn: `1 / ${MONTHS.length + 2}`, padding: 12 }} className="bsf-empty">No dated units for {grade} yet.</div>}
          {subjects.map((s) => {
            const rowUnits = dated.filter((p) => subjectsOf(p).includes(s)).sort((a, b) => (a.startDate || "").localeCompare(b.startDate || ""));
            // Stack overlapping units in lanes so none hides another.
            const lanes = [];
            rowUnits.forEach((p) => {
              const from = colOf(p.startDate), to = Math.max(from, colOf(p.endDate || p.startDate));
              let lane = lanes.findIndex((l) => l.every((x) => x.to < from || x.from > to));
              if (lane < 0) { lanes.push([]); lane = lanes.length - 1; }
              lanes[lane].push({ p, from, to });
            });
            return lanes.length === 0 ? null : lanes.map((lane, li) => (
              <div key={`${s}-${li}`} style={{ display: "contents" }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#3B4A4C", padding: "6px 6px 0 2px", borderTop: li === 0 ? "1px solid #F3E9EB" : "none" }}>{li === 0 ? s : ""}</div>
                {Array.from({ length: MONTHS.length }).map((_, ci) => {
                  const hit = lane.find((x) => x.from === ci);
                  if (hit) return <div key={ci} style={{ gridColumn: `${hit.from + 2} / ${hit.to + 3}`, padding: "2px", borderTop: li === 0 ? "1px solid #F3E9EB" : "none" }}><UnitPill p={hit.p} onOpen={onOpen} compact /></div>;
                  if (lane.some((x) => ci > x.from && ci <= x.to)) return null;
                  return <div key={ci} style={{ borderTop: li === 0 ? "1px solid #F3E9EB" : "none" }} />;
                })}
              </div>
            ));
          })}
        </div>
      </div>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 12, margin: "8px 0 16px" }}>
        {Object.values(STATUS).map((st) => <span key={st.label} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: st.fg }} />{st.label}</span>)}
      </div>
      {dated.some((p) => !p.endDate) && (
        <section className="bsf-card" style={{ marginBottom: 12 }}>
          <strong style={{ fontSize: 14 }}>No end date yet</strong>
          <p className="bsf-muted" style={{ fontSize: 13, margin: "2px 0 8px" }}>These units show as one month on the plan until the end date is added in Stage 1.</p>
          {dated.filter((p) => !p.endDate).map((p) => <UnitPill key={p.id} p={p} onOpen={onOpen} />)}
        </section>
      )}
      {undated.length > 0 && (
        <section className="bsf-card">
          <strong style={{ fontSize: 14 }}>Not on the year plan yet: no start date</strong>
          <p className="bsf-muted" style={{ fontSize: 13, margin: "2px 0 8px" }}>Add dates in Stage 1 of each unit to place it on the plan.</p>
          {undated.map((p) => <UnitPill key={p.id} p={p} onOpen={onOpen} />)}
        </section>
      )}
    </>
  );
}

// ---------- Across grades (one subject, every grade, by term) ----------
export function AcrossGrades({ plans, grades, onOpen }) {
  const units = plans.filter(inThisYear);
  const subjects = useMemo(() => {
    const used = new Set(units.flatMap(subjectsOf));
    return [...UNIT_SUBJECTS, "Unit of inquiry"].filter((s) => used.has(s));
  }, [units]);
  const [subject, setSubject] = useState("all");
  const show = (p) => subject === "all" || subjectsOf(p).includes(subject);

  return (
    <>
      <div className="bsf-chiprow" style={{ marginBottom: 10 }}>
        <button type="button" className={`bsf-chip ${subject === "all" ? "active" : ""}`} onClick={() => setSubject("all")}>All subjects</button>
        {subjects.map((s) => <button key={s} type="button" className={`bsf-chip ${subject === s ? "active" : ""}`} onClick={() => setSubject(s)}>{s}</button>)}
      </div>
      <p className="bsf-muted" style={{ margin: "0 0 10px", fontSize: 14 }}>
        How {subject === "all" ? "the curriculum" : subject} builds from one grade to the next. Read down a term to check that each grade goes further than the one before, with no gaps or repeats.
      </p>
      <div style={{ ...card, padding: 8, overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%", minWidth: 640 }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left", fontSize: 12, padding: 6, borderBottom: "2px solid #E8E4E6", width: 100 }}>Grade</th>
              {TERMS.map((t) => <th key={t.id} style={{ textAlign: "left", fontSize: 12, padding: 6, borderBottom: "2px solid #E8E4E6" }}>{t.name} <span className="bsf-muted" style={{ fontWeight: 400 }}>· {shortDate(t.start)} – {shortDate(t.end)} · {weeksLabel(weeksBetween(t.start, t.end))}</span></th>)}
            </tr>
          </thead>
          <tbody>
            {grades.map((g) => {
              const mine = units.filter((p) => (p.grades || []).includes(g) && show(p));
              return (
                <tr key={g}>
                  <td style={{ verticalAlign: "top", padding: 6, borderBottom: "1px solid #F3E9EB", fontWeight: 700, fontSize: 14 }}>{g}</td>
                  {TERMS.map((t) => {
                    const here = mine.filter((p) => termOf(p.startDate) === t.id).sort((a, b) => (a.startDate || "").localeCompare(b.startDate || ""));
                    return (
                      <td key={t.id} style={{ verticalAlign: "top", padding: 6, borderBottom: "1px solid #F3E9EB", borderLeft: "1px solid #F3E9EB", background: here.length ? "#fff" : "#FBF7F2", minWidth: 170 }}>
                        {here.map((p) => <UnitPill key={p.id} p={p} onOpen={onOpen} />)}
                        {here.length === 0 && <span style={{ fontSize: 12, color: "#B39A6B" }}>Nothing planned</span>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {units.some((p) => !p.startDate && show(p)) && (
        <p className="bsf-muted" style={{ fontSize: 12 }}>Units without a start date are not shown here. Add dates in Stage 1.</p>
      )}
    </>
  );
}

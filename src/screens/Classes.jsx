import { useEffect, useMemo, useState } from "react";
import { copyBlocked } from "../lib/copyGuard";
import { Plus, Trash2, Printer, Download, Pencil, AlertTriangle } from "lucide-react";
import { GRADES } from "../data/constants";
import { uid } from "../lib/format";
import { supabase } from "../lib/supabaseClient";
import { Field, Modal, StudentThumb } from "../ui/common";
import { COLORS, chip, chipOn } from "../ui/tokens";

// Class rosters (Myri, 14 Dec 2026): one class at a time, as a proper roster.
// Team (homeroom teacher, assistant, specialists), counts (girls, boys, ages, nationalities)
// and a table: photo, name (last, first), grade, sex, date of birth and age, nationality,
// first language (from the family check-in), student ID, health alerts. Print and CSV download.
// Homeroom teacher comes from students.home_teacher_id (most common in the class), staff names
// from class_roster_extras(). Teachers and assistants see only the students in their grades.
// Admin still creates, edits and removes classes here.

const SORTS = [
  { id: "last", label: "Last name" },
  { id: "first", label: "First name" },
  { id: "grade", label: "Grade" },
  { id: "sex", label: "Sex" },
  { id: "age", label: "Age" }
];

const gi = (g) => { const i = GRADES.indexOf(g); return i < 0 ? 99 : i; };
const firstOf = (s) => s.firstName || (s.name || "").split(" ")[0] || "";
const lastOf = (s) => s.lastName || (s.name || "").split(" ").slice(1).join(" ") || "";
const rosterName = (s) => {
  const last = lastOf(s);
  const first = [s.firstName || firstOf(s), s.middleName].filter(Boolean).join(" ");
  return last ? `${last.toUpperCase()}, ${first}` : s.name || first;
};
const sexOf = (s) => { const g = String(s.gender || "").toLowerCase(); return g.startsWith("f") ? "F" : g.startsWith("m") ? "M" : ""; };
const ageMonths = (dob) => {
  if (!dob) return null;
  const d = new Date(dob + "T12:00:00"); if (Number.isNaN(d.getTime())) return null;
  const n = new Date();
  let m = (n.getFullYear() - d.getFullYear()) * 12 + (n.getMonth() - d.getMonth());
  if (n.getDate() < d.getDate()) m -= 1;
  return m;
};
const ageText = (dob) => {
  const m = ageMonths(dob); if (m === null) return "";
  const y = Math.floor(m / 12), r = m % 12;
  return y < 6 ? `${y} y ${r} m` : `${y}`;
};
const fmtDob = (dob) => {
  if (!dob) return "";
  const d = new Date(dob + "T12:00:00");
  return Number.isNaN(d.getTime()) ? dob : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};
const nats = (s) => (s.nationalities && s.nationalities.length ? s.nationalities : s.nationality ? [s.nationality] : []);
const alertsOf = (s) => [s.allergies && `Allergies: ${s.allergies}`, s.medicalConditions && `Medical: ${s.medicalConditions}`].filter((x) => x && String(x).trim());
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const th = { textAlign: "left", padding: "8px 8px", fontSize: 12, fontWeight: 600, color: COLORS.muted, borderBottom: `1px solid ${COLORS.line}`, whiteSpace: "nowrap" };
const td = { padding: "8px 8px", fontSize: 14, borderBottom: `1px solid ${COLORS.line}`, verticalAlign: "middle" };
const missing = <span style={{ fontSize: 12, color: COLORS.warn }}>Missing</span>;

function ClassesTab({ data, persist, profile }) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState("");
  const [studentIds, setStudentIds] = useState([]);
  const [formError, setFormError] = useState("");
  const [selected, setSelected] = useState(null);
  const [sort, setSort] = useState("last");
  const [extras, setExtras] = useState({ staff: [], students: [] });

  useEffect(() => {
    supabase.rpc("class_roster_extras").then(({ data: d }) => { if (d && d.staff) setExtras(d); });
  }, []);

  const isTeacherRole = profile?.role === "teacher" || profile?.role === "learning_assistant";
  const isAdmin = profile?.role === "admin";
  const myAssignedGrades = profile?.grades_assigned || [];
  const students = data.students || [];
  const byId = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const extraOf = useMemo(() => new Map((extras.students || []).map((x) => [x.legacy_id, x])), [extras]);
  const staffById = useMemo(() => new Map((extras.staff || []).map((p) => [p.id, p])), [extras]);

  const visibleIds = (c) => (c.studentIds || []).filter((id) => {
    const s = byId.get(id);
    return s && (!isTeacherRole || myAssignedGrades.includes(s.grade));
  });

  const allClasses = data.classes || [];
  const classes = (isTeacherRole ? allClasses.filter((c) => visibleIds(c).length > 0) : allClasses)
    .map((c) => ({ ...c, grades: [...new Set(visibleIds(c).map((id) => byId.get(id)?.grade).filter(Boolean))].sort((a, b) => gi(a) - gi(b)) }))
    .sort((a, b) => gi(a.grades[0]) - gi(b.grades[0]) || a.name.localeCompare(b.name));

  const current = classes.find((c) => c.id === selected) || classes[0] || null;

  // ---- admin: add, edit, remove classes ----
  const sortedStudents = [...students].sort((a, b) => gi(a.grade) - gi(b.grade) || a.name.localeCompare(b.name));
  const openAdd = () => { setEditingId(null); setName(""); setStudentIds([]); setFormError(""); setShowForm(true); };
  const openEdit = (cls) => { setEditingId(cls.id); setName(cls.name); setStudentIds(cls.studentIds || []); setFormError(""); setShowForm(true); };
  const toggleStudent = (id) => setStudentIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const saveClass = () => {
    if (!name.trim()) { setFormError("Please enter a class name before saving."); return; }
    if (editingId) persist({ ...data, classes: allClasses.map((c) => (c.id === editingId ? { ...c, name, studentIds } : c)) });
    else { const id = uid(); persist({ ...data, classes: [...allClasses, { id, name, studentIds }] }); setSelected(id); }
    setShowForm(false);
  };
  const removeClass = (c) => {
    if (!window.confirm(`Remove the class "${c.name}"? The students stay on the Hub; only this group is removed.`)) return;
    persist({ ...data, classes: allClasses.filter((x) => x.id !== c.id) });
    setSelected(null);
  };

  // ---- the roster of the selected class ----
  const roster = useMemo(() => {
    if (!current) return [];
    const rows = visibleIds(current).map((id) => byId.get(id)).filter(Boolean);
    const cmp = {
      last: (a, b) => lastOf(a).localeCompare(lastOf(b)) || firstOf(a).localeCompare(firstOf(b)),
      first: (a, b) => firstOf(a).localeCompare(firstOf(b)) || lastOf(a).localeCompare(lastOf(b)),
      grade: (a, b) => gi(a.grade) - gi(b.grade) || lastOf(a).localeCompare(lastOf(b)),
      sex: (a, b) => sexOf(a).localeCompare(sexOf(b)) || lastOf(a).localeCompare(lastOf(b)),
      age: (a, b) => (ageMonths(b.dob) ?? -1) - (ageMonths(a.dob) ?? -1)
    }[sort];
    return rows.sort(cmp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, sort, byId, isTeacherRole]);

  const team = useMemo(() => {
    if (!current) return null;
    const counts = new Map();
    roster.forEach((s) => { const t = extraOf.get(s.id)?.home_teacher_id; if (t) counts.set(t, (counts.get(t) || 0) + 1); });
    const homeId = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const home = homeId ? staffById.get(homeId) : null;
    const covers = (p) => (p.grades || []).some((g) => current.grades.includes(g));
    const assistants = (extras.staff || []).filter((p) => p.role === "learning_assistant" && covers(p));
    const specialists = (extras.staff || []).filter((p) => p.role === "teacher" && (p.subjects || []).length > 0 && covers(p));
    const others = (extras.staff || []).filter((p) => p.role === "teacher" && !(p.subjects || []).length && covers(p) && p.id !== homeId && !counts.has(p.id));
    const alsoHome = [...counts.keys()].filter((id) => id !== homeId).map((id) => staffById.get(id)).filter(Boolean);
    return { home, alsoHome, assistants, specialists, others };
  }, [current, roster, extras, extraOf, staffById]);

  const girls = roster.filter((s) => sexOf(s) === "F").length;
  const boys = roster.filter((s) => sexOf(s) === "M").length;
  const ages = roster.map((s) => ageMonths(s.dob)).filter((m) => m !== null);
  const natSet = [...new Set(roster.flatMap(nats))];
  const incomplete = roster.filter((s) => !sexOf(s) || !s.dob || !nats(s).length).length;
  const schoolKids = classes.flatMap((c) => visibleIds(c)).filter((id, i, a) => a.indexOf(id) === i).map((id) => byId.get(id));

  const rowData = (s, i) => {
    const x = extraOf.get(s.id) || {};
    return [i + 1, rosterName(s), s.grade, sexOf(s), fmtDob(s.dob), ageText(s.dob), nats(s).join(", "), x.first_language || "", s.studentIdNumber || "", alertsOf(s).join("; ")];
  };
  const HEAD = ["#", "Name", "Grade", "Sex", "Date of birth", "Age", "Nationality", "First language", "Student ID", "Health alerts"];

  function downloadCsv() {
    const lines = [HEAD, ...roster.map(rowData)].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","));
    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `Class roster ${current.name.replace(/[^\p{L}\p{N} ._-]/gu, " ").trim()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function printRoster() {
    const teamLine = [team?.home && `Homeroom teacher: ${team.home.name}`, team?.assistants.length && `Assistant: ${team.assistants.map((p) => p.name).join(", ")}`].filter(Boolean).join(" · ");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Class roster ${esc(current.name)}</title>
<style>body{font-family:Arial,Helvetica,sans-serif;color:#241012;margin:24px}h1{font-size:20px;margin:0}p{margin:4px 0;font-size:12px;color:#3B4A4C}
table{border-collapse:collapse;width:100%;margin-top:12px;font-size:12px}th,td{border:1px solid #ccc;padding:5px 6px;text-align:left;vertical-align:top}th{background:#F5E4E6}
.brand{color:#801524;font-weight:700;font-size:13px;letter-spacing:.04em}@page{size:landscape;margin:12mm}</style></head><body>
<div class="brand">BRIGHTSTEPS INTERNATIONAL SCHOOL</div><h1>Class roster: ${esc(current.name)}</h1>
<p>${esc(teamLine)}</p><p>${roster.length} students · ${girls} girls · ${boys} boys · Printed ${esc(new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }))}</p>
<table><thead><tr>${HEAD.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>
${roster.map((s, i) => `<tr>${rowData(s, i).map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}
</tbody></table><p style="margin-top:10px">Confidential: for school staff only.</p></body></html>`;
    const w = window.open("", "_blank");
    if (!w) { window.alert("Please allow pop-ups to print the roster."); return; }
    w.document.write(html); w.document.close(); w.focus();
    setTimeout(() => w.print(), 300);
  }

  const person = (p, note) => p ? <span><strong>{p.name}</strong>{note ? <span className="bsf-muted"> · {note}</span> : null}</span> : null;

  return (
    <div className="bsf-screen">
      <div className="bsf-hero">
        <p className="bsf-eyebrow">Classes</p>
        <h1>Class rosters</h1>
        {schoolKids.length > 0 && (
          <p className="bsf-muted" style={{ margin: "4px 0 0" }}>
            {classes.length} class{classes.length === 1 ? "" : "es"} · {schoolKids.length} students · {schoolKids.filter((s) => sexOf(s) === "F").length} girls · {schoolKids.filter((s) => sexOf(s) === "M").length} boys
          </p>
        )}
      </div>

      {students.length === 0 && !isTeacherRole && <p className="bsf-empty">Add students first, then group them into classes here.</p>}
      {classes.length === 0 && students.length > 0 && <p className="bsf-empty">No classes yet.{!isTeacherRole && " Group students by homeroom, even across grade levels."}</p>}

      {classes.length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", margin: "4px 0 12px" }}>
          {classes.map((c) => (
            <button key={c.id} type="button" style={current?.id === c.id ? chipOn : chip} onClick={() => setSelected(c.id)}>
              {c.name} · {visibleIds(c).length}
            </button>
          ))}
          {isAdmin && <button type="button" className="bsf-textbtn" onClick={openAdd} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Plus size={15} /> New class</button>}
        </div>
      )}
      {classes.length === 0 && isAdmin && students.length > 0 && <button className="bsf-btn" onClick={openAdd}><Plus size={16} /> New class</button>}

      {current && (
        <section className="bsf-card">
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "flex-start" }}>
            <div>
              <h2 style={{ margin: 0 }}>{current.name}</h2>
              <p className="bsf-muted" style={{ margin: "2px 0 0" }}>{current.grades.join(", ") || "No students yet"}</p>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {!copyBlocked() && <button type="button" style={chip} onClick={printRoster} disabled={!roster.length}><Printer size={14} style={{ verticalAlign: -2 }} /> Print</button>}
              {!copyBlocked() && <button type="button" style={chip} onClick={downloadCsv} disabled={!roster.length}><Download size={14} style={{ verticalAlign: -2 }} /> Download</button>}
              {isAdmin && <button type="button" style={chip} onClick={() => openEdit(current)}><Pencil size={14} style={{ verticalAlign: -2 }} /> Edit class</button>}
              {isAdmin && <button type="button" style={{ ...chip, color: COLORS.bad }} onClick={() => removeClass(current)} aria-label="Remove class"><Trash2 size={14} style={{ verticalAlign: -2 }} /></button>}
            </div>
          </div>

          {team && (
            <div style={{ display: "grid", gap: 4, fontSize: 14, margin: "12px 0", padding: "10px 12px", background: COLORS.surface2, borderRadius: 10 }}>
              <div><span className="bsf-muted">Homeroom teacher: </span>{team.home ? person(team.home) : missing}
                {team.alsoHome.length > 0 && <span className="bsf-muted"> (also listed for some students: {team.alsoHome.map((p) => p.name).join(", ")})</span>}</div>
              {team.assistants.length > 0 && <div><span className="bsf-muted">Learning assistant: </span>{team.assistants.map((p) => p.name).join(", ")}</div>}
              {team.others.length > 0 && <div><span className="bsf-muted">Also teaching this class: </span>{team.others.map((p) => p.name).join(", ")}</div>}
              {team.specialists.length > 0 && <div><span className="bsf-muted">Specialists: </span>{team.specialists.map((p) => `${p.name} (${(p.subjects || []).join(", ")})`).join(" · ")}</div>}
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 8, marginBottom: 12 }}>
            {[
              ["Students", roster.length],
              ["Girls", girls],
              ["Boys", boys],
              ["Ages", ages.length ? `${Math.floor(Math.min(...ages) / 12)} to ${Math.floor(Math.max(...ages) / 12)}` : "-"],
              ["Nationalities", natSet.length]
            ].map(([l, v]) => (
              <div key={l} style={{ border: `1px solid ${COLORS.line}`, borderRadius: 10, padding: "8px 10px" }} title={l === "Nationalities" ? natSet.join(", ") : undefined}>
                <div style={{ fontSize: 12, color: COLORS.muted }}>{l}</div>
                <div style={{ fontSize: 18, fontWeight: 700 }}>{v}</div>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
            <span className="bsf-muted" style={{ fontSize: 13 }}>Sort by</span>
            {SORTS.map((o) => <button key={o.id} type="button" style={sort === o.id ? chipOn : chip} onClick={() => setSort(o.id)}>{o.label}</button>)}
          </div>
          {isAdmin && incomplete > 0 && (
            <p style={{ fontSize: 13, color: COLORS.warn, margin: "0 0 6px" }}>
              {incomplete} student{incomplete === 1 ? " is" : "s are"} missing sex, date of birth or nationality. Fill these in from Students.
            </p>
          )}

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 760 }}>
              <thead>
                <tr>{["#", "", "Name", "Grade", "Sex", "Date of birth", "Age", "Nationality", "First language", "Student ID", "Health"].map((h, i) => <th key={i} style={th}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {roster.map((s, i) => {
                  const x = extraOf.get(s.id) || {};
                  const al = alertsOf(s);
                  return (
                    <tr key={s.id}>
                      <td style={{ ...td, color: COLORS.muted, width: 28 }}>{i + 1}</td>
                      <td style={{ ...td, width: 40 }}><StudentThumb photo={s.photo} /></td>
                      <td style={{ ...td, fontWeight: 600 }}>{rosterName(s)}</td>
                      <td style={td}>{s.grade}</td>
                      <td style={td}>{sexOf(s) || missing}</td>
                      <td style={{ ...td, whiteSpace: "nowrap" }}>{s.dob ? fmtDob(s.dob) : missing}</td>
                      <td style={{ ...td, whiteSpace: "nowrap" }}>{ageText(s.dob)}</td>
                      <td style={td}>{nats(s).join(", ") || missing}</td>
                      <td style={td}>{x.first_language || <span className="bsf-muted" style={{ fontSize: 12 }}>Not yet</span>}</td>
                      <td style={{ ...td, whiteSpace: "nowrap" }}>{s.studentIdNumber || ""}</td>
                      <td style={td}>
                        {al.length > 0 && (
                          <span title={al.join("\n")} style={{ display: "inline-flex", alignItems: "center", gap: 4, color: COLORS.bad, fontSize: 13 }}>
                            <AlertTriangle size={14} /> {al.join("; ")}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!roster.length && <p className="bsf-empty">No students in this class yet.</p>}
          <p className="bsf-muted" style={{ fontSize: 12, margin: "10px 0 0" }}>First language comes from the family check-in. Health alerts come from each student's record. Confidential: for school staff only.</p>
        </section>
      )}

      {showForm && isAdmin && (
        <Modal title={editingId ? "Edit class" : "New class"} onClose={() => setShowForm(false)}>
          <Field label="Class name">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Pre-Nursery / PreK, Grade 1 / 2" />
          </Field>
          <Field label="Students">
            <div className="bsf-checklist">
              {sortedStudents.map((s) => (
                <label key={s.id} className="bsf-checklist-row">
                  <input type="checkbox" checked={studentIds.includes(s.id)} onChange={() => toggleStudent(s.id)} />
                  <span>{s.name} <span className="bsf-muted">· {s.grade}</span></span>
                </label>
              ))}
            </div>
          </Field>
          <button className="bsf-btn bsf-btn-block" onClick={saveClass}>Save class</button>
          {formError && <p className="bsf-formerror">{formError}</p>}
        </Modal>
      )}
    </div>
  );
}

export { ClassesTab };

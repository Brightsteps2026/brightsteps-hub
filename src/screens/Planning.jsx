import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import AttachmentField from "../AttachmentField";
import { GRADES } from "../data/constants";
import UnitPlanner, { STATUS, isMiddleUnit, planSubjects, openCount } from "./UnitPlanner";
import { uid, todayStr } from "../lib/format";
import { Field, Modal } from "../ui/common";
import { LoadCurriculumFiles, CurriculumStandards } from "./CurriculumExtras";
import ProgramOfInquiry from "./ProgramOfInquiry";
import { CurriculumOverview, YearPlan, AcrossGrades, termOf, TERMS } from "./CurriculumMaps";
import { TermStandardsSection } from "../TermStandards";

// "Whole school" documents appear in every grade.
const WHOLE = "Whole school";
const docGrades = (d) => (Array.isArray(d.grades) ? d.grades : []);
const isUnsorted = (d) => docGrades(d).length === 0;

// A teacher with this many grades or more is a whole-school specialist
// (PE, swimming, French...), not a class teacher.
const SPECIALIST_GRADE_COUNT = 5;

// Who may change a unit plan (Myri, 3 Nov 2026): teachers see every unit,
// but only change their own. New units record who created them. Older units
// (made before that) belong to the class teacher(s) of the unit's grades.
// The grades a teacher plans units for: profiles.unit_grades when the office has
// set it (e.g. Maryliz: Grade 6–7 only), otherwise their usual grades.
export function unitGradesOf(profile) {
  // Specialists (swimming, PE, art, music) do no unit planning this school year (Myri, 17 Dec 2026).
  if (profile?.curriculum_exempt) return [];
  const list = Array.isArray(profile?.unit_grades) && profile.unit_grades.length > 0 ? profile.unit_grades : profile?.grades_assigned;
  return (Array.isArray(list) ? list : []).filter((g) => GRADES.includes(g));
}

export function canEditUnit(plan, profile) {
  if (profile?.role === "admin") return true;
  if (profile?.role !== "teacher") return false;
  if (!plan) return true; // a brand-new unit
  const mine = unitGradesOf(profile);
  const grades = plan.grades || [];
  // Even their own unit becomes view only if it covers a grade they no longer plan for.
  if (!grades.every((g) => mine.includes(g))) return false;
  if (plan.createdBy) return plan.createdBy === profile.id;
  return mine.length > 0 && mine.length < SPECIALIST_GRADE_COUNT && grades.length > 0 && grades.every((g) => mine.includes(g));
}

function PlanningTab({ data, persist, profile }) {
  const isAdmin = profile?.role === "admin";
  const seesAllGrades = isAdmin || profile?.role === "viewer";
  const myGrades = (Array.isArray(profile?.grades_assigned) ? profile.grades_assigned : []).filter((g) => GRADES.includes(g));
  // Teachers only work with their own grades' documents (plus Whole school ones, read only).
  const canEditDoc = (d) => isAdmin || (docGrades(d).length > 0 && docGrades(d).every((g) => myGrades.includes(g)));
  const docFormGrades = isAdmin ? [WHOLE, ...GRADES] : GRADES.filter((g) => myGrades.includes(g));

  // Term standards (15 Dec 2026, Myri): moved from Assessment to Curriculum.
  // Same rules as before: admin and viewer see every grade; teachers change their own
  // grades; assistants see their grades read only.
  const assistantOf = (Array.isArray(profile?.assistant_grades) ? profile.assistant_grades : []).filter((g) => GRADES.includes(g));
  const stdEditGrades = isAdmin ? GRADES : profile?.role === "teacher" ? myGrades.filter((g) => !assistantOf.includes(g)) : [];
  const stdGrades = seesAllGrades ? GRADES : GRADES.filter((g) => stdEditGrades.includes(g) || assistantOf.includes(g) || (profile?.role === "learning_assistant" && myGrades.includes(g)));

  const [curriculumView, setCurriculumView] = useState("overview");
  const [mapGrade, setMapGrade] = useState(null);
  // null = list; "new" = a new unit; otherwise the id of the unit being edited.
  const [editing, setEditing] = useState(null);
  const [gradeFilter, setGradeFilter] = useState(null);
  // A new unit started from an empty box of the program of inquiry map (grade and theme filled in).
  const [prefill, setPrefill] = useState(null);

  const [showDocForm, setShowDocForm] = useState(false);
  const [editingDocId, setEditingDocId] = useState(null);
  const [docForm, setDocForm] = useState({ title: "", subject: CURRICULUM_SUBJECTS[0], grades: [], description: "", files: [] });
  const [docFormError, setDocFormError] = useState("");
  const [docSubjectFilter, setDocSubjectFilter] = useState(null);
  // Teachers open on their own (first) grade; the admin opens on Whole school.
  const [docGrade, setDocGrade] = useState(!isAdmin && myGrades.length ? myGrades[0] : WHOLE);
  const [showSort, setShowSort] = useState(false);
  const [sortPicks, setSortPicks] = useState({});

  const documents = [...(data.curriculumDocuments || [])].sort((a, b) => a.title.localeCompare(b.title));
  const mapGrades = GRADES.filter((g) => (data.students || []).some((s) => s.grade === g) || (data.plans || []).some((p) => (p.grades || []).includes(g) && (!p.startDate || p.startDate >= "2026-08-01")));
  const unsorted = documents.filter(isUnsorted);
  // A grade shows its own documents plus Whole school ones. Whole school also
  // shows documents that haven't been given a grade yet, so nothing is hidden.
  const inGrade = (d) =>
    docGrade === WHOLE
      ? docGrades(d).includes(WHOLE) || isUnsorted(d)
      : docGrades(d).includes(docGrade) || docGrades(d).includes(WHOLE);
  const gradeDocs = documents.filter(inGrade);
  const filteredDocs = docSubjectFilter ? gradeDocs.filter((d) => d.subject === docSubjectFilter) : gradeDocs;
  const subjectCount = (s) => gradeDocs.filter((d) => d.subject === s).length;
  const gradeOrder = seesAllGrades
    ? [WHOLE, ...myGrades, ...GRADES.filter((g) => !myGrades.includes(g))]
    : [WHOLE, ...GRADES.filter((g) => myGrades.includes(g))];

  const gradeLabel = (d) => {
    const g = docGrades(d);
    if (g.includes(WHOLE)) return WHOLE;
    if (g.length === 0) return "No grade yet";
    return GRADES.filter((x) => g.includes(x)).join(", ");
  };

  // Picking grades: Whole school on its own, or one or more grades.
  const toggleGrade = (list, g) => {
    if (g === WHOLE) return list.includes(WHOLE) ? [] : [WHOLE];
    const rest = list.filter((x) => x !== WHOLE);
    return rest.includes(g) ? rest.filter((x) => x !== g) : [...rest, g];
  };

  const openAddDoc = () => {
    setEditingDocId(null);
    setDocForm({
      title: "",
      subject: docSubjectFilter && CURRICULUM_SUBJECTS.includes(docSubjectFilter) ? docSubjectFilter : CURRICULUM_SUBJECTS[0],
      grades: docFormGrades.includes(docGrade) ? [docGrade] : docFormGrades.slice(0, 1),
      description: "",
      files: []
    });
    setDocFormError("");
    setShowDocForm(true);
  };

  const openEditDoc = (d) => {
    setEditingDocId(d.id);
    setDocForm({ title: d.title, subject: d.subject, grades: docGrades(d), description: d.description || "", files: d.files || [] });
    setDocFormError("");
    setShowDocForm(true);
  };
  const editingDoc = editingDocId ? documents.find((d) => d.id === editingDocId) : null;
  const docReadOnly = !!editingDoc && !canEditDoc(editingDoc);

  const saveDoc = () => {
    if (!docForm.title.trim()) {
      setDocFormError("Please give this document a title.");
      return;
    }
    if (!isAdmin && docForm.grades.some((g) => !myGrades.includes(g))) {
      setDocFormError("You can only file documents under your own grades.");
      return;
    }
    if (docForm.grades.length === 0) {
      setDocFormError("Choose at least one grade, or Whole school.");
      return;
    }
    if (editingDocId) {
      persist({ ...data, curriculumDocuments: (data.curriculumDocuments || []).map((d) => (d.id === editingDocId ? { ...d, ...docForm } : d)) });
    } else {
      persist({ ...data, curriculumDocuments: [...(data.curriculumDocuments || []), { id: uid(), date: todayStr(), ...docForm }] });
    }
    setShowDocForm(false);
    setDocFormError("");
  };

  const removeDoc = (d) => {
    if (!canEditDoc(d)) return;
    if (!window.confirm(`Delete "${d.title}"? This cannot be undone.`)) return;
    persist({ ...data, curriculumDocuments: (data.curriculumDocuments || []).filter((x) => x.id !== d.id) });
  };

  // "To sort": give an older document its grade(s).
  const saveSorted = (d) => {
    const grades = sortPicks[d.id] || [];
    if (grades.length === 0) return;
    persist({ ...data, curriculumDocuments: (data.curriculumDocuments || []).map((x) => (x.id === d.id ? { ...x, grades } : x)) });
    setSortPicks((p) => { const n = { ...p }; delete n[d.id]; return n; });
  };

  const plans = [...data.plans].sort((a, b) => (a.startDate || "").localeCompare(b.startDate || ""));
  const filtered = gradeFilter
    ? plans.filter((p) => (p.grades || []).includes(gradeFilter))
    : plans;
  const editingPlan = editing && editing !== "new" ? data.plans.find((p) => p.id === editing) : null;

  const savePlan = (plan) => {
    const existing = data.plans.find((p) => p.id === plan.id);
    if (!canEditUnit(existing, profile)) return;
    if (!isAdmin && !(plan.grades || []).every((g) => unitGradesOf(profile).includes(g))) {
      window.alert(`You can only plan units for ${unitGradesOf(profile).join(", ") || "your own grades"}.`);
      return;
    }
    const exists = !!existing;
    if (!exists && !plan.createdBy) plan = { ...plan, createdBy: profile?.id, createdByName: profile?.full_name || "" };
    persist({ ...data, plans: exists ? data.plans.map((p) => (p.id === plan.id ? plan : p)) : [...data.plans, plan] });
    if (editing === "new") setEditing(plan.id);
  };

  // Copy a unit's rubric to the Assessment rubric library (criteria become its items).
  // One library entry per unit: adding again replaces it.
  const addRubricToLibrary = (unit, rubric) => {
    const id = `unit-${unit.id || "new"}`;
    const entry = {
      id, name: `${(unit.title || "Unit").trim()} (${(unit.grades || []).join(", ")})`,
      subject: (unit.subjects || []).join(", "),
      items: (rubric.rows || []).map((r) => r.criterion).filter(Boolean),
      levels: rubric.levels, descriptors: (rubric.rows || []).map((r) => r.descriptors), fromUnit: unit.id || ""
    };
    const rest = (data.rubrics || []).filter((r) => r.id !== id);
    persist({ ...data, rubrics: [...rest, entry] });
  };

  const removePlan = (id) => {
    if (!canEditUnit(data.plans.find((p) => p.id === id), profile)) return;
    if (!window.confirm("Delete this unit plan?")) return;
    persist({ ...data, plans: data.plans.filter((p) => p.id !== id) });
  };

  if (editing) {
    return (
      <UnitPlanner
        plan={editingPlan || (editing === "new" ? prefill : null)}
        data={data}
        onSave={savePlan}
        onClose={() => { setEditing(null); setPrefill(null); }}
        readOnly={!canEditUnit(editingPlan, profile)}
        gradeOptions={isAdmin ? GRADES : unitGradesOf(profile)}
        onAddRubric={addRubricToLibrary}
      />
    );
  }

  return (
    <div className="bsf-screen">
      <div className="bsf-hero">
        <p className="bsf-eyebrow">Curriculum · 2026–2027</p>
        <h1>{CURRICULUM_VIEWS.find((v) => v.id === curriculumView)?.title}</h1>
        <p className="bsf-muted" style={{ margin: "4px 0 0" }}>{data.plans.length} unit{data.plans.length === 1 ? "" : "s"} · {documents.length} document{documents.length === 1 ? "" : "s"} · {mapGrades.length} grades</p>
      </div>

      <div className="bsf-tiletoggle" role="tablist" style={{ overflowX: "auto", flexWrap: "nowrap" }}>
        {CURRICULUM_VIEWS.map((v) => (
          <button key={v.id} role="tab" aria-selected={curriculumView === v.id} style={{ flex: "1 0 auto", whiteSpace: "nowrap" }}
            className={`bsf-tiletoggle-btn ${curriculumView === v.id ? "active" : ""}`} onClick={() => setCurriculumView(v.id)}>{v.label}</button>
        ))}
      </div>

      {curriculumView === "standards" && (
        stdGrades.length > 0
          ? <TermStandardsSection grades={stdGrades} editGrades={stdEditGrades} />
          : <section className="bsf-card"><p className="bsf-muted" style={{ margin: 0 }}>No class is assigned to your account yet. Please ask the school office to add your grades.</p></section>
      )}
      {curriculumView === "overview" && (
        <CurriculumOverview plans={data.plans || []} documents={documents} grades={mapGrades}
          onYearPlan={(g) => { setMapGrade(g); setCurriculumView("year"); }} />
      )}
      {curriculumView === "year" && (
        <YearPlan plans={data.plans || []} grades={mapGrades} grade={mapGrade || mapGrades[0]} setGrade={setMapGrade} onOpen={(id) => setEditing(id)} />
      )}
      {curriculumView === "across" && (
        <AcrossGrades plans={data.plans || []} grades={mapGrades} onOpen={(id) => setEditing(id)} />
      )}

      {curriculumView === "documents" && (
        <>
          <div className="bsf-screen-head" style={{ marginBottom: 0 }}>
            <span />
            {(isAdmin || myGrades.length > 0) && <button className="bsf-btn" onClick={openAddDoc}><Plus size={16} /> Add document</button>}
          </div>

          {isAdmin && unsorted.length > 0 && (
            <section className="bsf-card" style={{ background: "#FDF1D6", borderColor: "#EBD3A4" }}>
              <div className="bsf-row-head" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <strong style={{ color: "#946200" }}>To sort · {unsorted.length} document{unsorted.length === 1 ? "" : "s"}</strong>
                  <p className="bsf-muted" style={{ margin: "2px 0 0" }}>Older documents with no grade yet. Give each one its grade(s).</p>
                </div>
                <button className="bsf-btn" onClick={() => setShowSort(true)}>Sort now</button>
              </div>
            </section>
          )}

          {isAdmin && <LoadCurriculumFiles data={data} persist={persist} />}

          <section className="bsf-card">
            <h2>Grade</h2>
            <div className="bsf-chiprow">
              {gradeOrder.map((g) => (
                <button key={g} className={`bsf-chip ${docGrade === g ? "active" : ""}`} onClick={() => { setDocGrade(g); setDocSubjectFilter(null); }}>{g}</button>
              ))}
            </div>
            <h2 style={{ marginTop: 14 }}>Subject</h2>
            <div className="bsf-chiprow">
              <button className={`bsf-chip ${docSubjectFilter === null ? "active" : ""}`} onClick={() => setDocSubjectFilter(null)}>All · {gradeDocs.length}</button>
              {[
                ...CURRICULUM_SUBJECTS,
                // Only show a retired subject if a document is actually still filed under it.
                ...RETIRED_CURRICULUM_SUBJECTS.filter((r) => gradeDocs.some((d) => d.subject === r))
              ].map((s) => (
                <button key={s} className={`bsf-chip ${docSubjectFilter === s ? "active" : ""}`} onClick={() => setDocSubjectFilter(s)}>{s} · {subjectCount(s)}</button>
              ))}
            </div>
          </section>

          <CurriculumStandards grade={docGrade} subject={docSubjectFilter} />

          <section className="bsf-list">
            {filteredDocs.length === 0 && (
              <p className="bsf-empty">No documents yet for {docGrade}{docSubjectFilter ? ` · ${docSubjectFilter}` : ""}.</p>
            )}
            {filteredDocs.map((d) => (
              <div key={d.id} className="bsf-card bsf-student bsf-clickable" onClick={() => openEditDoc(d)}>
                <div>
                  <span className="bsf-tag">{d.subject}</span>
                  <span className="bsf-muted" style={{ marginLeft: 8, fontSize: 12 }}>{gradeLabel(d)}</span>
                  <strong style={{ display: "block", marginTop: 4 }}>{d.title}</strong>
                  {d.description && <p className="bsf-muted">{d.description}</p>}
                  {(d.files || []).length > 0 && <p className="bsf-muted">{d.files.length} file{d.files.length === 1 ? "" : "s"} attached</p>}
                </div>
                {canEditDoc(d) && <button className="bsf-iconbtn" onClick={(e) => { e.stopPropagation(); removeDoc(d); }} aria-label="Remove"><Trash2 size={16} /></button>}
              </div>
            ))}
          </section>

          {showDocForm && (
            <Modal title={docReadOnly ? "Curriculum document" : editingDocId ? "Edit document" : "New curriculum document"} onClose={() => setShowDocForm(false)}>
              {docReadOnly ? (
                <>
                  <span className="bsf-tag">{editingDoc.subject}</span>
                  <span className="bsf-muted" style={{ marginLeft: 8, fontSize: 12 }}>{gradeLabel(editingDoc)}</span>
                  <h3 style={{ margin: "8px 0 4px" }}>{editingDoc.title}</h3>
                  {editingDoc.description && <p className="bsf-muted">{editingDoc.description}</p>}
                  {(editingDoc.files || []).length > 0
                    ? <AttachmentField folder="curriculum" files={editingDoc.files} onChange={() => {}} readOnly />
                    : <p className="bsf-muted">No file attached.</p>}
                  <p className="bsf-muted" style={{ fontSize: 12, marginTop: 12 }}>View only. Only the office can change this document.</p>
                </>
              ) : (
              <>
              <Field label="Title">
                <input value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} placeholder="e.g. ELA Handbook" />
              </Field>
              <Field label="Grade(s)">
                <div className="bsf-chiprow">
                  {docFormGrades.map((g) => (
                    <button
                      key={g}
                      type="button"
                      className={`bsf-chip ${docForm.grades.includes(g) ? "active" : ""}`}
                      onClick={() => setDocForm({ ...docForm, grades: toggleGrade(docForm.grades, g) })}
                    >{g}</button>
                  ))}
                </div>
              </Field>
              <Field label="Subject">
                <select value={docForm.subject} onChange={(e) => setDocForm({ ...docForm, subject: e.target.value })}>
                  {CURRICULUM_SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Description (optional)">
                <textarea rows={2} value={docForm.description} onChange={(e) => setDocForm({ ...docForm, description: e.target.value })} placeholder="What this document covers" />
              </Field>
              <Field label="File">
                <AttachmentField folder="curriculum" files={docForm.files} onChange={(files) => setDocForm({ ...docForm, files })} />
              </Field>
              <button className="bsf-btn bsf-btn-block" onClick={saveDoc}>Save document</button>
              {docFormError && <p className="bsf-formerror">{docFormError}</p>}
              </>
              )}
            </Modal>
          )}

          {showSort && (
            <Modal title={`To sort · ${unsorted.length} left`} onClose={() => setShowSort(false)}>
              {unsorted.length === 0 && <p className="bsf-empty">All documents have a grade now.</p>}
              {unsorted.map((d) => {
                const picks = sortPicks[d.id] || [];
                return (
                  <div key={d.id} style={{ borderTop: "1px solid #E8E4E6", padding: "12px 0" }}>
                    <span className="bsf-tag">{d.subject}</span>
                    <strong style={{ display: "block", margin: "4px 0 8px" }}>{d.title}</strong>
                    <div className="bsf-chiprow">
                      {[WHOLE, ...GRADES].map((g) => (
                        <button
                          key={g}
                          type="button"
                          className={`bsf-chip ${picks.includes(g) ? "active" : ""}`}
                          onClick={() => setSortPicks((p) => ({ ...p, [d.id]: toggleGrade(p[d.id] || [], g) }))}
                        >{g}</button>
                      ))}
                    </div>
                    <button className="bsf-btn" style={{ marginTop: 8 }} disabled={picks.length === 0} onClick={() => saveSorted(d)}>Save</button>
                  </div>
                );
              })}
            </Modal>
          )}
        </>
      )}

      {curriculumView === "units" && (
        <>
      <div className="bsf-screen-head" style={{ marginBottom: 0 }}>
        <span />
        {(isAdmin || (profile?.role === "teacher" && unitGradesOf(profile).length > 0)) && <button className="bsf-btn" onClick={() => { setPrefill(null); setEditing("new"); }}><Plus size={16} /> New unit</button>}
      </div>

      <div className="bsf-chiprow">
        <button className={`bsf-chip ${gradeFilter === null ? "active" : ""}`} onClick={() => setGradeFilter(null)}>All</button>
        {GRADES.map((g) => (
          <button key={g} className={`bsf-chip ${gradeFilter === g ? "active" : ""}`} onClick={() => setGradeFilter(g)}>{g}</button>
        ))}
      </div>

      <section className="bsf-list">
        {filtered.length === 0 && <p className="bsf-empty">No units planned yet.</p>}
        {orderedUnits(filtered, gradeFilter).map((p) => p.__heading ? (
          <h2 key={p.__heading} style={{ margin: "14px 0 4px", fontSize: 16 }}>{p.__heading}</h2>
        ) : (
          <div key={p.id} className="bsf-card bsf-student bsf-clickable" onClick={() => setEditing(p.id)}>
            <div>
              <div className="bsf-row-head">
                <span className="bsf-tag">
                  {p.grades && p.grades.length === GRADES.length
                    ? "All grades"
                    : (p.grades || []).join(", ") || p.grade}
                </span>
                {planSubjects(p) && <span className="bsf-muted">{planSubjects(p)}</span>}
                {(() => { const st = STATUS[p.status] || STATUS.draft; const n = openCount(p); return <span style={{ background: st.bg, color: st.fg, borderRadius: 999, padding: "2px 10px", fontSize: 12, fontWeight: 600 }}>{st.label}{n > 0 ? ` · ${n} to fix` : ""}</span>; })()}
                {!canEditUnit(p, profile) && <span className="bsf-muted" style={{ fontSize: 12 }}>View only</span>}
              </div>
              {isMiddleUnit(p.grades) && p.globalContext
                ? <p className="bsf-muted">Global context: {p.globalContext}</p>
                : p.theme && <p className="bsf-muted">Theme: {p.theme}</p>}
              <strong>{p.title}</strong>
              {isMiddleUnit(p.grades) && p.statementOfInquiry ? <p>{p.statementOfInquiry}</p> : p.centralIdea && <p>{p.centralIdea}</p>}
              {p.keyConcepts && <p className="bsf-muted">Key concepts: {p.keyConcepts}</p>}
              {p.linesOfInquiry && <p className="bsf-loi">{p.linesOfInquiry}</p>}
              {(p.startDate || p.endDate) && <p className="bsf-muted">{p.startDate || "?"} to {p.endDate || "?"}</p>}
              <div className="bsf-chiprow bsf-status-chips">
                {p.assessmentSummative ? <span className="bsf-minitag">Summative task</span> : null}
                {p.tuningIn || p.findingOut || p.lessonPlanText || (p.lessonPlanFiles || []).length > 0 ? <span className="bsf-minitag">Learning plan</span> : null}
                {p.evidenceLink || p.evidenceNotes || (p.evidenceFiles || []).length > 0 ? <span className="bsf-minitag">Evidence</span> : null}
                {p.reflection ? <span className="bsf-minitag">Reflection</span> : null}
                {(p.standardIds || []).length > 0 ? <span className="bsf-minitag">{p.standardIds.length} standard{p.standardIds.length === 1 ? "" : "s"}</span> : null}
                {(p.comments || []).length > 0 ? <span className="bsf-minitag">{p.comments.length} note{p.comments.length === 1 ? "" : "s"}</span> : null}
              </div>
            </div>
            {canEditUnit(p, profile) && (
            <button
              className="bsf-iconbtn"
              onClick={(e) => { e.stopPropagation(); removePlan(p.id); }}
              aria-label="Remove"
            >
              <Trash2 size={16} />
            </button>
            )}
          </div>
        ))}
      </section>
        </>
      )}

      {curriculumView === "map" && (
        <ProgramOfInquiry
          plans={data.plans || []}
          students={data.students || []}
          canCreate={(g) => isAdmin || (profile?.role === "teacher" && unitGradesOf(profile).includes(g))}
          onOpen={(id) => setEditing(id)}
          onNew={(p) => { setPrefill(p); setEditing("new"); }}
        />
      )}

    </div>
  );
}

// The Curriculum tab, organized like a curriculum coordinator would (Myri, 6 Dec 2026).
const CURRICULUM_VIEWS = [
  { id: "overview", label: "Overview", title: "Curriculum overview" },
  { id: "year", label: "Year plan", title: "Year plan by grade" },
  { id: "across", label: "Across grades", title: "Across grades" },
  { id: "map", label: "Program of inquiry", title: "Program of inquiry" },
  { id: "units", label: "Units", title: "Unit plans" },
  { id: "standards", label: "Standards", title: "Term standards" },
  { id: "documents", label: "Documents", title: "Curriculum documents" }
];

// Units grouped by grade (school order) and term, oldest first, with a heading before each group.
function orderedUnits(list, gradeFilter) {
  const firstGrade = (p) => {
    const gs = (p.grades || []).filter((g) => !gradeFilter || g === gradeFilter);
    return gs.length ? GRADES.indexOf(gs[0]) : 99;
  };
  const sorted = [...list].sort((a, b) => firstGrade(a) - firstGrade(b) || (a.startDate || "9999").localeCompare(b.startDate || "9999"));
  const out = [];
  let last = "";
  sorted.forEach((p) => {
    const gs = (p.grades || []).filter((g) => !gradeFilter || g === gradeFilter);
    const t = termOf(p.startDate);
    const head = `${gs.length > 1 ? gs.join(" & ") : gs[0] || "No grade"} · ${t ? TERMS[t - 1].name : "No date"}`;
    if (head !== last) { out.push({ __heading: head }); last = head; }
    out.push(p);
  });
  return out;
}

const CURRICULUM_SUBJECTS = ["English Language Arts", "Math", "Unit of Inquiry", "French", "Art", "Music", "Physical Education", "SEL", "Life Skills", "Baseline Assessment"];

// Social Studies and Science were folded into Unit of Inquiry, and the catch-all
// "Other" was replaced by Baseline Assessment. Documents already filed under the
// old names are NOT touched or deleted, they just stop being offered for new
// documents. RETIRED_CURRICULUM_SUBJECTS keeps a filter chip visible for them so
// nothing becomes unreachable in the UI.
const RETIRED_CURRICULUM_SUBJECTS = ["Social Studies", "Science", "Other"];

export { PlanningTab };

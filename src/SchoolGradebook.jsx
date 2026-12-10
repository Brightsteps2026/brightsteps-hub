import { useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import { useAutosaveMap } from "./lib/autosave";
import SaveState from "./ui/SaveState";
import { COLORS, FONT, TONES, card as cardToken, chip, chipOn, primaryBtn, ghostBtn, input, label, pill } from "./ui/tokens";
import { AssessmentTab } from "./screens/Assessment";
import EarlyYearsAssessment from "./EarlyYearsAssessment";
import { TermReportsStaff } from "./TermReports";
import { EY_GRADES, eyEnrichment } from "./data/earlyYears";
import { TermStandardsSection, useAssessmentStandards, StandardsChecklist } from "./TermStandards";
import { useExtraChildren, ExtraChildrenContext, useScopeStudents } from "./lib/extraChildren";
import RubricMarker, { rubricResultText } from "./RubricMarker";

// Staff screen, English only.
// Gradebook backed by the gb_* tables (see gradebook-setup.sql and
// gradebook-types-letters-levels.sql).
//   Grade 3 to Grade 7: each assessment is graded with marks (e.g. 14/20) or a
//   letter (A+ ... F). Term % = 65% summative + 30% formative (quizzes, informal)
//   + 5% homework (any assessment of type Homework), then a letter (15 Nov 2026).
//   A letter counts at the middle of its band (B+ = 88%).
//   Pre-N to Grade 2: the same grid with levels (Emerging, Developing,
//   Meeting, Exceeding); the term level is the one the child got most often.
//   Admin sees and edits everything; teachers edit their own grades;
//   assistants (and a teacher's assistant grades) can only view.

const SCHOOL_YEAR = "2026-2027";
const UPPER = ["Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8"];
const EARLY = ["Pre-N", "PreK", "Kindergarten", "Grade 1", "Grade 2"];
const ALL_GRADES = [...EARLY, ...UPPER];
const SUBJECTS = ["English Language Arts", "Math", "French", "Unit of Inquiry", "Art", "Music", "Physical Education", "Swimming", "Technology"];
// Specials: graded with levels in every grade, and with a written appreciation
// (no levels) in Pre-N, PreK and Kindergarten.
const SPECIALS = ["Art", "Music", "Physical Education", "Swimming", "Technology"];
const COMMENT_GRADES = ["Pre-N", "PreK", "Kindergarten"];
// Admin view of the specialists' report-card levels (Myri, 4 Dec 2026): see every
// class and add or change levels herself.
const ADMIN_SPECIALS = ["Physical Education", "Swimming", "Art", "Music"];

const card = { ...cardToken, marginBottom: 14 };
const secondaryBtn = ghostBtn;
const dangerBtn = { ...ghostBtn, borderColor: "#F09595", color: COLORS.bad };
const statLabel = { fontSize: FONT.xs, color: COLORS.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: ".04em" };
const statValue = { fontSize: 18, fontWeight: 700, marginTop: 4 };

// Letter-grade badge tones (D keeps its own orange; no shared token for it).
const LETTER_TONES = {
  A: TONES.ok,
  B: TONES.brand,
  C: TONES.warn,
  D: { bg: "#FCE6D8", fg: "#8E4214" },
  F: TONES.bad
};

const SCALE = [
  [97, "A+"], [93, "A"], [90, "A−"], [87, "B+"], [83, "B"], [80, "B−"],
  [77, "C+"], [73, "C"], [70, "C−"], [67, "D+"], [63, "D"], [60, "D−"]
];

function letterFor(pct) {
  if (pct == null) return null;
  for (const [min, l] of SCALE) if (pct >= min) return l;
  return "F";
}

// Assessment types, and what each counts as by default (the teacher can change it).
const TYPES = [
  { id: "quiz", label: "Quiz", kind: "formative" },
  { id: "test", label: "Test", kind: "summative" },
  { id: "informal", label: "Informal assessment", kind: "formative" },
  { id: "project", label: "Project", kind: "summative" },
  { id: "presentation", label: "Presentation", kind: "summative" },
  { id: "homework", label: "Homework", kind: "formative" },
  { id: "participation", label: "Participation", kind: "formative" }
];
const typeLabel = (id) => TYPES.find((t) => t.id === id)?.label || "";

// Letters a teacher can give, and the % each one counts as (same as the database).
const LETTERS = ["A+", "A", "A−", "B+", "B", "B−", "C+", "C", "C−", "D+", "D", "D−", "F"];
const LETTER_POINTS = { "A+": 98, "A": 95, "A−": 91, "B+": 88, "B": 85, "B−": 81, "C+": 78, "C": 75, "C−": 71, "D+": 68, "D": 65, "D−": 61, "F": 55 };

// Early-years levels (Pre-N to Grade 2).
const LEVELS = [
  { id: "emerging", short: "E", label: "Emerging", tone: TONES.bad },
  { id: "developing", short: "D", label: "Developing", tone: TONES.warn },
  { id: "meeting", short: "M", label: "Meeting", tone: TONES.ok },
  { id: "exceeding", short: "Ex", label: "Exceeding", tone: TONES.info }
];
// Instead of a level on one assessment: not counted in the term level.
const NO_LEVELS = [
  { id: "nya", short: "NYA", label: "Not yet assessed", tone: TONES.neutral },
  { id: "ie", short: "IE", label: "Insufficient evidence", tone: TONES.neutral }
];
const levelOf = (id) => LEVELS.find((l) => l.id === id) || NO_LEVELS.find((l) => l.id === id);
const isNoLevel = (id) => id === "nya" || id === "ie";

// Specialist subjects (Myri, 3 Dec 2026): two strands, the same from Pre-N to Grade 7.
// The specialist gives one level per strand per term; nothing to write.
const STRANDS = {
  "Music": [
    { id: "1", en: "Singing and playing", fr: "Chanter et jouer" },
    { id: "2", en: "Rhythm and listening", fr: "Rythme et écoute" }
  ],
  "Physical Education": [
    { id: "1", en: "Movement skills", fr: "Habiletés motrices" },
    { id: "2", en: "Teamwork and fair play", fr: "Esprit d'équipe et fair-play" }
  ],
  "Swimming": [
    { id: "1", en: "Water confidence and safety", fr: "Aisance aquatique et sécurité" },
    { id: "2", en: "Swimming skills", fr: "Techniques de nage" }
  ],
  "Art": [
    { id: "1", en: "Materials and techniques", fr: "Matériaux et techniques" },
    { id: "2", en: "Creativity and ideas", fr: "Créativité et idées" }
  ],
  "Technology": [
    { id: "1", en: "Using devices and tools", fr: "Utiliser les outils numériques" },
    { id: "2", en: "Creating and problem solving", fr: "Créer et résoudre des problèmes" }
  ]
};
// 4 Dec 2026 (Myri): specialists give ONE overall level per child per term, no strands,
// no quizzes. STRANDS is kept only so older saved data can still be read.
const SPECIAL_STRANDS_ON = false;
const strandsFor = (subject) => (SPECIAL_STRANDS_ON ? STRANDS[subject] || null : null);
// The subject's overall level from its two strands: the average, rounded up.
function overallFromStrands(scaleIds, levels) {
  const idx = Object.values(levels || {}).map((v) => scaleIds.indexOf(v)).filter((i) => i >= 0);
  if (!idx.length || idx.length < 2) return null;
  return scaleIds[Math.ceil(idx.reduce((a, b) => a + b, 0) / idx.length)];
}

function shortDate(d) {
  if (!d) return "";
  return new Date(d + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function NoteIcon({ filled }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

// "Drop" a grade (10 Dec 2026): a crossed circle next to each box.
function DropIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" /><path d="M5.6 5.6l12.8 12.8" />
    </svg>
  );
}

function LevelChip({ level }) {
  const l = levelOf(level);
  if (!l) return <span style={{ color: COLORS.muted }}>—</span>;
  return (
    <span title={l.label} style={{ ...pill(l.tone), minWidth: 30, textAlign: "center", padding: "3px 8px", fontSize: 13, fontWeight: 700 }}>
      {l.short}
    </span>
  );
}

// The level a child got most often this term. A tie goes to the most recent one.
function termLevelFor(studentId, assessments, marks) {
  const count = {}, last = {};
  assessments.forEach((a, i) => {
    const m = marks[`${a.id}:${studentId}`];
    const lv = m?.level;
    if (!lv || m.excused || isNoLevel(lv)) return;
    count[lv] = (count[lv] || 0) + 1;
    last[lv] = i;
  });
  let best = null;
  Object.keys(count).forEach((lv) => {
    if (!best || count[lv] > count[best] || (count[lv] === count[best] && last[lv] > last[best])) best = lv;
  });
  return best;
}

// When a child has no real level this term but was marked NYA or IE, the term shows that.
function termNoLevelFor(studentId, assessments, marks) {
  const got = assessments.map((a) => marks[`${a.id}:${studentId}`]).filter((m) => m && !m.excused).map((m) => m.level).filter(Boolean);
  if (!got.length || got.some((l) => !isNoLevel(l))) return null;
  return got.includes("nya") ? "nya" : "ie";
}

function listOf(v) {
  return Array.isArray(v) ? v : [];
}

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function LetterChip({ letter }) {
  if (!letter) return <span style={{ color: COLORS.muted }}>—</span>;
  const tone = LETTER_TONES[letter.charAt(0)] || LETTER_TONES.F;
  return (
    <span style={{ ...pill(tone), minWidth: 34, textAlign: "center", padding: "3px 8px", fontSize: 13, fontWeight: 700 }}>
      {letter}
    </span>
  );
}

// Grade 3–7 weighting. Homework and participation are their own categories,
// whatever "counts as" says. If a category has no marks yet, the others share its weight.
//   Summative 60 · formative 30 · homework 5 · participation 5, every term (Myri, 10 Dec 2026).
//   While a class has no participation grades, its 5% goes back to summative (65 · 30 · 5,
//   as before), so grades already entered do not move until participation is added.
const PARTICIPATION_FROM_TERM = 1;
const weightsFor = (term) => (Number(term) >= PARTICIPATION_FROM_TERM
  ? { s: 60, f: 30, h: 5, p: 5 }
  : { s: 65, f: 30, h: 5, p: 0 });
const categoryOf = (a) => (a.assess_type === "homework" ? "h" : a.assess_type === "participation" ? "p" : a.kind === "formative" ? "f" : "s");
// Types a teacher can pick for a given term (Participation starts in Term 2).
const typesFor = (term) => TYPES.filter((t) => t.id !== "participation" || Number(term) >= PARTICIPATION_FROM_TERM);

// Works out formative %, summative %, homework %, participation % and the term grade for one student.
// term decides the weighting; if not given, it is read from the assessments.
function termFor(studentId, assessments, marks, forTerm) {
  const WEIGHTS = weightsFor(forTerm ?? assessments.find((a) => a.term != null)?.term ?? 1);
  const pts = { s: 0, f: 0, h: 0, p: 0 }, max = { s: 0, f: 0, h: 0, p: 0 };
  assessments.forEach((a) => {
    const m = marks[`${a.id}:${studentId}`];
    if (!m || m.points == null || m.excused) return;
    const c = categoryOf(a);
    pts[c] += Number(m.points); max[c] += Number(a.max_points);
  });
  const pct = (c) => (max[c] > 0 ? (100 * pts[c]) / max[c] : null);
  const f = pct("f"), s = pct("s"), h = pct("h"), p = pct("p");
  if (p == null && WEIGHTS.p) { WEIGHTS.s += WEIGHTS.p; WEIGHTS.p = 0; }
  let sum = 0, w = 0;
  [["s", s], ["f", f], ["h", h], ["p", p]].forEach(([c, v]) => { if (v != null && WEIGHTS[c]) { sum += WEIGHTS[c] * v; w += WEIGHTS[c]; } });
  const term = w ? Math.round(sum / w) : null;
  const r = (v) => (v == null ? null : Math.round(v));
  return { f: r(f), s: r(s), h: r(h), p: r(p), term, letter: letterFor(term) };
}

// The staff "Assessment" tab: gradebook, early-years levels, ATL · SEL · Life
// skills, and the older one-student-at-a-time notes (with Standards and Rubrics).
export default function SchoolGradebook({ profile, data, persist }) {
  const role = profile?.role;
  const isAdmin = role === "admin";
  const assigned = listOf(profile?.grades_assigned);
  const assistantOf = listOf(profile?.assistant_grades);

  // A teacher can also be given single children from another class (4 Dec 2026).
  const extra = useExtraChildren(profile);
  const ownEdit = isAdmin ? ALL_GRADES : role === "teacher" ? assigned.filter((g) => !assistantOf.includes(g)) : [];
  const editGrades = Array.from(new Set([...ownEdit, ...(isAdmin ? [] : extra.grades)]));
  const viewGrades = isAdmin || role === "viewer"
    ? ALL_GRADES
    : Array.from(new Set([...editGrades, ...assistantOf, ...(role === "learning_assistant" ? assigned : [])]));

  const myUpper = UPPER.filter((g) => viewGrades.includes(g));
  const myEY = EY_GRADES.filter((g) => viewGrades.includes(g));
  const myEarly = EARLY.filter((g) => viewGrades.includes(g) && !EY_GRADES.includes(g));
  const myAll = ALL_GRADES.filter((g) => viewGrades.includes(g));
  const hasNotes = !!data && !!persist;
  // Specialist teachers (music, PE, swimming, art) see only their own subject
  // (profiles.subjects, set by the office; 3 Nov 2026). No ATL/SEL, notes or full report cards.
  const onlySubjects = !isAdmin && Array.isArray(profile?.subjects) && profile.subjects.length > 0 ? profile.subjects : null;

  // Youngest classes first.
  // Specialists (1 Dec 2026, Myri): no assessments this year. They observe the
  // children and give one result per child per term for the report card.
  // 1 Dec 2026 (Myri): levels only, nothing to write, one page for every class.
  const mySpecialGrades = [...myEY, ...myEarly, ...myUpper];
  const sections = onlySubjects ? [
    mySpecialGrades.length > 0 && { id: "specialterm", label: "Report card levels" }
  ].filter(Boolean) : [
    myEY.length > 0 && { id: "ey", label: "Early years · Pre-N–KG" },
    myEarly.length > 0 && { id: "early", label: "Levels · Grade 1–2" },
    myUpper.length > 0 && { id: "academic", label: "Gradebook · Grade 3–7" },
    isAdmin && { id: "adminspecial", label: "Specialist subjects" },
    myAll.length > 0 && { id: "standards", label: "Standards" },
    myAll.length > 0 && { id: "skills", label: "ATL · SEL · Life skills" },
    myAll.length > 0 && { id: "reports", label: "Report cards" },
    hasNotes && { id: "notes", label: "Student notes" }
  ].filter(Boolean);
  const [section, setSection] = useState(sections[0]?.id || "skills");

  return (
    <ExtraChildrenContext.Provider value={{ extra, own: ownEdit }}>
    <div style={{ padding: "16px 16px 90px", color: COLORS.ink }}>
      <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginBottom: 14 }}>
        {sections.map((s) => (
          <button key={s.id} onClick={() => setSection(s.id)} style={section === s.id ? chipOn : chip}>{s.label}</button>
        ))}
      </div>

      {myAll.length === 0 && section !== "notes" && (
        <div style={card}>No class is assigned to your account yet. Please ask the school office to add your grades.</div>
      )}
      {!onlySubjects && section === "ey" && myEY.length > 0 && (
        <EarlyYearsAssessment grades={myEY} editGrades={editGrades} profile={profile} data={data} persist={persist} SubjectComments={SubjectComments} />
      )}
      {!onlySubjects && section === "reports" && myAll.length > 0 && <TermReportsStaff profile={profile} data={data} />}
      {section === "academic" && myUpper.length > 0 && <ClassGradebook key="academic" grades={myUpper} editGrades={editGrades} early={false} onlySubjects={onlySubjects} plans={data?.plans} />}
      {section === "early" && myEarly.length > 0 && <ClassGradebook key="early" grades={myEarly} editGrades={editGrades} early onlySubjects={onlySubjects} plans={data?.plans} />}
      {section === "specialterm" && onlySubjects && mySpecialGrades.length > 0 && (
        <SpecialistTermResults grades={mySpecialGrades} editGrades={editGrades} subjects={onlySubjects} />
      )}
      {section === "adminspecial" && isAdmin && (
        <SpecialistTermResults grades={mySpecialGrades} editGrades={editGrades} subjects={ADMIN_SPECIALS} overview />
      )}
      {section === "eyspecial" && onlySubjects && myEY.length > 0 && <EYSpecialistComments grades={myEY} editGrades={editGrades} subjects={onlySubjects} />}
      {!onlySubjects && section === "standards" && myAll.length > 0 && <TermStandardsSection grades={myAll} editGrades={editGrades} />}
      {!onlySubjects && section === "skills" && myAll.length > 0 && <SkillsGradebook grades={myAll} editGrades={editGrades} />}
      {!onlySubjects && section === "notes" && hasNotes && (
        <div style={{ margin: "0 -16px" }}>
          <AssessmentTab data={data} persist={persist} profile={profile} />
        </div>
      )}
    </div>
    </ExtraChildrenContext.Provider>
  );
}

// Specialists in Pre-N, PreK and KG write one report-card comment per child for their subject.
function EYSpecialistComments({ grades, editGrades, subjects }) {
  const [grade, setGrade] = useState(grades[0]);
  const [term, setTerm] = useState(1);
  const list = eyEnrichment(grade).filter((e) => subjects.includes(e.subject));
  const [subject, setSubject] = useState(list[0]?.subject || null);
  useEffect(() => {
    const l = eyEnrichment(grade).filter((e) => subjects.includes(e.subject));
    if (!l.some((e) => e.subject === subject)) setSubject(l[0]?.subject || null);
  }, [grade]);
  return (
    <div style={card}>
      <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginBottom: 10 }}>
        {grades.map((g) => <button key={g} onClick={() => setGrade(g)} style={grade === g ? chipOn : chip}>{g}</button>)}
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
        {[1, 2, 3].map((t) => <button key={t} onClick={() => setTerm(t)} style={term === t ? chipOn : chip}>Term {t}</button>)}
        {list.length > 1 && list.map((e) => <button key={e.id} onClick={() => setSubject(e.subject)} style={subject === e.subject ? chipOn : chip}>{e.en}</button>)}
      </div>
      {subject ? (
        <>
          <p style={{ margin: "0 0 10px", fontSize: 13, color: COLORS.muted }}>
            {list.find((e) => e.subject === subject)?.en} · one comment per child for this term. It appears on the report card.
          </p>
          <SubjectComments key={`${grade}:${subject}:${term}`} grade={grade} subject={subject} term={term} canEdit={editGrades.includes(grade)} />
        </>
      ) : <p style={{ margin: 0, color: COLORS.muted }}>Your subject is not part of this class's report card.</p>}
    </div>
  );
}

const EY_SCALE = [
  { id: "beginning", short: "B", label: "Beginning", tone: TONES.warn },
  { id: "growing", short: "G", label: "Growing", tone: TONES.info },
  { id: "secure", short: "S", label: "Secure", tone: TONES.ok }
];

// Specialists, all grades: one observed level per child for the term, plus an
// optional short comment. Saved in gb_subject_comments (term_level); the report
// card uses it directly. Nothing to set up, no assessments (1 Dec 2026).
function SpecialistTermResults({ grades, editGrades, subjects, overview = false, compact = false, startTerm = 1 }) {
  const [grade, setGrade] = useState(grades[0]);
  const [subject, setSubject] = useState(subjects[0]);
  const [term, setTerm] = useState(startTerm);
  const [students, setStudents] = useState([]);
  const [rows, setRows] = useState({});
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const canEdit = editGrades.includes(grade);
  // Admin overview: how many children have a level in each class, for this subject and term.
  const [progress, setProgress] = useState({});

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true); setError(""); setMsg(""); setDrafts({});
      const st = await supabase.from("students").select("id, full_name").is("withdrawn_on", null).eq("grade", grade).order("full_name");
      if (st.error) { if (alive) { setError(st.error.message); setLoading(false); } return; }
      const ids = (st.data || []).map((x) => x.id);
      const map = {};
      if (ids.length) {
        const cm = await supabase.from("gb_subject_comments").select("student_id, comment, term_status, term_level, strand_levels")
          .in("student_id", ids).eq("subject", subject).eq("term", term).eq("school_year", SCHOOL_YEAR);
        if (cm.error) { if (alive) { setError(cm.error.message); setLoading(false); } return; }
        (cm.data || []).forEach((r) => { map[r.student_id] = r; });
      }
      if (alive) { setStudents(st.data || []); setRows(map); setLoading(false); }
    })();
    return () => { alive = false; };
  }, [grade, subject, term]);

  useEffect(() => {
    if (!overview) return;
    let alive = true;
    (async () => {
      const st = await supabase.from("students").select("id, grade").is("withdrawn_on", null).in("grade", grades);
      if (st.error) return;
      const cm = await supabase.from("gb_subject_comments").select("student_id, term_level, term_status")
        .eq("subject", subject).eq("term", term).eq("school_year", SCHOOL_YEAR);
      if (cm.error) return;
      const doneIds = new Set((cm.data || []).filter((r) => r.term_level || r.term_status).map((r) => r.student_id));
      const p = {};
      (st.data || []).forEach((x) => {
        p[x.grade] = p[x.grade] || { done: 0, total: 0 };
        p[x.grade].total += 1;
        if (doneIds.has(x.id)) p[x.grade].done += 1;
      });
      if (alive) setProgress(p);
    })();
    return () => { alive = false; };
  }, [overview, subject, term, rows]);

  async function save(studentId, patch) {
    const { error: err } = await supabase.from("gb_subject_comments").upsert(
      { student_id: studentId, school_year: SCHOOL_YEAR, term, subject, ...patch },
      { onConflict: "student_id,school_year,term,subject" }
    );
    if (err) { setMsg(`Not saved: ${err.message}`); return false; }
    setRows((m) => ({ ...m, [studentId]: { ...(m[studentId] || {}), ...patch } }));
    setMsg("");
    return true;
  }

  // Picking a level clears NYA/IE, and the other way round. Tapping the chosen level again clears it.
  // With two strands, each strand gets its level; the overall level follows from both.
  const pick = (studentId, id, strandId = null) => {
    const r = rows[studentId] || {};
    if (id === "nya" || id === "ie") return save(studentId, r.term_status === id ? { term_status: null } : { term_status: id, term_level: null, strand_levels: null });
    if (strandId && strands) {
      const cur = { ...(r.strand_levels || {}) };
      if (cur[strandId] === id) delete cur[strandId]; else cur[strandId] = id;
      return save(studentId, { strand_levels: cur, term_level: overallFromStrands(scale.map((l) => l.id), cur), term_status: null });
    }
    return save(studentId, r.term_level === id ? { term_level: null, strand_levels: null } : { term_level: id, term_status: null, strand_levels: null });
  };

  const saveComment = async (studentId) => {
    if (!(studentId in drafts)) return;
    const text = drafts[studentId].trim();
    if (text !== (rows[studentId]?.comment || "")) await save(studentId, { comment: text || null });
    setDrafts((d) => { const n = { ...d }; delete n[studentId]; return n; });
  };

  // Specialist subjects use Emerging / Developing / Meeting / Exceeding in every
  // class, Pre-N to Grade 7 (Myri, 4 Dec 2026; was Beginning / Growing / Secure for Pre-N–KG).
  const eyScale = false;
  const scale = LEVELS;
  const strands = strandsFor(subject);
  const done = students.filter((s) => rows[s.id]?.term_level || rows[s.id]?.term_status).length;

  return (
    <div style={card}>
      {!compact && <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginBottom: 10 }}>
        {grades.filter((g) => !overview || !Object.keys(progress).length || progress[g]).map((g) => (
          <button key={g} onClick={() => setGrade(g)} style={grade === g ? chipOn : chip}>
            {g}{overview && progress[g] ? ` · ${progress[g].done}/${progress[g].total}` : ""}
          </button>
        ))}
      </div>}
      {overview && (
        <p style={{ margin: "0 0 10px", fontSize: 13, color: COLORS.muted }}>
          All specialist subjects, every class. The numbers show how many children already have a level. You can add or change any level here.
        </p>
      )}
      {!compact && <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        {[1, 2, 3].map((t) => <button key={t} onClick={() => setTerm(t)} style={term === t ? chipOn : chip}>Term {t}</button>)}
        {subjects.length > 1 && subjects.map((sj) => <button key={sj} onClick={() => setSubject(sj)} style={subject === sj ? chipOn : chip}>{sj}</button>)}
      </div>}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, flexWrap: "wrap", marginBottom: 4 }}>
        <p style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{grade} · {subject} · Term {term}</p>
        {!loading && !error && <span style={{ fontSize: 13, color: done === students.length && students.length ? COLORS.ok : COLORS.muted }}>{done} of {students.length} done</span>}
      </div>
      <p style={{ margin: "0 0 12px", fontSize: 13, color: COLORS.muted }}>
        {strands
          ? `Tap one level for each of the two strands (${strands.map((x) => x.en).join(" · ")}), from what you have observed this term. Nothing to write. It saves straight away and goes on the report card.`
          : "Tap one overall level for each child, from what you have observed this term. No quizzes or tests, nothing to write. It saves straight away and goes on the report card."}
        {" "}{eyScale ? "B = Beginning · G = Growing · S = Secure." : "E = Emerging · D = Developing · M = Meeting · Ex = Exceeding."}
        {" "}NYA = joined too recently · IE = missed too much this term.
      </p>
      {msg && <p style={{ margin: "0 0 10px", fontSize: 13, color: COLORS.bad }}>{msg}</p>}
      {loading ? <p style={{ margin: 0, fontSize: 14, color: COLORS.muted }}>Loading…</p>
        : error ? <p style={{ margin: 0, fontSize: 14, color: COLORS.bad }}>Could not load: {error}</p>
        : students.length === 0 ? <p style={{ margin: 0, fontSize: 14, color: COLORS.muted }}>No students in {grade}.</p>
        : students.map((s) => {
          const r = rows[s.id] || {};
          const status = r.term_status || null;
          const btn = (l, on, onClick) => (
            <button key={l.id} type="button" title={l.label} disabled={!canEdit} onClick={onClick}
              style={{ minWidth: 40, minHeight: 36, padding: "4px 8px", borderRadius: 8, fontFamily: "inherit", fontSize: 13, fontWeight: 700,
                cursor: canEdit ? "pointer" : "default",
                border: `1.5px solid ${on ? l.tone.fg : COLORS.line}`,
                background: on ? l.tone.bg : "#fff", color: on ? l.tone.fg : COLORS.muted }}>
              {l.short}
            </button>
          );
          if (!strands) {
            const chosen = status || r.term_level || null;
            return (
              <div key={s.id} style={{ borderTop: `1px solid ${COLORS.line}`, padding: "10px 0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{s.full_name}</span>
                  <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {[...scale, ...NO_LEVELS].map((l) => btn(l, chosen === l.id, () => pick(s.id, l.id)))}
                  </span>
                </div>
              </div>
            );
          }
          const sl = r.strand_levels || {};
          const complete = status || strands.every((x) => sl[x.id]);
          return (
            <div key={s.id} style={{ borderTop: `1px solid ${COLORS.line}`, padding: "10px 0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>{s.full_name}{complete && <span style={{ color: COLORS.ok, fontWeight: 600, fontSize: 12 }}> · done</span>}</span>
                <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {NO_LEVELS.map((l) => btn(l, status === l.id, () => pick(s.id, l.id)))}
                </span>
              </div>
              {!status && strands.map((x) => (
                <div key={x.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "4px 0 4px 10px" }}>
                  <span style={{ fontSize: 13, color: COLORS.text2 }}>{x.en}</span>
                  <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {scale.map((l) => btn(l, sl[x.id] === l.id, () => pick(s.id, l.id, x.id)))}
                  </span>
                </div>
              ))}
            </div>
          );
        })}
    </div>
  );
}

function ClassGradebook({ grades, editGrades, early: earlySection, onlySubjects = null, plans = [] }) {
  const [grade, setGrade] = useState(grades[0]);
  const [subject, setSubject] = useState(onlySubjects ? onlySubjects[0] : SUBJECTS[0]);
  const [term, setTerm] = useState(1);

  // "early" below means: graded with levels (Pre-N to Grade 2, and specials in every grade).
  const isSpecial = SPECIALS.includes(subject);
  const early = earlySection || isSpecial;
  const appreciationOnly = earlySection && isSpecial && COMMENT_GRADES.includes(grade);
  // "marks" (the grid) or "comments" (one report-card line per child).
  const [view, setView] = useState("marks");
  const commentMode = appreciationOnly || view === "comments";

  const [counts, setCounts] = useState({});
  const [usedSubjects, setUsedSubjects] = useState([]);
  const [students, setStudents] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [marks, setMarks] = useState({});
  const [termStatus, setTermStatus] = useState({}); // student id -> "nya" | "ie"
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  const blankForm = () => ({ title: "", assess_type: "quiz", kind: "formative", grading: early ? "level" : "marks", max_points: "", assessed_on: todayISO(), shared: false, rubricUnit: "" });
  const [marking, setMarking] = useState(null); // { a, s }: grading one student with a rubric
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(blankForm());
  const [saving, setSaving] = useState(false);
  const [canShare, setCanShare] = useState(true);
  const [justAdded, setJustAdded] = useState(null);

  const canEdit = editGrades.includes(grade);
  // Standards this assessment checks (ELA, Math, French; 1 Dec 2026).
  const stdPick = useAssessmentStandards({ grade, subject, term, assessmentId: editingId, open: formOpen && !onlySubjects });

  // Student counts for the class buttons.
  useEffect(() => {
    supabase.from("students").select("grade").is("withdrawn_on", null).in("grade", grades).then(({ data }) => {
      const c = {};
      (data || []).forEach((s) => { c[s.grade] = (c[s.grade] || 0) + 1; });
      setCounts(c);
    });
  }, [grades.join("|")]);

  // Subjects already used in this grade (so nothing is ever hidden).
  useEffect(() => {
    supabase.from("gb_assessments").select("subject").eq("grade", grade).eq("school_year", SCHOOL_YEAR).then(({ data }) => {
      setUsedSubjects(Array.from(new Set((data || []).map((r) => r.subject))));
    });
  }, [grade]);

  async function load() {
    setLoading(true);
    setError("");
    const st = await supabase.from("students").select("id, full_name, grade").is("withdrawn_on", null).eq("grade", grade).order("full_name");
    if (st.error) { setError(st.error.message); setLoading(false); return; }
    const pickAssessments = (cols) => supabase
      .from("gb_assessments")
      .select(cols)
      .eq("grade", grade).eq("subject", subject).eq("term", term).eq("school_year", SCHOOL_YEAR)
      .order("assessed_on", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: true });
    let as = await pickAssessments("id, title, kind, max_points, assessed_on, created_at, assess_type, grading, shared_with_families, rubric");
    const sharingReady = !(as.error && /shared_with_families/.test(as.error.message));
    if (!sharingReady) as = await pickAssessments("id, title, kind, max_points, assessed_on, created_at, assess_type, grading");
    setCanShare(sharingReady);
    if (as.error) {
      setError(/assess_type|grading/.test(as.error.message)
        ? "The gradebook update hasn't been switched on yet. Please ask the office to run the latest gradebook script."
        : as.error.message);
      setLoading(false);
      return;
    }
    let m = {};
    const ids = (as.data || []).map((a) => a.id);
    if (ids.length) {
      const mk = await supabase.from("gb_marks").select("assessment_id, student_id, points, excused, letter, level, note, rubric_levels").in("assessment_id", ids);
      if (mk.error) { setError(mk.error.message); setLoading(false); return; }
      (mk.data || []).forEach((r) => { m[`${r.assessment_id}:${r.student_id}`] = r; });
    }
    const ts = {};
    const sids = (st.data || []).map((x) => x.id);
    if (sids.length) {
      const sc = await supabase.from("gb_subject_comments").select("student_id, term_status")
        .in("student_id", sids).eq("subject", subject).eq("term", term).eq("school_year", SCHOOL_YEAR).not("term_status", "is", null);
      if (!sc.error) (sc.data || []).forEach((x) => { ts[x.student_id] = x.term_status; });
    }
    setTermStatus(ts);
    setStudents(st.data || []);
    setAssessments(as.data || []);
    setMarks(m);
    setDrafts({});
    setLoading(false);
  }

  useEffect(() => { load(); setStatus(""); setFormOpen(false); setJustAdded(null); }, [grade, subject, term]);

  useEffect(() => {
    if (!justAdded || loading) return;
    const box = document.querySelector(`[data-gb-col="${justAdded}"]`);
    if (box) { box.scrollIntoView({ block: "nearest", inline: "center" }); box.focus(); }
  }, [justAdded, loading]);

  const subjectList = useMemo(
    () => (onlySubjects || [...SUBJECTS, ...usedSubjects.filter((s) => !SUBJECTS.includes(s))]),
    [usedSubjects, onlySubjects]
  );

  const results = useMemo(() => {
    const r = {};
    students.forEach((s) => {
      r[s.id] = early ? { level: termLevelFor(s.id, assessments, marks) || termNoLevelFor(s.id, assessments, marks) } : termFor(s.id, assessments, marks, term);
    });
    return r;
  }, [students, assessments, marks, early, term]);

  // Summary numbers
  const withTerm = students.filter((s) => results[s.id]?.term != null);
  const classAvg = withTerm.length ? Math.round(withTerm.reduce((n, s) => n + results[s.id].term, 0) / withTerm.length) : null;
  const below70 = withTerm.filter((s) => results[s.id].term < 70).length;
  const W8 = weightsFor(term);
  const hasP = W8.p > 0;
  const nH = assessments.filter((a) => categoryOf(a) === "h").length;
  const nP = assessments.filter((a) => categoryOf(a) === "p").length;
  const nF = assessments.filter((a) => categoryOf(a) === "f").length;
  const nS = assessments.length - nF - nH - nP;
  const nEmerging = early ? students.filter((s) => results[s.id]?.level === "emerging").length : 0;
  const nMeetingUp = early ? students.filter((s) => ["meeting", "exceeding"].includes(results[s.id]?.level)).length : 0;

  // NYA (Not yet assessed) / IE (Insufficient evidence): replaces the term result on the report card.
  async function saveTermStatus(studentId, value) {
    const v = value || null;
    const { error: err } = await supabase.from("gb_subject_comments").upsert(
      { student_id: studentId, school_year: SCHOOL_YEAR, term, subject, term_status: v },
      { onConflict: "student_id,school_year,term,subject" }
    );
    if (err) { setStatus(`Not saved: ${err.message}`); return; }
    setTermStatus((m) => { const n = { ...m }; if (v) n[studentId] = v; else delete n[studentId]; return n; });
  }

  function termCell(s, result) {
    const st = termStatus[s.id];
    return (
      <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "flex-start", gap: 4 }}>
        {st ? (
          <span title={st === "nya" ? "Not yet assessed" : "Insufficient evidence"} style={{ ...pill(TONES.neutral || TONES.info), fontSize: 13, fontWeight: 700, padding: "3px 8px" }}>{st === "nya" ? "NYA" : "IE"}</span>
        ) : result}
        {canEdit && (
          <select aria-label={`${s.full_name} term result`} value={st || ""} onChange={(e) => saveTermStatus(s.id, e.target.value)}
            style={{ ...input, width: "auto", padding: "2px 6px", fontSize: 12 }}>
            <option value="">From the {early ? "levels" : "marks"}</option>
            <option value="nya">NYA – Not yet assessed</option>
            <option value="ie">IE – Insufficient evidence</option>
          </select>
        )}
      </span>
    );
  }

  function dropDraft(key) {
    setDrafts((d) => { const n = { ...d }; delete n[key]; return n; });
  }

  // Marks typed into a box (saved when the teacher leaves the box).
  async function saveMark(a, studentId) {
    const key = `${a.id}:${studentId}`;
    if (!(key in drafts)) return;
    const raw = String(drafts[key]).trim().replace(",", ".");
    const before = marks[key]?.points ?? null;
    let points = null;
    if (raw !== "") {
      points = Number(raw);
      if (Number.isNaN(points) || points < 0 || points > Number(a.max_points)) {
        setStatus(`Marks for "${a.title}" must be between 0 and ${Number(a.max_points)}.`);
        dropDraft(key);
        return;
      }
    }
    if (points === (before == null ? null : Number(before))) { dropDraft(key); return; }
    const { error: err } = await supabase
      .from("gb_marks")
      .upsert({ assessment_id: a.id, student_id: studentId, points, excused: false }, { onConflict: "assessment_id,student_id" });
    if (err) { setStatus(`Not saved: ${err.message}`); return; }
    setMarks((m) => ({ ...m, [key]: { ...(m[key] || {}), assessment_id: a.id, student_id: studentId, points, excused: false } }));
    dropDraft(key);
    setStatus("");
  }

  // A letter or a level picked from a list (saved straight away).
  async function savePick(a, studentId, value) {
    const key = `${a.id}:${studentId}`;
    const field = a.grading === "letter" ? "letter" : "level";
    const v = value || null;
    const row = { assessment_id: a.id, student_id: studentId, excused: false, [field]: v };
    const { error: err } = await supabase.from("gb_marks").upsert(row, { onConflict: "assessment_id,student_id" });
    if (err) { setStatus(`Not saved: ${err.message}`); return; }
    const points = field === "letter" && v ? LETTER_POINTS[v] : null;
    setMarks((m) => ({ ...m, [key]: { ...(m[key] || {}), ...row, points } }));
    setStatus("");
  }

  // A short comment for one child on one assessment (families see it once the assessment is shared).
  async function editNote(a, s) {
    const key = `${a.id}:${s.id}`;
    const before = marks[key]?.note || "";
    const next = window.prompt(`Comment for ${s.full_name} on "${a.title}" (families see it when the assessment is shared):`, before);
    if (next === null) return;
    const note = next.trim() || null;
    if ((note || "") === before) return;
    const { error: err } = await supabase.from("gb_marks")
      .upsert({ assessment_id: a.id, student_id: s.id, note }, { onConflict: "assessment_id,student_id" });
    if (err) { setStatus(`Comment not saved: ${err.message}`); return; }
    setMarks((m) => ({ ...m, [key]: { excused: false, ...(m[key] || {}), assessment_id: a.id, student_id: s.id, note } }));
    setStatus("");
  }

  // Drop a grade for one student (10 Dec 2026, Myri): the grade is kept but no longer
  // counts in the term grade or on the report card. Families see "Excused". Undo restores it.
  async function toggleDrop(a, s) {
    const key = `${a.id}:${s.id}`;
    const dropped = !!marks[key]?.excused;
    if (!dropped && !window.confirm(`Drop ${s.full_name}'s grade for "${a.title}"?\n\nIt will not count in the term grade or on the report card. You can undo this at any time.`)) return;
    const { error: err } = await supabase.from("gb_marks")
      .upsert({ assessment_id: a.id, student_id: s.id, excused: !dropped }, { onConflict: "assessment_id,student_id" });
    if (err) { setStatus(`Not saved: ${err.message}`); return; }
    setMarks((m) => ({ ...m, [key]: { ...(m[key] || {}), assessment_id: a.id, student_id: s.id, excused: !dropped } }));
    dropDraft(key);
    setStatus("");
  }

  const hasMarks = (id) => Object.values(marks).some((m) => m.assessment_id === id && (m.points != null || m.letter || m.level));

  function openNew() {
    setEditingId(null);
    setForm(blankForm());
    setFormOpen(true);
    setStatus("");
  }

  function openEdit(a) {
    if (!canEdit) return;
    setEditingId(a.id);
    setForm({
      title: a.title,
      assess_type: a.assess_type || "",
      kind: a.kind,
      grading: a.grading || (early ? "level" : "marks"),
      max_points: a.grading === "marks" || !a.grading ? String(Number(a.max_points)) : "",
      assessed_on: a.assessed_on || "",
      shared: !!a.shared_with_families,
      rubricUnit: a.rubric ? (a.rubric.unitId || "current") : ""
    });
    setFormOpen(true);
    setStatus("");
  }

  function pickType(id) {
    const t = TYPES.find((x) => x.id === id);
    setForm((f) => ({ ...f, assess_type: id, kind: early ? "formative" : t.kind }));
  }

  async function saveAssessment() {
    const title = form.title.trim();
    if (!title) { setStatus("Give the assessment a name."); return; }
    if (!form.assess_type) { setStatus("Choose the type of assessment."); return; }
    let max = 100;
    const rubricChoice = rubricOptions.find((u) => u.id === form.rubricUnit);
    const keepRubric = form.rubricUnit === "current" && editing?.rubric;
    const rubric = keepRubric ? editing.rubric : rubricChoice
      ? { unitId: rubricChoice.id, unitTitle: (rubricChoice.title || "").trim(), levels: rubricChoice.rubric.levels, rows: rubricChoice.rubric.rows }
      : null;
    const grading = rubric && !early ? "marks" : form.grading;
    if (grading === "marks" && !rubric) {
      max = Number(String(form.max_points).replace(",", "."));
      if (!(max > 0)) { setStatus("Enter the total marks (for example 20)."); return; }
      if (editingId) {
        const highest = Object.values(marks).filter((m) => m.assessment_id === editingId && m.points != null).reduce((n, m) => Math.max(n, Number(m.points)), 0);
        if (max < highest) { setStatus(`Some marks are already higher than ${max}. Change those first.`); return; }
      }
    }
    setSaving(true);
    const row = {
      title,
      assess_type: form.assess_type,
      kind: early ? "formative" : form.kind,
      grading,
      max_points: max,
      assessed_on: form.assessed_on || null,
      rubric,
      ...(canShare ? { shared_with_families: !!form.shared } : {})
    };
    const { data: savedRow, error: err } = editingId
      ? await supabase.from("gb_assessments").update(row).eq("id", editingId).select("id").maybeSingle()
      : await supabase.from("gb_assessments").insert({ ...row, grade, subject, term, school_year: SCHOOL_YEAR }).select("id").single();
    if (!err && savedRow?.id && stdPick.options.length) {
      const stdErr = await stdPick.save(savedRow.id);
      if (stdErr) { setSaving(false); setStatus(`Saved, but the standards were not: ${stdErr.message}`); load(); return; }
    }
    setSaving(false);
    if (err) { setStatus(`Not saved: ${err.message}`); return; }
    setFormOpen(false);
    if (!usedSubjects.includes(subject)) setUsedSubjects((u) => [...u, subject]);
    if (!editingId && savedRow?.id) setJustAdded(savedRow.id);
    load();
  }

  async function deleteAssessment() {
    const a = assessments.find((x) => x.id === editingId);
    if (!a) return;
    // 10 Dec 2026: a teacher deleted a whole assessment while trying to drop one grade.
    const n = Object.values(marks).filter((m) => m.assessment_id === a.id && (m.points != null || m.letter || m.level)).length;
    const typed = window.prompt(
      `WARNING: this deletes "${a.title}" for the WHOLE CLASS` + (n ? ` and removes the grades of all ${n} student${n === 1 ? "" : "s"}` : "") + `. It cannot be undone.\n\n` +
      `To remove ONE student's grade only, press Cancel and use the crossed circle next to that student's box (Drop).\n\n` +
      `To delete the whole assessment, type DELETE below:`
    );
    if (typed === null) return;
    if (typed.trim().toUpperCase() !== "DELETE") { setStatus("Not deleted. To delete the whole assessment, type DELETE."); return; }
    const { error: err } = await supabase.from("gb_assessments").delete().eq("id", a.id);
    if (err) { setStatus(`Not deleted: ${err.message}`); return; }
    setFormOpen(false);
    load();
  }

  // What a cell shows as text (for viewers and the download).
  function cellText(a, studentId) {
    const m = marks[`${a.id}:${studentId}`];
    if (!m) return "";
    if (m.excused) return "Dropped";
    if (a.grading === "letter") return m.letter || "";
    if (a.grading === "level") return levelOf(m.level)?.label || "";
    return m.points == null ? "" : String(Number(m.points));
  }

  function columnSub(a) {
    const parts = [];
    if (a.assess_type) parts.push(typeLabel(a.assess_type));
    if (!early) parts.push(a.kind === "summative" ? "Summative" : "Formative");
    if (a.assessed_on) parts.push(shortDate(a.assessed_on));
    if (!early) parts.push(a.grading === "letter" ? "Letter" : `/${Number(a.max_points)}`);
    return parts.join(" · ");
  }

  function downloadCsv() {
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = ["Student", ...assessments.map((a) => `${a.title} (${columnSub(a)})`),
      ...(early ? ["Term level"] : ["Summative %", "Formative %", "Homework %", ...(hasP ? ["Participation %"] : []), "Term %", "Letter"])];
    const lines = [head.map(q).join(",")];
    students.forEach((s) => {
      const r = results[s.id];
      lines.push([
        s.full_name,
        ...assessments.map((a) => cellText(a, s.id)),
        ...(early ? [levelOf(r.level)?.label || ""] : [r.s ?? "", r.f ?? "", r.h ?? "", ...(hasP ? [r.p ?? ""] : []), r.term ?? "", r.letter ?? ""])
      ].map(q).join(","));
    });
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Gradebook ${grade} ${subject} Term ${term}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const th = { padding: "10px 8px", fontSize: 12, fontWeight: 600, color: COLORS.text2, textAlign: "center", background: "#F7EEEF", borderBottom: `1px solid ${COLORS.line}`, whiteSpace: "nowrap" };
  const td = { padding: "6px 8px", fontSize: 14, textAlign: "center", borderBottom: "1px solid #F1E4E6", whiteSpace: "nowrap" };
  const nameCell = { ...td, textAlign: "left", fontWeight: 600, position: "sticky", left: 0, background: "#fff", zIndex: 1, minWidth: 150 };
  const pickStyle = { ...input, width: 74, minHeight: 36, padding: "6px 4px", textAlign: "center" };
  const levelPickStyle = { ...input, width: 150, minHeight: 36, padding: "6px 8px", textAlign: "left" };
  const editing = editingId ? assessments.find((x) => x.id === editingId) : null;
  // Unit rubrics for this grade (made in Curriculum > Unit planner, Stage 2).
  const rubricOptions = (plans || []).filter((p) => p.rubric && Array.isArray(p.rubric.rows) && p.rubric.rows.length && (p.grades || []).includes(grade));
  const rubricLocked = !!editing && Object.values(marks).some((m) => m.assessment_id === editing.id && Array.isArray(m.rubric_levels));

  async function saveRubricMark(a, s, picks) {
    const key = `${a.id}:${s.id}`;
    const { data: row, error: err } = await supabase.from("gb_marks")
      .upsert({ assessment_id: a.id, student_id: s.id, excused: false, rubric_levels: picks }, { onConflict: "assessment_id,student_id" })
      .select("assessment_id, student_id, points, excused, letter, level, note, rubric_levels").maybeSingle();
    if (err) return `Not saved: ${err.message}`;
    setMarks((m) => ({ ...m, [key]: { ...(m[key] || {}), ...(row || { assessment_id: a.id, student_id: s.id, rubric_levels: picks }) } }));
    return null;
  }
  const gradingLocked = !!editing && hasMarks(editing.id);

  function renderCell(a, s) {
    const key = `${a.id}:${s.id}`;
    const m = marks[key];

    if (m?.excused) {
      const was = a.rubric ? rubricResultText(a, m) : a.grading === "level" ? levelOf(m.level)?.short : a.grading === "letter" ? m.letter : m.points == null ? "" : String(Number(m.points));
      return (
        <span data-gb-col={a.id} title="Dropped: not counted in the term grade or on the report card"
          style={{ display: "inline-flex", alignItems: "center", gap: 6, minHeight: 36, padding: "4px 10px", borderRadius: 10, background: "#F1ECEC", color: COLORS.muted, fontSize: 12, fontWeight: 700 }}>
          Dropped{was ? <s style={{ fontWeight: 500 }}>{was}</s> : null}
        </span>
      );
    }

    if (a.rubric) {
      const txt = rubricResultText(a, m);
      if (!canEdit) return txt ? <span style={{ fontWeight: 700 }}>{txt}</span> : <span style={{ color: COLORS.muted }}>—</span>;
      return (
        <button type="button" data-gb-col={a.id} aria-label={`${s.full_name}, ${a.title}: grade with the rubric`} onClick={() => setMarking({ a, s })}
          style={{ ...pickStyle, width: 96, cursor: "pointer", fontWeight: 700, background: txt ? "#F7EEEF" : "#fff", color: txt ? COLORS.brand : COLORS.muted }}>
          {txt || "Rubric"}
        </button>
      );
    }

    if (a.grading === "letter") {
      if (!canEdit) return m?.letter ? <LetterChip letter={m.letter} /> : <span style={{ color: COLORS.muted }}>—</span>;
      return (
        <select data-gb-col={a.id} aria-label={`${s.full_name}, ${a.title}`} value={m?.letter || ""} onChange={(e) => savePick(a, s.id, e.target.value)} style={pickStyle}>
          <option value="">—</option>
          {LETTERS.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
      );
    }

    if (a.grading === "level") {
      if (!canEdit) return <LevelChip level={m?.level} />;
      const lv = levelOf(m?.level);
      return (
        <select
          data-gb-col={a.id}
          aria-label={`${s.full_name}, ${a.title}`}
          value={m?.level || ""}
          onChange={(e) => savePick(a, s.id, e.target.value)}
          style={{ ...levelPickStyle, fontWeight: 700, ...(lv ? { background: lv.tone.bg, color: lv.tone.fg, borderColor: lv.tone.bg } : {}) }}
        >
          <option value="">—</option>
          {LEVELS.concat(NO_LEVELS).map((l) => <option key={l.id} value={l.id}>{l.short} · {l.label}</option>)}
        </select>
      );
    }

    const saved = m?.points;
    const value = key in drafts ? drafts[key] : saved == null ? "" : String(Number(saved));
    if (!canEdit) return <span>{value || "—"}</span>;
    return (
      <input
        data-gb-col={a.id}
        aria-label={`${s.full_name}, ${a.title}`}
        placeholder={`/${Number(a.max_points)}`}
        inputMode="decimal"
        value={value}
        onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value }))}
        onBlur={() => saveMark(a, s.id)}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        style={{ ...input, width: 56, minHeight: 36, padding: "7px 6px", textAlign: "center" }}
      />
    );
  }

  return (
    <>
      {marking && (
        <RubricMarker assessment={marking.a} student={marking.s} mark={marks[`${marking.a.id}:${marking.s.id}`]}
          onSave={(picks) => saveRubricMark(marking.a, marking.s, picks)} onClose={() => setMarking(null)} />
      )}
      <div style={card}>
        <p style={{ margin: "0 0 8px", fontSize: 13, color: COLORS.muted }}>{grades.length > 1 ? "My classes" : "My class"}</p>
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginBottom: 12 }}>
          {grades.map((g) => (
            <button key={g} onClick={() => setGrade(g)} style={grade === g ? chipOn : chip}>
              {g}{counts[g] != null ? ` · ${counts[g]}` : ""}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
          <label style={{ fontSize: 13, color: COLORS.muted, flex: "1 1 200px" }}>
            Subject
            <select value={subject} onChange={(e) => setSubject(e.target.value)} style={{ ...input, marginTop: 5 }}>
              {subjectList.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <div>
            <div style={{ fontSize: 13, color: COLORS.muted, marginBottom: 5 }}>Term</div>
            <div style={{ display: "flex", gap: 6 }}>
              {[1, 2, 3].map((t) => (
                <button key={t} onClick={() => setTerm(t)} style={term === t ? chipOn : chip}>Term {t}</button>
              ))}
            </div>
          </div>
        </div>
        {!appreciationOnly && !isSpecial && (
          <div style={{ display: "flex", gap: 6, marginTop: 12 }}>
            <button onClick={() => setView("marks")} style={view === "marks" ? chipOn : chip}>{early ? "Levels" : "Marks"}</button>
            <button onClick={() => setView("comments")} style={view === "comments" ? chipOn : chip}>Report comments</button>
          </div>
        )}
        {!canEdit && (
          <p style={{ margin: "12px 0 0", fontSize: 13, color: COLORS.warn, background: COLORS.warnBg, borderRadius: 8, padding: "8px 10px" }}>
            You can view this class but not change marks.
          </p>
        )}
      </div>

      {isSpecial ? (
        // Specialist subjects (4 Dec 2026, Myri): one overall level per child, no assessments.
        <SpecialistTermResults key={`${grade}:${subject}:${term}`} grades={[grade]} editGrades={editGrades} subjects={[subject]} compact startTerm={term} />
      ) : commentMode ? (
        <SubjectComments grade={grade} subject={subject} term={term} canEdit={canEdit} oneLine={!appreciationOnly} />
      ) : (<>
      {early ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginBottom: 14 }}>
          <div style={{ ...card, marginBottom: 0 }}>
            <div style={statLabel}>Levels</div>
            <div style={{ ...statValue, fontSize: 14, fontWeight: 600 }}>E Emerging · D Developing · M Meeting · Ex Exceeding</div>
          </div>
          <div style={{ ...card, marginBottom: 0 }}>
            <div style={statLabel}>Meeting or above</div>
            <div style={statValue}>{nMeetingUp} {nMeetingUp === 1 ? "student" : "students"}</div>
          </div>
          <div style={{ ...card, marginBottom: 0 }}>
            <div style={statLabel}>Emerging</div>
            <div style={{ ...statValue, color: nEmerging ? COLORS.bad : COLORS.ink }}>{nEmerging} {nEmerging === 1 ? "student" : "students"}</div>
          </div>
          <div style={{ ...card, marginBottom: 0 }}>
            <div style={statLabel}>Assessments</div>
            <div style={statValue}>{assessments.length}</div>
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginBottom: 14 }}>
          <div style={{ ...card, marginBottom: 0 }}>
            <div style={statLabel}>Weighting</div>
            <div style={{ ...statValue, fontSize: 15 }}>Summative {W8.s}% · Formative {W8.f}% · Homework {W8.h}%{hasP ? ` · Participation ${W8.p}%` : ""}</div>
          </div>
          <div style={{ ...card, marginBottom: 0 }}>
            <div style={statLabel}>Class average</div>
            <div style={statValue}>{classAvg == null ? "—" : `${classAvg}% · ${letterFor(classAvg)}`}</div>
          </div>
          <div style={{ ...card, marginBottom: 0 }}>
            <div style={statLabel}>Below 70%</div>
            <div style={{ ...statValue, color: below70 ? COLORS.bad : COLORS.ink }}>{below70} {below70 === 1 ? "student" : "students"}</div>
          </div>
          <div style={{ ...card, marginBottom: 0 }}>
            <div style={statLabel}>Assessments</div>
            <div style={{ ...statValue, fontSize: 15 }}>{nS} summative · {nF} formative · {nH} homework{hasP ? ` · ${nP} participation` : ""}</div>
          </div>
        </div>
      )}

      {formOpen && canEdit && (
        <div style={card}>
          <p style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 600 }}>{editingId ? "Edit assessment" : "New assessment"}</p>
          <p style={{ margin: 0, fontSize: 13, color: COLORS.muted }}>{grade} · {subject} · Term {term}</p>

          <label style={label}>Name</label>
          <input style={input} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder={early ? "e.g. Letter sounds check" : "e.g. Fractions quiz"} />

          <label style={label}>Type</label>
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
            {typesFor(term).map((t) => (
              <button key={t.id} onClick={() => pickType(t.id)} style={form.assess_type === t.id ? chipOn : chip}>{t.label}</button>
            ))}
          </div>

          {!early && (
            <>
              <label style={label}>Counts as</label>
              {form.assess_type === "homework" || form.assess_type === "participation" ? (
                <p style={{ margin: 0, fontSize: 13, color: COLORS.muted }}>
                  {form.assess_type === "homework" ? `Homework (${W8.h}% of the term grade).` : `Participation (${W8.p}% of the term grade). Tip: grade it out of 4 (1 Rarely · 2 Sometimes · 3 Usually · 4 Consistently) every two or three weeks.`}
                </p>
              ) : (
              <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
                <button onClick={() => setForm({ ...form, kind: "formative" })} style={form.kind === "formative" ? chipOn : chip}>Formative ({W8.f}%)</button>
                <button onClick={() => setForm({ ...form, kind: "summative" })} style={form.kind === "summative" ? chipOn : chip}>Summative ({W8.s}%)</button>
              </div>
              )}

              <label style={label}>How will you grade it?</label>
              <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
                <button disabled={gradingLocked} onClick={() => setForm({ ...form, grading: "marks" })} style={form.grading === "marks" ? chipOn : chip}>Marks (e.g. 14/20)</button>
                <button disabled={gradingLocked} onClick={() => setForm({ ...form, grading: "letter" })} style={form.grading === "letter" ? chipOn : chip}>Letter grade (A+ to F)</button>
              </div>
              {gradingLocked && (
                <p style={{ margin: "6px 0 0", fontSize: 12, color: COLORS.muted }}>Marks are already entered, so this can't change. Make a new assessment instead.</p>
              )}
            </>
          )}

          {(rubricOptions.length > 0 || editing?.rubric) && (
            <>
              <label style={label}>Grade it with a unit rubric (optional)</label>
              <select style={input} value={form.rubricUnit} disabled={rubricLocked}
                onChange={(e) => setForm({ ...form, rubricUnit: e.target.value, ...(e.target.value && !early ? { grading: "marks" } : {}) })}>
                <option value="">No rubric</option>
                {editing?.rubric && <option value="current">{editing.rubric.unitTitle || "Current rubric"} (current)</option>}
                {rubricOptions.filter((u) => u.id !== editing?.rubric?.unitId).map((u) => <option key={u.id} value={u.id}>{(u.title || "").trim()} · {u.rubric.rows.length} criteria</option>)}
              </select>
              <p style={{ margin: "6px 0 0", fontSize: 12, color: COLORS.muted }}>
                {rubricLocked ? "Students are already graded with this rubric, so it can't change."
                  : form.rubricUnit ? (early ? "You'll tap a level for each criterion; the overall level is the middle one." : "You'll tap a level for each criterion; the mark is added up for you.")
                  : "Rubrics come from the unit planner (Curriculum, Stage 2)."}
              </p>
            </>
          )}

          <div style={{ display: "grid", gridTemplateColumns: !early && form.grading === "marks" && !form.rubricUnit ? "repeat(2, minmax(0, 1fr))" : "minmax(0, 1fr)", gap: 10 }}>
            {!early && form.grading === "marks" && !form.rubricUnit && (
              <div>
                <label style={label}>Out of</label>
                <input style={input} inputMode="decimal" value={form.max_points} onChange={(e) => setForm({ ...form, max_points: e.target.value })} placeholder="20" />
              </div>
            )}
            <div>
              <label style={label}>Date</label>
              <input style={input} type="date" value={form.assessed_on} onChange={(e) => setForm({ ...form, assessed_on: e.target.value })} />
            </div>
          </div>

          <StandardsChecklist options={stdPick.options} chosen={stdPick.chosen} setChosen={stdPick.setChosen} />

          {canShare ? (
            <label style={{ display: "flex", gap: 12, alignItems: "flex-start", marginTop: 14, padding: 14, borderRadius: 12, background: COLORS.tint, cursor: "pointer" }}>
              <input type="checkbox" checked={!!form.shared} onChange={(e) => setForm({ ...form, shared: e.target.checked })}
                style={{ width: 22, height: 22, margin: 0, accentColor: COLORS.brand, flex: "0 0 auto" }} />
              <span>
                <span style={{ display: "block", fontWeight: 600, fontSize: 15 }}>Share with families</span>
                <span style={{ display: "block", fontSize: 13, color: COLORS.text2, marginTop: 3, lineHeight: 1.45 }}>
                  Parents see each child's result and your comment. Tick when all marks are checked. You can untick it later.
                </span>
              </span>
            </label>
          ) : (
            <p style={{ margin: "14px 0 0", fontSize: 12, color: COLORS.muted }}>Sharing with families isn't switched on yet. Please ask the office to run the latest gradebook script.</p>
          )}

          {status && <p style={{ margin: "10px 0 0", fontSize: 13, color: COLORS.bad }}>{status}</p>}

          <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
            <button style={primaryBtn} disabled={saving} onClick={saveAssessment}>{saving ? "Saving…" : "Save"}</button>
            <button style={secondaryBtn} onClick={() => { setFormOpen(false); setStatus(""); }}>Cancel</button>
            {editingId && <button style={{ ...dangerBtn, marginLeft: "auto" }} onClick={deleteAssessment}>Delete for the whole class</button>}
          </div>
        </div>
      )}

      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
          <p style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{grade} · {subject} · Term {term}</p>
          <div style={{ display: "flex", gap: 8 }}>
            {canEdit && !formOpen && <button style={primaryBtn} onClick={openNew}>+ New assessment</button>}
          </div>
        </div>

        {status && !formOpen && <p style={{ margin: "0 0 10px", fontSize: 13, color: COLORS.bad }}>{status}</p>}

        {loading ? (
          <p style={{ margin: 0, fontSize: 14, color: COLORS.muted }}>Loading…</p>
        ) : error ? (
          <p style={{ margin: 0, fontSize: 14, color: COLORS.bad }}>Could not load: {error}</p>
        ) : students.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: COLORS.muted }}>No students in {grade}.</p>
        ) : (
          <>
            {assessments.length === 0 && (canEdit ? (
              <div style={{ margin: "0 0 12px", padding: 14, borderRadius: 12, background: COLORS.tint }}>
                <p style={{ margin: "0 0 6px", fontSize: 15, fontWeight: 600 }}>Enter {early ? "levels" : "grades"} right here, next to each student</p>
                <p style={{ margin: "0 0 10px", fontSize: 13, color: COLORS.text2, lineHeight: 1.5 }}>
                  1. Add the assessment (name, type, date{early ? "" : ", marks or letter"}).<br />
                  2. A box appears next to every student's name. Type or pick each {early ? "level" : "grade"}; it saves by itself. Nothing to download or upload.
                </p>
                {!formOpen && <button style={primaryBtn} onClick={openNew}>+ Add the first assessment</button>}
              </div>
            ) : (
              <p style={{ margin: "0 0 10px", fontSize: 14, color: COLORS.muted }}>No assessments yet for this subject and term.</p>
            ))}
            <div style={{ overflowX: "auto", border: `1px solid ${COLORS.line}`, borderRadius: 12 }}>
              <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%" }}>
                <thead>
                  <tr>
                    <th style={{ ...th, textAlign: "left", position: "sticky", left: 0, zIndex: 2 }}>Student</th>
                    {assessments.map((a) => (
                      <th key={a.id} style={th}>
                        {canEdit ? (
                          <button onClick={() => openEdit(a)} title="Edit assessment" style={{ background: "none", border: "none", padding: 0, font: "inherit", fontWeight: 600, color: COLORS.text2, cursor: "pointer", textDecoration: "underline dotted" }}>
                            {a.title}
                          </button>
                        ) : a.title}
                        <div style={{ fontWeight: 500, marginTop: 3, color: !early && a.kind === "summative" ? COLORS.brand : COLORS.info }}>
                          {columnSub(a)}
                        </div>
                        {canShare && (
                          <div style={{ marginTop: 5 }}>
                            <span style={{ ...pill(a.shared_with_families ? TONES.ok : TONES.warn), fontSize: 11, padding: "2px 8px" }}>
                              {a.shared_with_families ? "Shared" : "Not shared yet"}
                            </span>
                          </div>
                        )}
                      </th>
                    ))}
                    {canEdit && (
                      <th style={{ ...th, background: "#fff" }}>
                        <button onClick={openNew} disabled={formOpen} title="Add another assessment"
                          style={{ ...secondaryBtn, minHeight: 34, padding: "5px 10px", fontSize: 12 }}>+ Add</button>
                      </th>
                    )}
                    {early ? (
                      <th style={th}>Term level</th>
                    ) : (
                      <>
                        <th style={th}>Formative</th>
                        <th style={th}>Summative</th>
                        <th style={th}>Homework</th>
                        {hasP && <th style={th}>Participation</th>}
                        <th style={th}>Term</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {students.map((s) => {
                    const r = results[s.id];
                    return (
                      <tr key={s.id}>
                        <td style={nameCell}>{s.full_name}</td>
                        {assessments.map((a) => (
                          <td key={a.id} style={a.id === justAdded ? { ...td, background: COLORS.tint } : td}>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                              {renderCell(a, s)}
                              {canEdit ? (
                                <button onClick={() => editNote(a, s)} aria-label={`Comment for ${s.full_name} on ${a.title}`}
                                  title={marks[`${a.id}:${s.id}`]?.note || "Add a comment"}
                                  style={{ background: "none", border: "none", padding: 6, cursor: "pointer", color: marks[`${a.id}:${s.id}`]?.note ? COLORS.brand : "#C9B5B8", display: "inline-flex" }}>
                                  <NoteIcon filled={!!marks[`${a.id}:${s.id}`]?.note} />
                                </button>
                              ) : null}
                              {canEdit ? (
                                marks[`${a.id}:${s.id}`]?.excused ? (
                                  <button onClick={() => toggleDrop(a, s)} aria-label={`Count ${s.full_name}'s grade for ${a.title} again`} title="Undo: count this grade again"
                                    style={{ background: "none", border: "none", padding: 6, cursor: "pointer", color: COLORS.brand, fontSize: 12, fontWeight: 700, textDecoration: "underline", fontFamily: "inherit" }}>
                                    Undo
                                  </button>
                                ) : (
                                  <button onClick={() => toggleDrop(a, s)} aria-label={`Drop ${s.full_name}'s grade for ${a.title}`} title="Drop this grade (not counted)"
                                    style={{ background: "none", border: "none", padding: 6, cursor: "pointer", color: "#C9B5B8", display: "inline-flex" }}>
                                    <DropIcon />
                                  </button>
                                )
                              ) : marks[`${a.id}:${s.id}`]?.note ? (
                                <span title={marks[`${a.id}:${s.id}`].note} style={{ color: COLORS.brand, display: "inline-flex", padding: 6 }}><NoteIcon filled /></span>
                              ) : null}
                            </span>
                          </td>
                        ))}
                        {canEdit && <td style={{ ...td, background: "#FCFAFA" }} />}
                        {early ? (
                          <td style={td}>{termCell(s, <LevelChip level={r.level} />)}</td>
                        ) : (
                          <>
                            <td style={{ ...td, color: COLORS.muted }}>{r.f == null ? "—" : `${r.f}%`}</td>
                            <td style={{ ...td, color: COLORS.muted }}>{r.s == null ? "—" : `${r.s}%`}</td>
                            <td style={{ ...td, color: COLORS.muted }}>{r.h == null ? "—" : `${r.h}%`}</td>
                            {hasP && <td style={{ ...td, color: COLORS.muted }}>{r.p == null ? "—" : `${r.p}%`}</td>}
                            <td style={td}>
                              {termCell(s, (
                              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                                <strong>{r.term == null ? "" : `${r.term}%`}</strong>
                                <LetterChip letter={r.letter} />
                              </span>
                              ))}
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {assessments.length > 0 && (
              <button onClick={downloadCsv} style={{ background: "none", border: "none", padding: 0, marginTop: 10, color: COLORS.muted, fontSize: 12, textDecoration: "underline", cursor: "pointer", fontFamily: "inherit" }}>
                Optional: save a copy as a spreadsheet
              </button>
            )}
            {early ? (
              <p style={{ margin: "10px 0 0", fontSize: 12, color: COLORS.muted }}>
                Pick a level in each box; it saves straight away. Leave it empty if the child wasn't assessed yet.
                To drop one child's level, press the crossed circle next to the box (Undo brings it back).
                The term level is the level the child got most often this term (a tie goes to the most recent).
              </p>
            ) : (
              <p style={{ margin: "10px 0 0", fontSize: 12, color: COLORS.muted }}>
                Marks save when you leave the box; letters save as soon as you pick one. Leave a box empty if the work was not done yet; it is not counted.
                To drop one student's grade, press the crossed circle next to their box: the grade stays on record but no longer counts (Undo brings it back).
                A letter counts as the middle of its band (A+ 98 · A 95 · A− 91 · B+ 88 · B 85 · B− 81 · C+ 78 · C 75 · C− 71 · D+ 68 · D 65 · D− 61 · F 55).
                Scale: A+ 97–100 · A 93–96 · A− 90–92 · B+ 87–89 · B 83–86 · B− 80–82 · C+ 77–79 · C 73–76 · C− 70–72 · D+ 67–69 · D 63–66 · D− 60–62 · F below 60.
              </p>
            )}
          </>
        )}
      </div>
      </>)}
    </>
  );
}

// ---------- "Suggest a starter draft" (AI) ----------
// Collects one child's results for the term as plain text. No name or ID goes
// to the AI: the child is "STUDENT" and the first name is put back afterwards.
// 10 Dec 2026 (Myri: drafts were too generic and repetitive): the facts now carry
// each assessment's topic, date, result and the teacher's note on it, the standards
// it checked, where the child is strongest and weakest, the trend over the term,
// how the child compares with the class, and (general comment) what the subject
// teachers already wrote about this child.
const bandWords = (pct) => pct == null ? null
  : pct >= 93 ? "excellent, among the very top" : pct >= 85 ? "strong" : pct >= 77 ? "good, with a few gaps"
  : pct >= 70 ? "satisfactory but uneven" : pct >= 60 ? "inconsistent, needs regular support" : "well below expectations, needs close support";

async function commentFacts(studentId, grade, term, subject, firstName) {
  const hide = (t) => (firstName ? String(t || "").split(firstName).join("STUDENT") : String(t || ""));
  let q = supabase.from("gb_assessments").select("id, title, subject, kind, grading, max_points, assess_type, assessed_on, created_at")
    .eq("grade", grade).eq("term", term).eq("school_year", SCHOOL_YEAR);
  if (subject) q = q.eq("subject", subject);
  const as = await q;
  if (as.error) throw as.error;
  const list = (as.data || []).slice().sort((a, b) => String(a.assessed_on || a.created_at).localeCompare(String(b.assessed_on || b.created_at)));
  const ids = list.map((a) => a.id);
  const marks = {}, classMarks = {};
  let stdBy = {};
  if (ids.length) {
    const [mk, sl] = await Promise.all([
      supabase.from("gb_marks").select("assessment_id, student_id, points, letter, level, excused, note").in("assessment_id", ids),
      subject ? supabase.from("gb_assessment_standards").select("assessment_id, gb_standards(code, i_can, description)").in("assessment_id", ids) : Promise.resolve({ data: [] })
    ]);
    if (mk.error) throw mk.error;
    (mk.data || []).forEach((m) => {
      const k = `${m.assessment_id}:${m.student_id}`;
      classMarks[k] = m;
      if (m.student_id === studentId) marks[k] = m;
    });
    (sl.data || []).forEach((r) => {
      const st = r.gb_standards; if (!st) return;
      (stdBy[r.assessment_id] = stdBy[r.assessment_id] || []).push(st.i_can || st.description || st.code);
    });
  }
  const classIds = Array.from(new Set(Object.values(classMarks).map((m) => m.student_id)));
  const pctOf = (a, m) => (!m || m.excused) ? null : m.points != null && Number(a.max_points) > 0 ? Math.round((100 * Number(m.points)) / Number(a.max_points)) : null;

  const lines = [];
  const subjects = Array.from(new Set(list.map((a) => a.subject)));
  subjects.forEach((sub) => {
    const mine = list.filter((a) => a.subject === sub);
    const leveled = EARLY.includes(grade) || SPECIALS.includes(sub) || mine.some((a) => a.grading === "level");
    if (leveled) {
      const overall = levelOf(termLevelFor(studentId, mine, marks))?.label;
      if (!overall && !subject) return;
      lines.push(`${sub}: overall level ${overall || "not assessed yet"}`);
    } else {
      const r = termFor(studentId, mine, marks, term);
      if (r.term == null && !subject) return;
      const others = classIds.filter((id) => id !== studentId).map((id) => termFor(id, mine, classMarks, term).term).filter((v) => v != null);
      const avg = others.length ? Math.round(others.reduce((n, v) => n + v, 0) / others.length) : null;
      const cmp = r.term == null || avg == null ? "" : r.term >= avg + 5 ? "; above most of the class" : r.term <= avg - 5 ? "; below most of the class" : "; close to the class";
      lines.push(`${sub}: term result ${r.term == null ? "not assessed yet" : `${r.term}% (${bandWords(r.term)})${cmp}`}`);
    }
    if (!subject) return;
    // Every assessment, oldest first, with the teacher's note and the standards it checked.
    const scored = [];
    mine.forEach((a) => {
      const m = marks[`${a.id}:${studentId}`];
      if (!m) return;
      if (m.excused) { lines.push(`- ${a.title || "Assessment"}: excused (not counted)`); return; }
      const pct = pctOf(a, m);
      const res = m.level ? levelOf(m.level)?.label : m.letter ? `letter ${m.letter}` : pct != null ? `${pct}%` : null;
      if (!res) return;
      if (pct != null) scored.push({ a, pct });
      const std = (stdBy[a.id] || []).slice(0, 3);
      lines.push(`- ${a.title || "Assessment"} (${[typeLabel(a.assess_type), a.kind === "summative" ? "summative" : null, a.assessed_on ? shortDate(a.assessed_on) : null].filter(Boolean).join(", ")}): ${res}`
        + (std.length ? ` | skills checked: ${std.join("; ")}` : "")
        + (m.note ? ` | teacher's note: ${hide(m.note).slice(0, 200)}` : ""));
    });
    if (scored.length >= 2) {
      const best = scored.reduce((x, y) => (y.pct > x.pct ? y : x));
      const worst = scored.reduce((x, y) => (y.pct < x.pct ? y : x));
      if (best.pct - worst.pct >= 10) lines.push(`Strongest: ${best.a.title} (${best.pct}%). Weakest: ${worst.a.title} (${worst.pct}%).`);
      if (scored.length >= 3) {
        const half = Math.floor(scored.length / 2);
        const avgOf = (xs) => xs.reduce((n, x) => n + x.pct, 0) / xs.length;
        const early = avgOf(scored.slice(0, half)), late = avgOf(scored.slice(-half));
        lines.push(late >= early + 8 ? "Trend: improving over the term." : late <= early - 8 ? "Trend: results dropped later in the term." : "Trend: steady over the term.");
      }
    }
  });
  if (!subject) {
    const [sk, rt, sc] = await Promise.all([
      supabase.from("gb_skills").select("id, area, name_en").eq("active", true).order("sort"),
      supabase.from("gb_skill_ratings").select("skill_id, rating").eq("student_id", studentId).eq("term", term).eq("school_year", SCHOOL_YEAR),
      supabase.from("gb_subject_comments").select("subject, comment").eq("student_id", studentId).eq("term", term).eq("school_year", SCHOOL_YEAR).not("comment", "is", null)
    ]);
    const byId = {};
    (sk.data || []).forEach((k) => { byId[k.id] = k; });
    const rated = (rt.data || []).filter((r) => byId[r.skill_id]);
    if (rated.length) {
      lines.push("Approaches to learning, social-emotional and life skills:");
      rated.forEach((r) => lines.push(`- ${byId[r.skill_id].name_en}: ${RATINGS.find((x) => x.id === r.rating)?.label || r.rating}`));
    }
    const written = (sc.data || []).filter((c) => (c.comment || "").trim());
    if (written.length) {
      lines.push("What the subject teachers wrote about STUDENT this term:");
      written.forEach((c) => lines.push(`- ${c.subject}: ${hide(c.comment).slice(0, 300)}`));
    }
  }
  return lines.join("\n");
}

function SuggestDraft({ kind, grade, term, subject, student, current, onDraft }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go() {
    if (busy) return;
    if ((current || "").trim() && !window.confirm("Your words stay at the start, exactly as you wrote them, and the draft continues from them. Go ahead?")) return;
    setBusy(true); setErr("");
    try {
      const first = (student.full_name || "").trim().split(/\s+/)[0].replace(/[-,.]+$/, "") || "Your child";
      const facts = await commentFacts(student.id, grade, term, subject, first);
      const notes = (current || "").split(first).join("STUDENT");
      const { data: res, error } = await supabase.functions.invoke("suggest-comment", { body: { kind, grade, term, subject, facts, current: notes, continueFrom: true } });
      if (error || res?.error || !res?.draft) throw new Error(res?.error || error?.message || "No draft came back.");
      onDraft(res.draft.replace(/STUDENT/g, first));
    } catch (e) {
      setErr("Couldn't make a draft. " + (e?.message || ""));
    }
    setBusy(false);
  }
  return (
    <div style={{ marginTop: 4 }}>
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={go} disabled={busy}
        style={{ background: "none", border: "none", padding: 0, color: COLORS.brand, fontSize: 13, cursor: busy ? "default" : "pointer", fontFamily: "inherit" }}>
        {busy ? "Writing a draft…" : "Suggest a starter draft"}
      </button>
      {err && <span style={{ marginLeft: 8, fontSize: 12, color: COLORS.bad }}>{err}</span>}
    </div>
  );
}

// Pre-N, PreK and Kindergarten specials: one written appreciation per child,
// per subject and term (no levels).
function SubjectComments({ grade, subject, term, canEdit, oneLine = false }) {
  const scope = useScopeStudents();
  const [saving, setSaving] = useState({});
  const [students, setStudents] = useState([]);
  const [comments, setComments] = useState({});
  const [statuses, setStatuses] = useState({});
  const [drafts, setDrafts] = useState({});
  const [aiDrafts, setAiDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true); setError(""); setStatus(""); setDrafts({}); setAiDrafts({});
      const st = await supabase.from("students").select("id, full_name").is("withdrawn_on", null).eq("grade", grade).order("full_name");
      if (st.error) { if (alive) { setError(st.error.message); setLoading(false); } return; }
      st.data = scope(st.data || [], grade);
      const ids = (st.data || []).map((x) => x.id);
      let c = {}, stt = {};
      if (ids.length) {
        const cm = await supabase.from("gb_subject_comments").select("student_id, comment, term_status")
          .in("student_id", ids).eq("subject", subject).eq("term", term).eq("school_year", SCHOOL_YEAR);
        if (cm.error) {
          if (alive) {
            setError(/gb_subject_comments/.test(cm.error.message)
              ? "Appreciations aren't switched on yet. Please ask the office to run the latest gradebook script."
              : cm.error.message);
            setLoading(false);
          }
          return;
        }
        (cm.data || []).forEach((r) => { c[r.student_id] = r.comment || ""; if (r.term_status) stt[r.student_id] = r.term_status; });
      }
      if (alive) { setStudents(st.data || []); setComments(c); setStatuses(stt); setLoading(false); }
    })();
    return () => { alive = false; };
  }, [grade, subject, term]);

  // keepTyping: an automatic save while the box is still in use (the text stays as typed).
  async function save(studentId, keepTyping = false) {
    if (!(studentId in drafts)) return;
    const text = drafts[studentId].trim();
    if (text === (comments[studentId] || "")) {
      if (!keepTyping) setDrafts((d) => { const n = { ...d }; delete n[studentId]; return n; });
      return;
    }
    setSaving((m) => ({ ...m, [studentId]: "saving" }));
    const { error: err } = await supabase.from("gb_subject_comments").upsert(
      { student_id: studentId, school_year: SCHOOL_YEAR, term, subject, comment: text || null },
      { onConflict: "student_id,school_year,term,subject" }
    );
    if (err) { setStatus(`Not saved: ${err.message}`); setSaving((m) => ({ ...m, [studentId]: "error" })); return; }
    setComments((c) => ({ ...c, [studentId]: text }));
    if (!keepTyping) setDrafts((d) => { const n = { ...d }; delete n[studentId]; return n; });
    setSaving((m) => ({ ...m, [studentId]: "saved" }));
    setStatus("");
  }
  useAutosaveMap(canEdit ? drafts : {}, save);

  // NYA / IE: shown on the report card instead of the grade or level.
  async function saveStatus(studentId, value) {
    const v = value || null;
    const { error: err } = await supabase.from("gb_subject_comments").upsert(
      { student_id: studentId, school_year: SCHOOL_YEAR, term, subject, term_status: v },
      { onConflict: "student_id,school_year,term,subject" }
    );
    if (err) { setStatus(`Not saved: ${err.message}`); return; }
    setStatuses((m) => { const n = { ...m }; if (v) n[studentId] = v; else delete n[studentId]; return n; });
    setStatus("");
  }

  const done = students.filter((s) => (comments[s.id] || "").trim()).length;

  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
        <p style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{grade} · {subject} · Term {term} · {oneLine ? "Report comment" : "Appreciation"}</p>
        {!loading && !error && <span style={{ fontSize: 13, color: COLORS.muted }}>{done} of {students.length} written</span>}
      </div>
      <p style={{ margin: "0 0 12px", fontSize: 13, color: COLORS.muted }}>
        {oneLine
          ? "One sentence per child for the report card: what they do well in this subject, or what comes next. It saves by itself as you type. For a child who joined too recently, choose NYA (Not yet assessed); for one who missed too much this term, choose IE (Insufficient evidence). The report card then shows NYA or IE instead of a grade."
          : "2–3 sentences per child: what they enjoy, a skill they have shown, and one thing to work on next. It saves by itself as you type."}
      </p>
      {status && <p style={{ margin: "0 0 10px", fontSize: 13, color: COLORS.bad }}>{status}</p>}
      {loading ? (
        <p style={{ margin: 0, fontSize: 14, color: COLORS.muted }}>Loading…</p>
      ) : error ? (
        <p style={{ margin: 0, fontSize: 14, color: COLORS.bad }}>Could not load: {error}</p>
      ) : students.length === 0 ? (
        <p style={{ margin: 0, fontSize: 14, color: COLORS.muted }}>No students in {grade}.</p>
      ) : (
        students.map((s) => {
          const value = s.id in drafts ? drafts[s.id] : comments[s.id] || "";
          return (
            <div key={s.id} style={{ borderTop: `1px solid ${COLORS.line}`, padding: "10px 0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
                <label style={{ fontSize: 14, fontWeight: 600 }} htmlFor={`cm-${s.id}`}>{s.full_name}</label>
                {oneLine && (canEdit ? (
                  <select aria-label={`${s.full_name} report result`} value={statuses[s.id] || ""} onChange={(e) => saveStatus(s.id, e.target.value)}
                    style={{ ...input, width: "auto", padding: "4px 8px", fontSize: 13 }}>
                    <option value="">Report result: from the marks</option>
                    <option value="nya">NYA – Not yet assessed</option>
                    <option value="ie">IE – Insufficient evidence</option>
                  </select>
                ) : statuses[s.id] ? (
                  <span style={{ fontSize: 13, color: COLORS.muted }}>{statuses[s.id] === "nya" ? "NYA – Not yet assessed" : "IE – Insufficient evidence"}</span>
                ) : null)}
              </div>
              {canEdit ? (
                <textarea
                  id={`cm-${s.id}`}
                  rows={oneLine ? 2 : 3}
                  value={value}
                  onChange={(e) => setDrafts((d) => ({ ...d, [s.id]: e.target.value }))}
                  onBlur={() => save(s.id)}
                  placeholder={oneLine ? "e.g. Explains her reasoning clearly in multi-step problems." : "e.g. Ama loves singing and now keeps the beat with the class. Next, she will work on singing in a small group."}
                  style={{ ...input, resize: "vertical", lineHeight: 1.5 }}
                />
              ) : null}
              {canEdit && <SaveState state={saving[s.id]} />}
              {canEdit && (
                <>
                  {aiDrafts[s.id] && s.id in drafts && <p style={{ margin: "4px 0 0", fontSize: 12, color: COLORS.warn }}>Starter draft: read it, change what you need, it saves by itself as you type.</p>}
                  <SuggestDraft kind={oneLine ? "line" : "appreciation"} grade={grade} term={term} subject={subject} student={s} current={value}
                    onDraft={(text) => { setDrafts((d) => ({ ...d, [s.id]: text })); setAiDrafts((a) => ({ ...a, [s.id]: true })); }} />
                </>
              )}
              {canEdit ? null : (
                <p style={{ margin: 0, fontSize: 14, color: value ? COLORS.ink : COLORS.muted }}>{value || "Not written yet."}</p>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

// ATL · SEL · Life skills: each child rated Rarely / Sometimes / Usually /
// Consistently on every skill, per term, plus one general comment per term.
const RATINGS = [
  { id: "rarely", short: "R", label: "Rarely", tone: TONES.bad },
  { id: "sometimes", short: "S", label: "Sometimes", tone: TONES.warn },
  { id: "usually", short: "U", label: "Usually", tone: TONES.ok },
  { id: "consistently", short: "C", label: "Consistently", tone: TONES.info }
];
const AREAS = [
  { id: "atl", label: "ATL" },
  { id: "sel", label: "SEL" },
  { id: "life", label: "Life skills" },
  { id: "comment", label: "General comment" }
];

function SkillsGradebook({ grades, editGrades }) {
  const scope = useScopeStudents();
  const [saving, setSaving] = useState({});
  const [grade, setGrade] = useState(grades[0]);
  const [term, setTerm] = useState(1);
  const [area, setArea] = useState("atl");
  const [skills, setSkills] = useState([]);
  const [students, setStudents] = useState([]);
  const [ratings, setRatings] = useState({});
  const [notes, setNotes] = useState({});
  const [drafts, setDrafts] = useState({});
  const [aiDrafts, setAiDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const canEdit = editGrades.includes(grade);

  useEffect(() => {
    supabase.from("gb_skills").select("id, area, name_en, sort").eq("active", true).order("sort")
      .then(({ data, error: err }) => { if (err) setError(err.message); else setSkills(data || []); });
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true); setError(""); setStatus(""); setDrafts({}); setAiDrafts({});
      const st = await supabase.from("students").select("id, full_name").is("withdrawn_on", null).eq("grade", grade).order("full_name");
      if (st.error) { if (alive) { setError(st.error.message); setLoading(false); } return; }
      st.data = scope(st.data || [], grade);
      const ids = (st.data || []).map((x) => x.id);
      const r = {}, n = {};
      if (ids.length) {
        const [rt, nt] = await Promise.all([
          supabase.from("gb_skill_ratings").select("student_id, skill_id, rating").in("student_id", ids).eq("term", term).eq("school_year", SCHOOL_YEAR),
          supabase.from("gb_term_notes").select("student_id, note").in("student_id", ids).eq("term", term).eq("school_year", SCHOOL_YEAR)
        ]);
        const err = rt.error || nt.error;
        if (err) { if (alive) { setError(err.message); setLoading(false); } return; }
        (rt.data || []).forEach((x) => { r[`${x.student_id}:${x.skill_id}`] = x.rating; });
        (nt.data || []).forEach((x) => { n[x.student_id] = x.note || ""; });
      }
      if (alive) { setStudents(st.data || []); setRatings(r); setNotes(n); setLoading(false); }
    })();
    return () => { alive = false; };
  }, [grade, term]);

  const areaSkills = skills.filter((k) => k.area === area);

  async function saveRating(studentId, skillId, value) {
    const key = `${studentId}:${skillId}`;
    const { error: err } = value
      ? await supabase.from("gb_skill_ratings").upsert(
          { student_id: studentId, skill_id: skillId, school_year: SCHOOL_YEAR, term, rating: value },
          { onConflict: "student_id,skill_id,school_year,term" })
      : await supabase.from("gb_skill_ratings").delete()
          .eq("student_id", studentId).eq("skill_id", skillId).eq("school_year", SCHOOL_YEAR).eq("term", term);
    if (err) { setStatus(`Not saved: ${err.message}`); return; }
    setRatings((r) => { const n = { ...r }; if (value) n[key] = value; else delete n[key]; return n; });
    setStatus("");
  }

  async function saveNote(studentId, keepTyping = false) {
    if (!(studentId in drafts)) return;
    const text = drafts[studentId].trim();
    if (text === (notes[studentId] || "")) {
      if (!keepTyping) setDrafts((d) => { const n = { ...d }; delete n[studentId]; return n; });
      return;
    }
    setSaving((m) => ({ ...m, [studentId]: "saving" }));
    const { error: err } = await supabase.from("gb_term_notes").upsert(
      { student_id: studentId, school_year: SCHOOL_YEAR, term, note: text || null },
      { onConflict: "student_id,school_year,term" });
    if (err) { setStatus(`Not saved: ${err.message}`); setSaving((m) => ({ ...m, [studentId]: "error" })); return; }
    setNotes((c) => ({ ...c, [studentId]: text }));
    if (!keepTyping) setDrafts((d) => { const n = { ...d }; delete n[studentId]; return n; });
    setSaving((m) => ({ ...m, [studentId]: "saved" }));
    setStatus("");
  }
  useAutosaveMap(canEdit ? drafts : {}, saveNote);

  const totalCells = students.length * areaSkills.length;
  const doneCells = students.reduce((n, s) => n + areaSkills.filter((k) => ratings[`${s.id}:${k.id}`]).length, 0);
  const doneNotes = students.filter((s) => (notes[s.id] || "").trim()).length;
  const areaLabel = AREAS.find((a) => a.id === area)?.label;

  const th = { padding: "10px 8px", fontSize: 12, fontWeight: 600, color: COLORS.text2, textAlign: "center", background: "#F7EEEF", borderBottom: `1px solid ${COLORS.line}` };
  const td = { padding: "6px 8px", fontSize: 14, textAlign: "center", borderBottom: "1px solid #F1E4E6", whiteSpace: "nowrap" };
  const nameCell = { ...td, textAlign: "left", fontWeight: 600, position: "sticky", left: 0, background: "#fff", zIndex: 1, minWidth: 150 };

  return (
    <>
      <div style={card}>
        <p style={{ margin: "0 0 8px", fontSize: 13, color: COLORS.muted }}>{grades.length > 1 ? "My classes" : "My class"}</p>
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginBottom: 12 }}>
          {grades.map((g) => <button key={g} onClick={() => setGrade(g)} style={grade === g ? chipOn : chip}>{g}</button>)}
        </div>
        <div style={{ fontSize: 13, color: COLORS.muted, marginBottom: 5 }}>Term</div>
        <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
          {[1, 2, 3].map((t) => <button key={t} onClick={() => setTerm(t)} style={term === t ? chipOn : chip}>Term {t}</button>)}
        </div>
        <div style={{ fontSize: 13, color: COLORS.muted, marginBottom: 5 }}>Area</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {AREAS.map((a) => <button key={a.id} onClick={() => setArea(a.id)} style={area === a.id ? chipOn : chip}>{a.label}</button>)}
        </div>
        {!canEdit && (
          <p style={{ margin: "12px 0 0", fontSize: 13, color: COLORS.warn, background: COLORS.warnBg, borderRadius: 8, padding: "8px 10px" }}>
            You can view this class but not change ratings.
          </p>
        )}
      </div>

      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
          <p style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{grade} · {areaLabel} · Term {term}</p>
          {!loading && !error && (
            <span style={{ fontSize: 13, color: COLORS.muted }}>
              {area === "comment" ? `${doneNotes} of ${students.length} written` : `${doneCells} of ${totalCells} rated`}
            </span>
          )}
        </div>
        {status && <p style={{ margin: "0 0 10px", fontSize: 13, color: COLORS.bad }}>{status}</p>}

        {loading ? (
          <p style={{ margin: 0, fontSize: 14, color: COLORS.muted }}>Loading…</p>
        ) : error ? (
          <p style={{ margin: 0, fontSize: 14, color: COLORS.bad }}>Could not load: {error}</p>
        ) : students.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: COLORS.muted }}>No students in {grade}.</p>
        ) : area === "comment" ? (
          <>
            <p style={{ margin: "0 0 12px", fontSize: 13, color: COLORS.muted }}>
              The general comment for the report card: how the child is doing overall this term and one next step. It saves by itself as you type.
            </p>
            {students.map((s) => {
              const value = s.id in drafts ? drafts[s.id] : notes[s.id] || "";
              return (
                <div key={s.id} style={{ borderTop: `1px solid ${COLORS.line}`, padding: "10px 0" }}>
                  <label style={{ display: "block", fontSize: 14, fontWeight: 600, marginBottom: 6 }} htmlFor={`tn-${s.id}`}>{s.full_name}</label>
                  {canEdit ? (
                    <textarea
                      id={`tn-${s.id}`}
                      rows={3}
                      value={value}
                      onChange={(e) => setDrafts((d) => ({ ...d, [s.id]: e.target.value }))}
                      onBlur={() => saveNote(s.id)}
                      style={{ ...input, resize: "vertical", lineHeight: 1.5 }}
                    />
                  ) : null}
                  {canEdit && <SaveState state={saving[s.id]} />}
                  {canEdit && (
                    <>
                      {aiDrafts[s.id] && s.id in drafts && <p style={{ margin: "4px 0 0", fontSize: 12, color: COLORS.warn }}>Starter draft: read it, change what you need, it saves by itself as you type.</p>}
                      <SuggestDraft kind="general" grade={grade} term={term} subject={null} student={s} current={value}
                        onDraft={(text) => { setDrafts((d) => ({ ...d, [s.id]: text })); setAiDrafts((a) => ({ ...a, [s.id]: true })); }} />
                    </>
                  )}
                  {canEdit ? null : (
                    <p style={{ margin: 0, fontSize: 14, color: value ? COLORS.ink : COLORS.muted }}>{value || "Not written yet."}</p>
                  )}
                </div>
              );
            })}
          </>
        ) : (
          <>
            <div style={{ overflowX: "auto", border: `1px solid ${COLORS.line}`, borderRadius: 12 }}>
              <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%" }}>
                <thead>
                  <tr>
                    <th style={{ ...th, textAlign: "left", position: "sticky", left: 0, zIndex: 2 }}>Student</th>
                    {areaSkills.map((k) => <th key={k.id} style={th}>{k.name_en}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {students.map((s) => (
                    <tr key={s.id}>
                      <td style={nameCell}>{s.full_name}</td>
                      {areaSkills.map((k) => {
                        const v = ratings[`${s.id}:${k.id}`];
                        const r = RATINGS.find((x) => x.id === v);
                        if (!canEdit) {
                          return (
                            <td key={k.id} style={td}>
                              {r ? <span title={r.label} style={{ ...pill(r.tone), minWidth: 26, textAlign: "center", padding: "3px 8px", fontSize: 13, fontWeight: 700 }}>{r.short}</span>
                                 : <span style={{ color: COLORS.muted }}>—</span>}
                            </td>
                          );
                        }
                        return (
                          <td key={k.id} style={td}>
                            <select
                              aria-label={`${s.full_name}, ${k.name_en}`}
                              value={v || ""}
                              onChange={(e) => saveRating(s.id, k.id, e.target.value)}
                              style={{ ...input, width: 74, minHeight: 36, padding: "6px 4px", textAlign: "center", fontWeight: 700,
                                ...(r ? { background: r.tone.bg, color: r.tone.fg, borderColor: r.tone.bg } : {}) }}
                            >
                              <option value="">—</option>
                              {RATINGS.map((x) => <option key={x.id} value={x.id}>{x.short} · {x.label}</option>)}
                            </select>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p style={{ margin: "10px 0 0", fontSize: 12, color: COLORS.muted }}>
              R Rarely · S Sometimes · U Usually · C Consistently. Saves as soon as you pick.
            </p>
          </>
        )}
      </div>
    </>
  );
}

// Shared with the term report cards (TermReports.jsx).
// Report cards tile for specialist teachers (Myri, 3 Dec 2026): straight to their levels page.
export function SpecialistReportLevels({ profile }) {
  const subjects = Array.isArray(profile?.subjects) ? profile.subjects : [];
  const assigned = listOf(profile?.grades_assigned);
  const grades = [...EY_GRADES, ...EARLY.filter((g) => !EY_GRADES.includes(g)), ...UPPER].filter((g, i, a) => assigned.includes(g) && a.indexOf(g) === i);
  if (!subjects.length) return null;
  return (
    <div style={{ padding: "16px 16px 90px", color: COLORS.ink }}>
      <h2 style={{ margin: "0 0 4px", fontSize: 18, fontWeight: 600 }}>Report card levels</h2>
      <p style={{ margin: "0 0 12px", fontSize: 13, color: COLORS.muted }}>Choose the class and the term, then tap the levels. Ms Myriam puts them on the report cards.</p>
      {grades.length === 0
        ? <div style={card}>No class is assigned to your account yet. Please ask the school office to add your grades.</div>
        : <SpecialistTermResults grades={grades} editGrades={profile?.role === "teacher" ? grades : []} subjects={subjects} />}
    </div>
  );
}

export { SCHOOL_YEAR, EARLY, SUBJECTS, SPECIALS, COMMENT_GRADES, STRANDS, termFor, termLevelFor, termNoLevelFor };

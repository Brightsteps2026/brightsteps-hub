import { useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import { COLORS, FONT, TONES, card as cardToken, chip, chipOn, primaryBtn, ghostBtn, input, pill } from "./ui/tokens";

// Term standards (1 Dec 2026). Staff screen, English only.
// The power standards the teachers chose for each term (ELA, Math, French in two
// tracks), loaded from the Term 1 review spreadsheet into gb_standards.
//   term       the term the standard is taught and assessed in
//   confirmed  the teacher has said Keep (or moved it to the next term)
// Teachers tick the standards each Gradebook assessment checks (gb_assessment_standards);
// progress per student comes from the gb_standard_progress view.

const SCHOOL_YEAR = "2026-2027";
export const STANDARD_SUBJECTS = ["English Language Arts", "Math", "French", "Unit of Inquiry"];
const SHORT = { "English Language Arts": "ELA", Math: "Math", French: "French", "Unit of Inquiry": "Unit of Inquiry" };
const TRACKS = [
  { id: "learner", label: "Learning French", hint: "ACTFL levels" },
  { id: "francophone", label: "French speakers", hint: "French national programme" }
];
const EARLY = ["Pre-N", "PreK", "Kindergarten", "Grade 1", "Grade 2"];
const LEVEL = {
  emerging: { label: "E", tone: TONES.bad },
  developing: { label: "D", tone: TONES.warn },
  meeting: { label: "M", tone: TONES.ok },
  exceeding: { label: "Ex", tone: TONES.info }
};
const card = { ...cardToken, marginBottom: 14 };
const small = { fontSize: 13, color: COLORS.muted };

function pctTone(p) {
  if (p == null) return TONES.neutral;
  if (p >= 80) return TONES.ok;
  if (p >= 60) return TONES.warn;
  return TONES.bad;
}

// ---------------------------------------------------------------------------
// The "Standards" view of the Curriculum tab (moved from Assessment, 15 Dec 2026)
// ---------------------------------------------------------------------------
export function TermStandardsSection({ grades, editGrades }) {
  const [grade, setGrade] = useState(grades[0]);
  const [subject, setSubject] = useState("English Language Arts");
  const [track, setTrack] = useState("learner");
  const [term, setTerm] = useState(1);
  const [rows, setRows] = useState([]);
  const [links, setLinks] = useState([]); // { standard_id, assessment_id, title }
  const [progress, setProgress] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);
  const [editing, setEditing] = useState(null); // { id, i_can, teacher_note }
  const [showMoved, setShowMoved] = useState(false);
  const [view, setView] = useState("list"); // list | progress
  const canEdit = editGrades.includes(grade);

  async function load() {
    setLoading(true); setError("");
    const [st, as, stu] = await Promise.all([
      supabase.from("gb_standards").select("*").eq("grade", grade).eq("subject", subject).order("sort").order("code"),
      supabase.from("gb_assessments").select("id, title, term, assessed_on").eq("grade", grade).eq("subject", subject).eq("school_year", SCHOOL_YEAR),
      supabase.from("students").select("id, full_name").is("withdrawn_on", null).eq("grade", grade).order("full_name")
    ]);
    if (st.error || as.error || stu.error) { setError((st.error || as.error || stu.error).message); setLoading(false); return; }
    const ids = (st.data || []).map((s) => s.id);
    const aIds = (as.data || []).map((a) => a.id);
    const [ln, pr] = await Promise.all([
      aIds.length && ids.length ? supabase.from("gb_assessment_standards").select("standard_id, assessment_id").in("assessment_id", aIds) : { data: [] },
      ids.length ? supabase.from("gb_standard_progress").select("*").in("standard_id", ids) : { data: [] }
    ]);
    const byId = Object.fromEntries((as.data || []).map((a) => [a.id, a]));
    setRows(st.data || []);
    setLinks((ln.data || []).map((l) => ({ ...l, title: byId[l.assessment_id]?.title, term: byId[l.assessment_id]?.term })));
    setProgress(pr.data || []);
    setStudents(stu.data || []);
    setLoading(false);
  }
  useEffect(() => { load(); setEditing(null); }, [grade, subject]); // eslint-disable-line react-hooks/exhaustive-deps

  const forTrack = rows.filter((r) => subject !== "French" || r.track === track);
  const inTerm = forTrack.filter((r) => (r.term || 1) === term);
  const kept = inTerm.filter((r) => r.confirmed);
  const toConfirm = inTerm.filter((r) => !r.confirmed);
  const movedOut = forTrack.filter((r) => (r.term || 1) > term);
  const linksOf = (id) => links.filter((l) => l.standard_id === id && l.term === term);
  const progressMap = useMemo(() => Object.fromEntries(progress.map((p) => [`${p.standard_id}:${p.student_id}`, p])), [progress]);

  async function update(r, patch) {
    setBusy(r.id); setError("");
    const { error: e } = await supabase.from("gb_standards").update(patch).eq("id", r.id);
    setBusy(null);
    if (e) { setError(`Not saved: ${e.message}`); return false; }
    setRows((list) => list.map((x) => (x.id === r.id ? { ...x, ...patch } : x)));
    return true;
  }

  const keep = (r) => update(r, { term, confirmed: true });
  const moveNext = (r) => update(r, { term: Math.min(3, term + 1), confirmed: true, teacher_note: r.teacher_note || `Moved from Term ${term}` });
  const bringBack = (r) => update(r, { term, confirmed: true });

  const saveEdit = async () => {
    const r = rows.find((x) => x.id === editing.id);
    const ok = await update(r, { i_can: editing.i_can.trim() || r.i_can, teacher_note: editing.teacher_note.trim() || null });
    if (ok) setEditing(null);
  };

  const early = EARLY.includes(grade);

  // Called as a plain function (not <StandardRow/>) so typing in Edit keeps focus.
  function standardRow(r, moved = false) {
    const used = linksOf(r.id);
    const isEditing = editing?.id === r.id;
    return (
      <div key={r.id} style={{ borderTop: `1px solid ${COLORS.line}`, padding: "12px 0", opacity: moved ? 0.75 : 1 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 260px", minWidth: 0 }}>
            <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 4 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: COLORS.brand, letterSpacing: ".02em" }}>{r.code}</span>
              {r.strand && <span style={{ fontSize: 12, color: COLORS.muted }}>· {r.strand}</span>}
              {r.target_level && <span style={{ ...pill("neutral"), fontSize: 11, padding: "2px 7px" }}>{r.target_level}</span>}
            </div>
            {isEditing ? (
              <input value={editing.i_can} onChange={(e) => setEditing({ ...editing, i_can: e.target.value })} style={{ ...input, fontWeight: 600 }} aria-label="I can statement" />
            ) : (
              <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.4 }}>{r.i_can || r.description}</div>
            )}
            {r.i_can_fr && <div style={{ fontSize: 14, fontStyle: "italic", color: COLORS.text2 || COLORS.ink, marginTop: 2 }}>{r.i_can_fr}</div>}
            {r.i_can && <div style={{ ...small, marginTop: 3 }}>{r.description}</div>}
            {isEditing ? (
              <input value={editing.teacher_note} onChange={(e) => setEditing({ ...editing, teacher_note: e.target.value })} placeholder="Note, e.g. linked unit" style={{ ...input, marginTop: 6, fontSize: 13 }} aria-label="Teacher note" />
            ) : r.teacher_note ? (
              <div style={{ fontSize: 13, color: COLORS.ink, marginTop: 4 }}>Note: {r.teacher_note}</div>
            ) : null}
            {!moved && (
              <div style={{ fontSize: 12, marginTop: 6, color: used.length >= 2 ? COLORS.ok : used.length === 1 ? COLORS.warn : COLORS.muted }}>
                {used.length === 0 ? "Not assessed yet this term" : `Assessed ${used.length}× this term: ${used.map((u) => u.title).join(", ")}`}
              </div>
            )}
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
            {moved ? <span style={pill("neutral")}>Term {r.term}</span>
              : r.confirmed ? <span style={pill("ok")}>Kept</span>
              : <span style={pill("warn")}>To confirm</span>}
            {canEdit && !isEditing && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                {moved ? (
                  <button style={{ ...ghostBtn, minHeight: 36, padding: "4px 10px" }} disabled={busy === r.id} onClick={() => bringBack(r)}>Bring back to Term {term}</button>
                ) : (
                  <>
                    {!r.confirmed && <button style={{ ...primaryBtn, minHeight: 36, padding: "4px 12px" }} disabled={busy === r.id} onClick={() => keep(r)}>Keep</button>}
                    {term < 3 && <button style={{ ...ghostBtn, minHeight: 36, padding: "4px 10px" }} disabled={busy === r.id} onClick={() => moveNext(r)}>Move to Term {term + 1}</button>}
                  </>
                )}
                <button style={{ ...ghostBtn, minHeight: 36, padding: "4px 10px" }} onClick={() => setEditing({ id: r.id, i_can: r.i_can || "", teacher_note: r.teacher_note || "" })}>Edit</button>
              </div>
            )}
            {isEditing && (
              <div style={{ display: "flex", gap: 6 }}>
                <button style={{ ...primaryBtn, minHeight: 36, padding: "4px 12px" }} disabled={busy === r.id} onClick={saveEdit}>Save</button>
                <button style={{ ...ghostBtn, minHeight: 36, padding: "4px 10px" }} onClick={() => setEditing(null)}>Cancel</button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const progressStandards = inTerm.filter((r) => links.some((l) => l.standard_id === r.id));

  return (
    <section style={{ color: COLORS.ink }}>
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
          <h2 style={{ fontFamily: "'Fraunces', serif", fontSize: 20, margin: 0 }}>Term standards</h2>
          <span style={small}>The standards each class teaches and assesses this term</span>
        </div>
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", margin: "12px 0 8px" }}>
          {grades.map((g) => <button key={g} onClick={() => setGrade(g)} style={grade === g ? chipOn : chip}>{g}</button>)}
        </div>
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginBottom: 8 }}>
          {STANDARD_SUBJECTS.map((s) => <button key={s} onClick={() => setSubject(s)} style={subject === s ? chipOn : chip}>{SHORT[s]}</button>)}
          <span style={{ width: 8 }} />
          {[1, 2, 3].map((t) => <button key={t} onClick={() => { setTerm(t); setShowMoved(false); }} style={term === t ? chipOn : chip}>Term {t}</button>)}
        </div>
        {subject === "French" && (
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginBottom: 4 }}>
            {TRACKS.map((t) => <button key={t.id} onClick={() => setTrack(t.id)} title={t.hint} style={track === t.id ? chipOn : chip}>{t.label}</button>)}
          </div>
        )}
        {!loading && !error && (
          <p style={{ margin: "10px 0 0", fontSize: 14 }}>
            <strong>{kept.length}</strong> kept · <strong style={{ color: toConfirm.length ? COLORS.warn : COLORS.ink }}>{toConfirm.length}</strong> to confirm
            {term === 1 && subject !== "French" && <span style={small}> · aim for 4 to 6{["Pre-N", "PreK"].includes(grade) ? " (3 to 5 in Pre-N and PreK)" : ""}</span>}
          </p>
        )}
        {canEdit && toConfirm.length > 0 && (
          <p style={{ margin: "6px 0 0", ...small }}>
            Keep a standard only if you teach it and assess it at least twice this term. Anything else: Move to Term {Math.min(3, term + 1)}.
          </p>
        )}
        <div style={{ display: "flex", gap: 7, marginTop: 12 }}>
          <button onClick={() => setView("list")} style={view === "list" ? chipOn : chip}>Standards</button>
          <button onClick={() => setView("progress")} style={view === "progress" ? chipOn : chip}>Student progress</button>
        </div>
      </div>

      {error && <p style={{ ...card, color: COLORS.bad }}>{error}</p>}
      {loading ? <div style={card}><p style={{ margin: 0, ...small }}>Loading…</p></div> : view === "list" ? (
        <div style={card}>
          {inTerm.length === 0 && <p style={{ margin: 0, ...small }}>No {SHORT[subject]} standards for {grade} in Term {term} yet.</p>}
          {[...toConfirm, ...kept].map((r) => standardRow(r))}
          {movedOut.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <button style={{ ...ghostBtn, minHeight: 36 }} onClick={() => setShowMoved(!showMoved)}>
                {showMoved ? "Hide" : "Show"} later terms ({movedOut.length})
              </button>
              {showMoved && movedOut.map((r) => standardRow(r, true))}
            </div>
          )}
        </div>
      ) : (
        <div style={card}>
          {progressStandards.length === 0 ? (
            <p style={{ margin: 0, ...small }}>No {SHORT[subject]} assessment in Term {term} is linked to a standard yet. When you create or edit an assessment in the Gradebook, tick the standards it checks.</p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ borderCollapse: "collapse", fontSize: 13, minWidth: "100%" }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: "left", padding: "6px 8px", position: "sticky", left: 0, background: "#fff" }}>Student</th>
                    {progressStandards.map((s) => <th key={s.id} title={s.i_can || s.description} style={{ padding: "6px 8px", whiteSpace: "nowrap", fontWeight: 600 }}>{s.code}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {students.map((stu) => (
                    <tr key={stu.id} style={{ borderTop: `1px solid ${COLORS.line}` }}>
                      <td style={{ padding: "6px 8px", whiteSpace: "nowrap", position: "sticky", left: 0, background: "#fff" }}>{stu.full_name}</td>
                      {progressStandards.map((s) => {
                        const p = progressMap[`${s.id}:${stu.id}`];
                        if (!p || (p.avg_pct == null && !p.latest_level)) return <td key={s.id} style={{ textAlign: "center", color: COLORS.muted }}>—</td>;
                        const lv = p.latest_level && LEVEL[p.latest_level];
                        const tone = lv ? lv.tone : pctTone(p.avg_pct);
                        const text = lv ? lv.label : `${p.avg_pct}%`;
                        return (
                          <td key={s.id} style={{ textAlign: "center", padding: 4 }}>
                            <span title={`${p.evidence} assessment${p.evidence === 1 ? "" : "s"}`} style={{ ...pill(tone), fontWeight: 700 }}>{text}</span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p style={{ margin: "8px 0 0", fontSize: 12, color: COLORS.muted }}>
                {early ? "Most recent level on the assessments linked to each standard (E / D / M / Ex)." : "Average of the marks on the assessments linked to each standard. Green 80%+, amber 60–79%, red under 60%."}
                {" "}Hover or tap a code to see the standard.
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Inside the Gradebook "New / Edit assessment" form: tick the standards it checks
// ---------------------------------------------------------------------------
export function useAssessmentStandards({ grade, subject, term, assessmentId, open }) {
  const [options, setOptions] = useState([]);
  const [chosen, setChosen] = useState([]);
  const [initial, setInitial] = useState([]);
  useEffect(() => {
    if (!open || !STANDARD_SUBJECTS.includes(subject)) { setOptions([]); setChosen([]); setInitial([]); return; }
    let live = true;
    (async () => {
      const st = await supabase.from("gb_standards").select("id, code, strand, i_can, description, track, term, confirmed")
        .eq("grade", grade).eq("subject", subject).order("sort").order("code");
      const ln = assessmentId ? await supabase.from("gb_assessment_standards").select("standard_id").eq("assessment_id", assessmentId) : { data: [] };
      if (!live) return;
      const linked = (ln.data || []).map((l) => l.standard_id);
      // This term's standards, plus anything already linked.
      setOptions((st.data || []).filter((s) => (s.term || 1) === term || linked.includes(s.id)));
      setChosen(linked); setInitial(linked);
    })();
    return () => { live = false; };
  }, [grade, subject, term, assessmentId, open]);

  const save = async (id) => {
    const add = chosen.filter((x) => !initial.includes(x)).map((standard_id) => ({ assessment_id: id, standard_id }));
    const remove = initial.filter((x) => !chosen.includes(x));
    const a = add.length ? await supabase.from("gb_assessment_standards").insert(add) : { error: null };
    const r = remove.length ? await supabase.from("gb_assessment_standards").delete().eq("assessment_id", id).in("standard_id", remove) : { error: null };
    return a.error || r.error || null;
  };
  return { options, chosen, setChosen, save };
}

export function StandardsChecklist({ options, chosen, setChosen }) {
  if (!options.length) return null;
  const toggle = (id) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const groups = options.some((o) => o.track)
    ? TRACKS.map((t) => ({ label: t.label, items: options.filter((o) => o.track === t.id) })).filter((g) => g.items.length)
    : [{ label: null, items: options }];
  return (
    <div style={{ marginTop: 14 }}>
      <p style={{ margin: "0 0 4px", fontSize: FONT?.sm || 14, fontWeight: 600 }}>Standards this assessment checks</p>
      <p style={{ margin: "0 0 8px", ...small }}>Tick one or more. This builds each student's progress by standard.</p>
      {groups.map((g) => (
        <div key={g.label || "all"} style={{ marginBottom: 6 }}>
          {g.label && <p style={{ margin: "8px 0 4px", fontSize: 12, fontWeight: 700, color: COLORS.muted, textTransform: "uppercase", letterSpacing: ".04em" }}>{g.label}</p>}
          {g.items.map((o) => (
            <label key={o.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "7px 0", borderTop: `1px solid ${COLORS.line}`, cursor: "pointer" }}>
              <input type="checkbox" checked={chosen.includes(o.id)} onChange={() => toggle(o.id)} style={{ width: 20, height: 20, margin: "2px 0 0", accentColor: COLORS.brand, flex: "0 0 auto" }} />
              <span style={{ fontSize: 14, lineHeight: 1.4 }}>
                <strong style={{ color: COLORS.brand, fontSize: 12 }}>{o.code}</strong> {o.i_can || o.description}
                {!o.confirmed && <span style={{ fontSize: 12, color: COLORS.warn }}> · to confirm</span>}
              </span>
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}

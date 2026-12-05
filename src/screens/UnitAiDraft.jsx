import { useState } from "react";
import { supabase } from "../lib/supabaseClient";

// "Draft this stage with AI" panel in the unit planner (Stages 1 to 3).
// The AI only sees the unit (title, grades, what the teacher already wrote,
// other unit titles for the same grades, the standards list). No student data.
// Nothing changes in the unit until the teacher presses Use / Add for a field,
// and nothing is saved until they press Save as usual.

const LABELS = {
  theme: "Theme",
  centralIdea: "Central idea",
  keyConceptList: "Key concepts",
  relatedConcepts: "Related concepts",
  keyVocabulary: "Key vocabulary",
  linesOfInquiry: "Lines of inquiry",
  teacherQuestions: "Teacher questions",
  globalContext: "Global context",
  exploration: "Exploration",
  middleKeyConcept: "Key concept",
  statementOfInquiry: "Statement of inquiry",
  factualQuestions: "Factual questions",
  conceptualQuestions: "Conceptual questions",
  debatableQuestions: "Debatable questions",
  assessmentSummative: "Summative task",
  successCriteria: "Success criteria",
  standardCodes: "Standards addressed",
  atlSkills: "ATL focus",
  selFocus: "SEL focus",
  lifeSkillsFocus: "Life skills focus",
  tuningIn: "Tuning in · provocation",
  findingOut: "Finding out",
  sortingOut: "Sorting out",
  goingFurther: "Going further",
  takingAction: "Taking action",
  assessmentFormative: "Formative checks",
  differentiation: "Differentiation",
  languageSupport: "Language support & French connections",
  resources: "Resources and materials"
};

// Fields that hold one choice: using the suggestion replaces the choice.
const SINGLE = ["theme", "globalContext", "middleKeyConcept"];

const box = { border: "1px solid #D9C7CB", background: "#FBF7F8", borderRadius: 12, padding: 12, marginBottom: 16 };
const card = { background: "#fff", border: "1px solid #E8E4E6", borderRadius: 10, padding: "10px 12px", marginTop: 8 };

const isEmpty = (v) => (Array.isArray(v) ? v.filter((x) => String(x || "").trim()).length === 0 : !String(v || "").trim());

export default function UnitAiDraft({ stage, unit, otherUnits, apply }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(null); // { fieldKey: value }
  const [stdMap, setStdMap] = useState({}); // code -> [ids]
  const [open, setOpen] = useState(false);

  const ready = (unit.title || "").trim() && (unit.grades || []).length > 0;

  const run = async () => {
    setBusy(true); setError(""); setDraft(null);
    try {
      let standards = [];
      if (stage === 1) {
        const { data: lib } = await supabase.from("gb_standards").select("id, code, description, grade").in("grade", unit.grades);
        const map = {};
        (lib || []).forEach((s) => { if (s.code) (map[s.code] = map[s.code] || []).push(s.id); });
        setStdMap(map);
        const seen = new Set();
        standards = (lib || []).filter((s) => s.code && !seen.has(s.code) && seen.add(s.code)).map((s) => ({ code: s.code, description: s.description }));
      }
      const { data: res, error: err } = await supabase.functions.invoke("suggest-comment", {
        body: { kind: "unit", stage, unit, otherUnits, standards, note: note.trim() }
      });
      if (err) throw err;
      if (res?.error) throw new Error(res.error);
      setDraft(res.fields || {});
    } catch (e) {
      setError(String(e?.message || e).includes("Failed to send") ? "No connection. Try again in a moment." : String(e?.message || e));
    }
    setBusy(false);
  };

  const done = (k) => setDraft((d) => { const n = { ...d }; delete n[k]; return Object.keys(n).length ? n : null; });

  // mode: "replace" or "add"
  const use = (k, mode) => {
    const v = draft[k];
    if (k === "standardCodes") {
      const ids = v.flatMap((c) => stdMap[c] || []);
      apply("standardIds", (cur) => [...new Set([...(cur || []), ...ids])]);
    } else if (k === "successCriteria") {
      apply(k, (cur) => {
        const mine = (cur || []).map((x) => x.trim()).filter(Boolean);
        return mode === "replace" ? [...v] : [...mine, ...v.filter((x) => !mine.includes(x))];
      });
    } else if (k === "keyConceptList") {
      apply(k, (cur) => (mode === "replace" ? [...v] : [...new Set([...(cur || []), ...v])].slice(0, 3)));
    } else if (SINGLE.includes(k)) {
      apply(k, () => v);
    } else {
      apply(k, (cur) => (mode === "add" && String(cur || "").trim() ? `${String(cur).trim()}\n${v}` : v));
    }
    done(k);
  };

  const currentOf = (k) => (k === "standardCodes" ? unit.standardIds : unit[k]);

  const useAllEmpty = () => {
    Object.keys(draft).forEach((k) => { if (isEmpty(currentOf(k))) use(k, "replace"); });
  };

  const shown = (k, v) => {
    if (k === "standardCodes") return v.map((c) => `${c}${stdMap[c] ? "" : " (not found)"}`).join(", ");
    if (Array.isArray(v)) return k === "successCriteria" ? v.map((x) => `• ${x}`).join("\n") : v.join(", ");
    return v;
  };

  if (!open) {
    return (
      <div style={{ ...box, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 14, color: "#3B4A4C" }}>Stuck or starting from scratch? Get a first draft of this stage to adapt.</span>
        <button type="button" className="bsf-btn-ghost" onClick={() => setOpen(true)}>Draft with AI</button>
      </div>
    );
  }

  const emptyCount = draft ? Object.keys(draft).filter((k) => isEmpty(currentOf(k))).length : 0;

  return (
    <div style={box}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
        <strong style={{ color: "#801524" }}>Draft with AI · Stage {stage + 1}</strong>
        <button type="button" className="bsf-textbtn" onClick={() => { setOpen(false); setDraft(null); setError(""); }}>Close</button>
      </div>
      <p className="bsf-muted" style={{ margin: "4px 0 8px", fontSize: 13 }}>
        The AI reads your unit so far and suggests each field of this stage. Nothing changes until you press Use, and you can edit everything after.
        It is a starting point: check that it fits your students before you submit.
      </p>
      {!ready ? (
        <p className="bsf-empty" style={{ margin: 0 }}>Give the unit a title and choose its grades in Stage 1 first.</p>
      ) : (
        <>
          <textarea rows={2} style={{ width: "100%", boxSizing: "border-box" }} value={note} onChange={(e) => setNote(e.target.value)}
            aria-label="Anything the AI should know"
            placeholder="Optional: anything it should know, e.g. include a visit to the Grand-Bassam market, two weeks only, focus on fractions" />
          <button type="button" className="bsf-btn" style={{ marginTop: 8 }} onClick={run} disabled={busy}>
            {busy ? "Drafting… (up to a minute)" : draft ? "Draft again" : "Suggest a draft"}
          </button>
          {error && <p className="bsf-formerror">{error}</p>}
        </>
      )}

      {draft && (
        <div style={{ marginTop: 10 }}>
          {emptyCount > 0 && (
            <button type="button" className="bsf-btn-ghost" onClick={useAllEmpty}>Use for all empty fields ({emptyCount})</button>
          )}
          {Object.entries(draft).map(([k, v]) => {
            const empty = isEmpty(currentOf(k));
            const canAdd = !SINGLE.includes(k) && k !== "standardCodes";
            return (
              <div key={k} style={card}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#801524", marginBottom: 4 }}>
                  {LABELS[k] || k}{!empty && <span className="bsf-muted" style={{ fontWeight: 400 }}> · you already wrote something here</span>}
                </div>
                <p style={{ margin: 0, fontSize: 14, whiteSpace: "pre-wrap" }}>{shown(k, v)}</p>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
                  {k === "standardCodes" || empty || !canAdd
                    ? <button type="button" className="bsf-textbtn" onClick={() => use(k, "replace")}>{k === "standardCodes" ? "Add these standards" : "Use"}</button>
                    : <>
                        <button type="button" className="bsf-textbtn" onClick={() => use(k, "add")}>Add below mine</button>
                        <button type="button" className="bsf-textbtn" onClick={() => use(k, "replace")}>Replace mine</button>
                      </>}
                  <button type="button" className="bsf-textbtn" style={{ color: "#5F6B6D" }} onClick={() => done(k)}>Skip</button>
                </div>
              </div>
            );
          })}
          <p className="bsf-muted" style={{ fontSize: 12, margin: "8px 0 0" }}>Remember to press Save when you are happy with the stage.</p>
        </div>
      )}
    </div>
  );
}

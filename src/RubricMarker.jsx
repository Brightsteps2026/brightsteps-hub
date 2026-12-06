import { useState } from "react";
import { COLORS, primaryBtn, ghostBtn } from "./ui/tokens";

// Grading one student with a unit rubric (gradebook, Dec 2026). The teacher taps one level
// per criterion; the database works out the result (points out of rows x levels, or a level
// for the early years) so it always matches the rubric.

export function rubricResultText(a, m) {
  if (!m) return "";
  const levels = Array.isArray(m.rubric_levels) ? m.rubric_levels : null;
  const rows = a.rubric?.rows?.length || 0;
  if (levels && levels.some((x) => x == null)) return `${levels.filter((x) => x != null).length}/${rows} done`;
  if (a.grading === "level") return m.level ? m.level[0].toUpperCase() + m.level.slice(1) : "";
  return m.points == null ? "" : `${Number(m.points)}/${Number(a.max_points)}`;
}

export default function RubricMarker({ assessment, student, mark, onSave, onClose }) {
  const rubric = assessment.rubric || { levels: [], rows: [] };
  const [picks, setPicks] = useState(() => {
    const cur = Array.isArray(mark?.rubric_levels) ? mark.rubric_levels : [];
    return rubric.rows.map((_, i) => (cur[i] == null ? null : cur[i]));
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const done = picks.filter((x) => x != null).length;
  const total = picks.reduce((n, x) => n + (x == null ? 0 : x + 1), 0);
  const max = rubric.rows.length * rubric.levels.length;

  const save = async () => {
    setSaving(true); setError("");
    const err = await onSave(picks);
    setSaving(false);
    if (err) setError(err); else onClose();
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={`Rubric for ${student.full_name}`}
      style={{ position: "fixed", inset: 0, background: "rgba(20,20,20,0.45)", zIndex: 60, display: "flex", alignItems: "flex-end", justifyContent: "center" }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{ background: "#fff", width: "100%", maxWidth: 760, maxHeight: "92vh", overflowY: "auto", borderRadius: "16px 16px 0 0", padding: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline" }}>
          <div>
            <div style={{ fontSize: 12, color: COLORS.muted }}>{assessment.title}{rubric.unitTitle ? ` · ${rubric.unitTitle}` : ""}</div>
            <h3 style={{ margin: "2px 0 0" }}>{student.full_name}</h3>
          </div>
          <button type="button" onClick={onClose} style={{ ...ghostBtn, minHeight: 36 }}>Close</button>
        </div>
        <p style={{ fontSize: 13, color: COLORS.muted, margin: "8px 0" }}>Tap the description that best matches the student's work for each criterion.</p>
        {rubric.rows.map((row, r) => (
          <div key={r} style={{ borderTop: `1px solid ${COLORS.line}`, padding: "10px 0" }}>
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>{row.criterion}</div>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(150px, 1fr))`, gap: 6 }}>
              {rubric.levels.map((lv, c) => {
                const on = picks[r] === c;
                return (
                  <button key={c} type="button" aria-pressed={on}
                    onClick={() => setPicks((p) => p.map((x, i) => (i === r ? (on ? null : c) : x)))}
                    style={{ textAlign: "left", fontFamily: "inherit", cursor: "pointer", borderRadius: 10, padding: "8px 10px", minHeight: 44,
                      border: `2px solid ${on ? COLORS.brand : COLORS.line}`, background: on ? "#F7EEEF" : "#fff", color: COLORS.ink }}>
                    <span style={{ display: "block", fontSize: 12, fontWeight: 700, color: on ? COLORS.brand : COLORS.muted }}>{lv}</span>
                    <span style={{ display: "block", fontSize: 13, lineHeight: 1.35 }}>{row.descriptors?.[c] || ""}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <div style={{ position: "sticky", bottom: 0, background: "#fff", borderTop: `1px solid ${COLORS.line}`, paddingTop: 10, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 14, flex: 1 }}>
            {done} of {rubric.rows.length} criteria
            {assessment.grading !== "level" && done === rubric.rows.length ? <> · <strong>{total}/{max}</strong></> : null}
          </span>
          {error && <span style={{ color: COLORS.bad, fontSize: 13 }}>{error}</span>}
          <button type="button" style={{ ...primaryBtn, minHeight: 44 }} disabled={saving} onClick={save}>{saving ? "Saving…" : "Save"}</button>
        </div>
      </div>
    </div>
  );
}

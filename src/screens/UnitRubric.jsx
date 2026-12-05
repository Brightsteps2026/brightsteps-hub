import { useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { ASSESS_LEVELS } from "../data/constants";

// Unit rubric (Stage 2 · Assess). "Draft with AI" turns the summative task and success
// criteria into one row per criterion with a descriptor for each level. The teacher can
// edit every cell. It is saved with the unit (field `rubric`) when they press Save, and
// can be copied to the Assessment rubric library.
// Early years units use the observation levels; other grades use the school's levels.

const EY_LEVELS = ["Emerging", "Developing", "Meeting", "Exceeding"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cellInput = { width: "100%", minWidth: 150, boxSizing: "border-box", fontSize: 13, fontFamily: "inherit", border: "1px solid #E8E4E6", borderRadius: 8, padding: 6, resize: "vertical" };
const th = { textAlign: "left", fontSize: 12, fontWeight: 700, color: "#3B4A4C", padding: 6, borderBottom: "2px solid #E8E4E6", minWidth: 150 };

export default function UnitRubric({ unit, observation, readOnly, apply, onAddToLibrary }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [added, setAdded] = useState(false);
  const rubric = unit.rubric && Array.isArray(unit.rubric.rows) ? unit.rubric : null;
  const levels = observation ? EY_LEVELS : [...ASSESS_LEVELS];

  const draft = async () => {
    if (rubric && !window.confirm("Replace the current rubric with a new draft?")) return;
    setBusy(true); setError(""); setAdded(false);
    try {
      const ids = (unit.standardIds || []).filter((x) => UUID.test(String(x)));
      let standards = [];
      if (ids.length) {
        const { data: lib } = await supabase.from("gb_standards").select("code, description").in("id", ids);
        standards = lib || [];
      }
      const clean = { ...unit, successCriteria: (unit.successCriteria || []).map((s) => s.trim()).filter(Boolean) };
      const { data: res, error: err } = await supabase.functions.invoke("suggest-comment", {
        body: { kind: "rubric", unit: clean, levels, standards }
      });
      if (err) throw err;
      if (res?.error) throw new Error(res.error);
      apply("rubric", () => res.rubric);
    } catch (e) {
      setError(String(e?.message || e).includes("Failed to send") ? "No connection. Try again in a moment." : String(e?.message || e));
    }
    setBusy(false);
  };

  const setCell = (r, c, v) => apply("rubric", (cur) => ({
    ...cur,
    rows: cur.rows.map((row, i) => (i !== r ? row : c === -1
      ? { ...row, criterion: v }
      : { ...row, descriptors: row.descriptors.map((d, j) => (j === c ? v : d)) }))
  }));
  const removeRow = (r) => apply("rubric", (cur) => ({ ...cur, rows: cur.rows.filter((_, i) => i !== r) }));
  const addRow = () => apply("rubric", (cur) => ({ ...cur, rows: [...cur.rows, { criterion: "", descriptors: cur.levels.map(() => "") }] }));

  return (
    <div style={{ border: "1px solid #E8E4E6", borderRadius: 12, padding: 12, marginBottom: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
        <strong style={{ fontSize: 14 }}>Rubric for the summative task</strong>
        {!readOnly && (
          <button type="button" className="bsf-btn-ghost" onClick={draft} disabled={busy}>
            {busy ? "Drafting… (up to a minute)" : rubric ? "Draft again with AI" : "Draft a rubric with AI"}
          </button>
        )}
      </div>
      {!rubric && !busy && (
        <p className="bsf-muted" style={{ fontSize: 13, margin: "6px 0 0" }}>
          Write the summative task and success criteria above, then let the AI turn them into a rubric ({levels.join(", ")}). You can edit every box.
        </p>
      )}
      {error && <p className="bsf-formerror">{error}</p>}
      {rubric && (
        <>
          <div style={{ overflowX: "auto", marginTop: 8 }}>
            <table style={{ borderCollapse: "collapse", width: "100%" }}>
              <thead>
                <tr>
                  <th style={th}>Success criterion</th>
                  {rubric.levels.map((l, i) => <th key={l} style={{ ...th, background: i === rubric.levels.length - 2 ? "#E6F2EC" : undefined }}>{l}{i === rubric.levels.length - 2 ? " (expected)" : ""}</th>)}
                  {!readOnly && <th style={{ ...th, minWidth: 0 }} />}
                </tr>
              </thead>
              <tbody>
                {rubric.rows.map((row, r) => (
                  <tr key={r}>
                    <td style={{ padding: 4, verticalAlign: "top" }}>
                      {readOnly ? <strong style={{ fontSize: 13 }}>{row.criterion}</strong>
                        : <textarea rows={3} style={{ ...cellInput, fontWeight: 600 }} value={row.criterion} aria-label={`Criterion ${r + 1}`} onChange={(e) => setCell(r, -1, e.target.value)} />}
                    </td>
                    {row.descriptors.map((d, c) => (
                      <td key={c} style={{ padding: 4, verticalAlign: "top" }}>
                        {readOnly ? <span style={{ fontSize: 13 }}>{d}</span>
                          : <textarea rows={3} style={cellInput} value={d} aria-label={`${rubric.levels[c]} for criterion ${r + 1}`} onChange={(e) => setCell(r, c, e.target.value)} />}
                      </td>
                    ))}
                    {!readOnly && <td style={{ verticalAlign: "top" }}><button type="button" className="bsf-textbtn" onClick={() => removeRow(r)} aria-label={`Remove criterion ${r + 1}`}>Remove</button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!readOnly && (
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 8, alignItems: "center" }}>
              <button type="button" className="bsf-textbtn" onClick={addRow}>+ Add a row</button>
              {onAddToLibrary && (
                <button type="button" className="bsf-textbtn" onClick={() => { onAddToLibrary(rubric); setAdded(true); }}>
                  {added ? "Added to the rubric library ✓" : "Add to the rubric library (Assessment)"}
                </button>
              )}
              <button type="button" className="bsf-textbtn" style={{ color: "#5F6B6D" }}
                onClick={() => { if (window.confirm("Remove this rubric from the unit?")) apply("rubric", () => null); }}>Remove rubric</button>
            </div>
          )}
          <p className="bsf-muted" style={{ fontSize: 12, margin: "6px 0 0" }}>Share it with students at the start of the unit. Press Save to keep your changes.</p>
        </>
      )}
    </div>
  );
}

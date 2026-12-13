import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { ACCRED_STATUSES, ACCRED_STATUS_COLOR, DEFAULT_MILESTONES } from "../data/constants";
import { uid, safeLink } from "../lib/format";
import { Field, Modal } from "../ui/common";
import { LanguageSurveyOffice } from "../LanguageSurvey";

// Accreditation tracker (admin and viewer). Staff screen, English only.
// 13 Dec 2026 (Myri): the full IB authorization path, by phase (milestones) and by area
// (checklist), each item with a status, an owner, a target date, notes and an evidence link.
// Source: IB Guide to school authorization and PYP requirements for candidacy (Nov 2025).
// The school does not present itself as an IB school before authorization.

const AREAS = [
  "Policies", "Purpose and philosophy", "Leadership and structure", "Resources and support", "Professional development",
  "Curriculum and planning", "Teaching and learning", "Assessment and reporting", "Families and community", "Documents to prepare"
];

const emptyChecklistForm = { name: "", category: "", status: ACCRED_STATUSES[0], owner: "", targetDate: "", evidenceLink: "", notes: "" };

function Progress({ done, total }) {
  const pct = total ? Math.round((100 * done) / total) : 0;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: "#5F6B6D" }}>
      <span style={{ width: 90, height: 6, borderRadius: 3, background: "#EDE7E8", overflow: "hidden" }}>
        <span style={{ display: "block", width: `${pct}%`, height: "100%", background: ACCRED_STATUS_COLOR.Met }} />
      </span>
      {done}/{total}
    </span>
  );
}

function fmtDate(d) {
  if (!d) return "";
  const x = new Date(d + "T12:00:00");
  return Number.isNaN(x.getTime()) ? d : x.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function AccreditationTab({ data, persist }) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyChecklistForm);
  const [formError, setFormError] = useState("");
  const [filter, setFilter] = useState("open");
  const [openPhase, setOpenPhase] = useState(null);

  const accreditation = data.accreditation || { milestones: [], checklist: [] };
  const milestones = accreditation.milestones || [];
  const checklist = accreditation.checklist || [];

  const loadMilestoneTemplate = () => {
    const seeded = DEFAULT_MILESTONES.map((label) => ({ id: uid(), phase: "", label, status: ACCRED_STATUSES[0], owner: "", targetDate: "", notes: "" }));
    persist({ ...data, accreditation: { ...accreditation, milestones: seeded } });
  };
  const updateMilestone = (id, patch) => {
    persist({ ...data, accreditation: { ...accreditation, milestones: milestones.map((m) => (m.id === id ? { ...m, ...patch } : m)) } });
  };
  const removeMilestone = (id) => {
    if (!window.confirm("Remove this step from the list?")) return;
    persist({ ...data, accreditation: { ...accreditation, milestones: milestones.filter((m) => m.id !== id) } });
  };

  const openAdd = (category = "") => {
    setEditingId(null);
    setForm({ ...emptyChecklistForm, category });
    setFormError("");
    setShowForm(true);
  };
  const openEdit = (item) => {
    setEditingId(item.id);
    setForm({ ...emptyChecklistForm, ...item });
    setFormError("");
    setShowForm(true);
  };
  const saveChecklistItem = () => {
    if (!form.name.trim()) { setFormError("Please enter a name before saving."); return; }
    if (editingId) {
      persist({ ...data, accreditation: { ...accreditation, checklist: checklist.map((c) => (c.id === editingId ? { ...c, ...form } : c)) } });
    } else {
      persist({ ...data, accreditation: { ...accreditation, checklist: [...checklist, { id: uid(), ...form }] } });
    }
    setForm(emptyChecklistForm); setEditingId(null); setFormError(""); setShowForm(false);
  };
  const setItemStatus = (id, status) => {
    persist({ ...data, accreditation: { ...accreditation, checklist: checklist.map((c) => (c.id === id ? { ...c, status } : c)) } });
  };
  const removeChecklistItem = (id) => {
    if (!window.confirm("Remove this item from the checklist?")) return;
    persist({ ...data, accreditation: { ...accreditation, checklist: checklist.filter((c) => c.id !== id) } });
  };

  // Steps by phase, in order.
  const phases = useMemo(() => {
    const order = [];
    const by = {};
    milestones.forEach((m) => {
      const p = m.phase || "Steps";
      if (!by[p]) { by[p] = []; order.push(p); }
      by[p].push(m);
    });
    return order.sort().map((p) => ({ name: p, items: by[p] }));
  }, [milestones]);
  const currentPhase = phases.find((p) => p.items.some((m) => m.status !== "Met"))?.name || null;
  const shownPhase = openPhase ?? currentPhase;

  // Checklist by area, in the IB order, then any other category.
  const areas = useMemo(() => {
    const cats = [...AREAS, ...Array.from(new Set(checklist.map((c) => c.category || "Other"))).filter((c) => !AREAS.includes(c))];
    return cats.map((cat) => ({ name: cat, items: checklist.filter((c) => (c.category || "Other") === cat) })).filter((a) => a.items.length);
  }, [checklist]);
  const show = (c) => filter === "all" || (filter === "open" ? c.status !== "Met" : c.status === filter);

  const msMet = milestones.filter((m) => m.status === "Met").length;
  const clMet = checklist.filter((c) => c.status === "Met").length;
  const clDoing = checklist.filter((c) => c.status === "In Progress").length;

  return (
    <div className="bsf-screen">
      <div className="bsf-screen-head">
        <h1>Accreditation</h1>
      </div>

      <section className="bsf-card">
        <p className="bsf-muted" style={{ margin: 0 }}>
          The full path to IB authorization for the PYP: the steps by phase, then everything the IB checks, by area.
          The one-year trial starts the day the IB grants candidacy. Until authorization, BrightSteps does not present itself as an IB school.
        </p>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 10 }}>
          <span style={{ fontSize: 14 }}><strong>Steps</strong> <Progress done={msMet} total={milestones.length} /></span>
          <span style={{ fontSize: 14 }}><strong>Checklist</strong> <Progress done={clMet} total={checklist.length} /> <span className="bsf-muted">· {clDoing} in progress</span></span>
        </div>
      </section>

      <LanguageSurveyOffice />

      <section className="bsf-card">
        <div className="bsf-row-head">
          <h2>Steps to authorization</h2>
          {milestones.length === 0 && <button className="bsf-textbtn" onClick={loadMilestoneTemplate}>Load starter checklist</button>}
        </div>
        {milestones.length === 0 && <p className="bsf-empty">Load the starter checklist to track the main stages towards accreditation.</p>}
        {phases.map((p) => {
          const done = p.items.filter((m) => m.status === "Met").length;
          const isOpen = shownPhase === p.name;
          return (
            <div key={p.name} style={{ borderTop: "1px solid var(--line)", padding: "10px 0" }}>
              <button onClick={() => setOpenPhase(isOpen ? "" : p.name)}
                style={{ display: "flex", width: "100%", alignItems: "center", gap: 10, background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit", textAlign: "left", color: "var(--ink)" }}>
                <strong style={{ flex: 1, fontSize: 15 }}>{p.name}{p.name === currentPhase ? <span style={{ marginLeft: 8, fontSize: 12, color: "#946200", fontWeight: 600 }}>Current phase</span> : null}</strong>
                <Progress done={done} total={p.items.length} />
                <span style={{ fontSize: 13, color: "#5F6B6D" }}>{isOpen ? "Hide" : "Show"}</span>
              </button>
              {isOpen && p.items.map((m) => (
                <div key={m.id} className="bsf-comment" style={{ marginTop: 10 }}>
                  <div className="bsf-row-head">
                    <strong>{m.label}</strong>
                    <button className="bsf-textbtn" onClick={() => removeMilestone(m.id)}>Remove</button>
                  </div>
                  {m.notes && <p className="bsf-muted" style={{ margin: "4px 0 0" }}>{m.notes}</p>}
                  <div className="bsf-chiprow" style={{ marginTop: 6 }}>
                    {ACCRED_STATUSES.map((s) => (
                      <button key={s} className="bsf-chip"
                        style={m.status === s ? { background: ACCRED_STATUS_COLOR[s], borderColor: ACCRED_STATUS_COLOR[s], color: "#fff" } : {}}
                        onClick={() => updateMilestone(m.id, { status: s })}>{s}</button>
                    ))}
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                    <input value={m.owner || ""} placeholder="Who" onChange={(e) => updateMilestone(m.id, { owner: e.target.value })} style={{ flex: "1 1 140px" }} />
                    <input type="date" value={m.targetDate || ""} onChange={(e) => updateMilestone(m.id, { targetDate: e.target.value })} className="bsf-dateinput" />
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </section>

      <div className="bsf-screen-head">
        <h2 className="bsf-listheading" style={{ margin: 0 }}>What the IB checks ({clMet}/{checklist.length} met)</h2>
        <button className="bsf-btn" onClick={() => openAdd()}><Plus size={16} /> Add</button>
      </div>
      <div className="bsf-chiprow" style={{ marginBottom: 10 }}>
        {[["open", "To do"], ["In Progress", "In progress"], ["Met", "Met"], ["all", "All"]].map(([k, l]) => (
          <button key={k} className={`bsf-chip ${filter === k ? "active" : ""}`} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>
      {checklist.length === 0 && <p className="bsf-empty">Add the specific standards or practices you're tracking toward.</p>}
      {areas.map((a) => {
        const items = a.items.filter(show);
        const done = a.items.filter((c) => c.status === "Met").length;
        return (
          <section key={a.name} className="bsf-card" style={{ marginBottom: 12 }}>
            <div className="bsf-row-head">
              <h2 style={{ margin: 0, fontSize: 16 }}>{a.name}</h2>
              <Progress done={done} total={a.items.length} />
            </div>
            {items.length === 0 && <p className="bsf-muted" style={{ margin: "6px 0 0" }}>{done === a.items.length ? "All met." : "Nothing in this view."}</p>}
            {items.map((c) => (
              <div key={c.id} style={{ borderTop: "1px solid var(--line)", padding: "10px 0", display: "flex", gap: 10, alignItems: "flex-start" }}>
                <div style={{ flex: 1, minWidth: 0, cursor: "pointer" }} onClick={() => openEdit(c)}>
                  <strong style={{ fontSize: 14 }}>{c.name}</strong>
                  {c.notes && <p className="bsf-muted" style={{ margin: "3px 0 0" }}>{c.notes}</p>}
                  {(c.owner || c.targetDate) && (
                    <p style={{ margin: "3px 0 0", fontSize: 13 }}>
                      {c.owner ? <span>Who: {c.owner}</span> : null}
                      {c.owner && c.targetDate ? " · " : ""}
                      {c.targetDate ? <span>By {fmtDate(c.targetDate)}</span> : null}
                    </p>
                  )}
                  {c.evidenceLink && <a className="bsf-resource-link" href={safeLink(c.evidenceLink)} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>Evidence</a>}
                  <div className="bsf-chiprow" style={{ marginTop: 6 }} onClick={(e) => e.stopPropagation()}>
                    {ACCRED_STATUSES.map((s) => (
                      <button key={s} className="bsf-chip"
                        style={c.status === s ? { background: ACCRED_STATUS_COLOR[s], borderColor: ACCRED_STATUS_COLOR[s], color: "#fff" } : {}}
                        onClick={() => setItemStatus(c.id, s)}>{s}</button>
                    ))}
                  </div>
                </div>
                <button className="bsf-iconbtn" onClick={() => removeChecklistItem(c.id)} aria-label="Remove"><Trash2 size={16} /></button>
              </div>
            ))}
            <button className="bsf-textbtn" style={{ marginTop: 6 }} onClick={() => openAdd(a.name)}>Add to {a.name}</button>
          </section>
        );
      })}

      {showForm && (
        <Modal title={editingId ? "Edit checklist item" : "Add checklist item"} onClose={() => setShowForm(false)}>
          <Field label="What needs to be done">
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Written curriculum reflects the programme" />
          </Field>
          <Field label="Area">
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option value="">Other</option>
              {AREAS.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </Field>
          <Field label="Status">
            <div className="bsf-chiprow">
              {ACCRED_STATUSES.map((s) => (
                <button key={s} type="button" className={`bsf-chip ${form.status === s ? "active" : ""}`} onClick={() => setForm({ ...form, status: s })}>{s}</button>
              ))}
            </div>
          </Field>
          <Field label="Who is responsible">
            <input value={form.owner || ""} onChange={(e) => setForm({ ...form, owner: e.target.value })} placeholder="Ms Myriam" />
          </Field>
          <Field label="Target date">
            <input type="date" value={form.targetDate || ""} onChange={(e) => setForm({ ...form, targetDate: e.target.value })} className="bsf-dateinput" />
          </Field>
          <Field label="Evidence link (optional)">
            <input value={form.evidenceLink || ""} onChange={(e) => setForm({ ...form, evidenceLink: e.target.value })} placeholder="Link to the document or Hub page" />
          </Field>
          <Field label="Notes">
            <textarea rows={3} value={form.notes || ""} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional" />
          </Field>
          <button className="bsf-btn bsf-btn-block" onClick={saveChecklistItem}>{editingId ? "Save changes" : "Save item"}</button>
          {formError && <p className="bsf-formerror">{formError}</p>}
        </Modal>
      )}
    </div>
  );
}

export { AccreditationTab };

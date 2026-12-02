import { useEffect, useState } from "react";
import { ClipboardSignature } from "lucide-react";
import { supabase } from "./lib/supabaseClient";
import { COLORS, card as cardToken, chip, chipOn, primaryBtn, ghostBtn, input, label, pill } from "./ui/tokens";

export { ClipboardSignature as AppraisalsIcon };

// Staff appraisals (Myri, 2 Dec 2026). Staff screen, English only.
// Mid-year and end of year. Staff fill in a self-assessment (in Professional development › My appraisal).
// The appraisal itself is seen only by the admins (Ms Myriam, Mr Patrick) and the accountant.
// The contract recommendation is only given at the end of the year.

export const SCHOOL_YEAR = "2026-2027";
export const CRITERIA = [
  { id: "planning", label: "Planning and inquiry", hint: "Unit and lesson planning, inquiry questions, differentiation" },
  { id: "environment", label: "Classroom environment", hint: "Routines, behavior, a safe and stimulating room" },
  { id: "assessment", label: "Assessment and feedback", hint: "Gradebook up to date, feedback that helps students progress" },
  { id: "families", label: "Communication with families", hint: "Weekly updates, messages, parent-teacher conferences" },
  { id: "professionalism", label: "Professionalism and punctuality", hint: "Punctuality, deadlines, school policies, teamwork" },
  { id: "growth", label: "Professional growth", hint: "Professional development, reflection, applying new ideas" }
];
export const SCALE = [
  { id: "needs_support", label: "Needs support" },
  { id: "developing", label: "Developing" },
  { id: "effective", label: "Effective" },
  { id: "highly_effective", label: "Highly effective" }
];
export const SCALE_LABEL = Object.fromEntries(SCALE.map((s) => [s.id, s.label]));
export const PERIODS = { mid: "Mid-year", end: "End of year" };
const RANGE = { mid: ["2026-09-07", "2027-01-31"], end: ["2026-09-07", "2027-06-30"] };
const RECOMMENDATIONS = [
  { id: "renew", label: "Renew", tone: "ok" },
  { id: "renew_conditions", label: "Renew with conditions", tone: "warn" },
  { id: "not_renew", label: "Do not renew", tone: "bad" }
];
const STATUS = {
  none: { label: "Not opened", tone: "neutral" },
  self: { label: "Waiting for self-assessment", tone: "warn" },
  review: { label: "Ready for review", tone: "info" },
  done: { label: "Done", tone: "ok" }
};

const wrap = { padding: "16px 16px 90px", maxWidth: 820, margin: "0 auto" };
const card = { ...cardToken, marginBottom: 12 };
const heading = { margin: "0 0 12px", fontSize: 18, fontWeight: 600 };
const small = { fontSize: 13, color: COLORS.muted, margin: 0 };
const row = { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" };
const Pill = ({ tone, children }) => <span style={pill(tone)}>{children}</span>;
const fmtDate = (s) => (s ? new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

export default function AppraisalsTab({ profile }) {
  const role = profile?.role;
  if (role !== "admin" && role !== "accountant") return null;
  return <AppraisalsOffice canEdit={role === "admin"} />;
}

function AppraisalsOffice({ canEdit }) {
  const [period, setPeriod] = useState("mid");
  const [people, setPeople] = useState([]);
  const [rows, setRows] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    const [n, a] = await Promise.all([
      supabase.rpc("appraisal_people"),
      supabase.from("staff_appraisals").select("*").eq("school_year", SCHOOL_YEAR).eq("period", period)
    ]);
    if (n.error || a.error) setError((n.error || a.error).message);
    setPeople(n.data || []); // Specialists marked appraisal_exempt are left out (Myri, 2 Dec 2026)
    setRows(a.data || []);
    setLoading(false);
  }
  useEffect(() => { setLoading(true); load(); }, [period]);

  async function openAll() {
    const msg = `Open the ${PERIODS[period].toLowerCase()} self-assessment for every teacher and assistant? Each one gets a notice asking them to fill it in.`;
    if (!window.confirm(msg)) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("appraisal_open", { p_period: period, p_year: SCHOOL_YEAR });
    setBusy(false);
    if (error) { alert(error.message); return; }
    alert(data ? `Opened for ${data} staff member${data === 1 ? "" : "s"}.` : "Already open for everyone.");
    load();
  }

  const open = rows.find((r) => r.id === openId);
  if (open) {
    const person = people.find((p) => p.id === open.staff_id);
    return <AppraisalDetail appraisal={open} name={person?.name || "Staff member"} canEdit={canEdit} onBack={() => { setOpenId(null); load(); }} />;
  }

  const byStaff = Object.fromEntries(rows.map((r) => [r.staff_id, r]));
  const counts = { self: 0, review: 0, done: 0 };
  rows.forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; });

  return (
    <div style={wrap}>
      <h2 style={heading}>Appraisals {SCHOOL_YEAR}</h2>
      <p style={{ ...card, background: COLORS.warnBg, color: "#5C3C05", fontSize: 13, lineHeight: 1.5, boxShadow: "none", border: "none" }}>
        Confidential. Seen only by Ms Myriam, Mr Patrick and the accountant. Staff only fill in their self-assessment and never see this page.
      </p>
      <div style={{ ...row, marginBottom: 12 }}>
        {Object.entries(PERIODS).map(([id, l]) => (
          <button key={id} style={period === id ? chipOn : chip} onClick={() => { setOpenId(null); setPeriod(id); }}>{l}</button>
        ))}
      </div>
      {loading ? <p style={small}>Loading…</p> : error ? <p style={{ ...card, color: COLORS.bad }}>{error}</p> : (
        <>
          <div style={{ ...card, display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <span style={small}>{counts.self} waiting · {counts.review} to review · {counts.done} done</span>
            {canEdit && rows.length < people.length && (
              <button style={primaryBtn} disabled={busy} onClick={openAll}>{busy ? "Opening…" : rows.length ? "Open for the rest" : "Open self-assessments"}</button>
            )}
          </div>
          {people.map((p) => {
            const r = byStaff[p.id];
            const st = STATUS[r ? r.status : "none"];
            const rec = r && RECOMMENDATIONS.find((x) => x.id === r.recommendation);
            return (
              <button key={p.id} disabled={!r} onClick={() => r && setOpenId(r.id)}
                style={{ ...card, width: "100%", textAlign: "left", cursor: r ? "pointer" : "default", display: "flex", alignItems: "center", gap: 10, fontFamily: "inherit", opacity: r ? 1 : 0.75 }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 15, fontWeight: 600, color: COLORS.ink }}>{p.name}</span>
                  <span style={small}>{p.role === "learning_assistant" ? "Learning assistant" : "Teacher"}</span>
                </span>
                <span style={{ ...row, justifyContent: "flex-end" }}>
                  {rec && <Pill tone={rec.tone}>{rec.label}</Pill>}
                  <Pill tone={st.tone}>{st.label}</Pill>
                </span>
              </button>
            );
          })}
        </>
      )}
    </div>
  );
}

function AppraisalDetail({ appraisal, name, canEdit, onBack }) {
  const [form, setForm] = useState({
    ratings: appraisal.ratings || {},
    comment: appraisal.comment || "",
    recommendation: appraisal.recommendation || "",
    recommendation_note: appraisal.recommendation_note || ""
  });
  const [facts, setFacts] = useState(null);
  const [saving, setSaving] = useState(false);
  const isEnd = appraisal.period === "end";
  const done = appraisal.status === "done";

  useEffect(() => {
    const [from, to] = RANGE[appraisal.period];
    supabase.rpc("appraisal_facts", { p_staff: appraisal.staff_id, p_from: from, p_to: to }).then(({ data }) => setFacts(data));
  }, [appraisal.id]);

  async function save(finish) {
    if (finish) {
      const missing = CRITERIA.filter((c) => !form.ratings[c.id]);
      if (missing.length) { alert("Give a rating for every area first."); return; }
      if (isEnd && !form.recommendation) { alert("Choose a contract recommendation first."); return; }
      if (!window.confirm("Mark this appraisal as done?")) return;
    }
    setSaving(true);
    const patch = {
      ratings: form.ratings,
      comment: form.comment || null,
      recommendation: isEnd ? form.recommendation || null : null,
      recommendation_note: isEnd ? form.recommendation_note || null : null,
      updated_at: new Date().toISOString()
    };
    if (finish) Object.assign(patch, { status: "done", completed_at: new Date().toISOString(), completed_by: (await supabase.auth.getUser()).data.user?.id });
    const { error } = await supabase.from("staff_appraisals").update(patch).eq("id", appraisal.id);
    setSaving(false);
    if (error) { alert(error.message); return; }
    if (finish) onBack(); else alert("Saved.");
  }

  async function reopen() {
    if (!window.confirm("Reopen this appraisal so you can change it?")) return;
    const { error } = await supabase.from("staff_appraisals").update({ status: appraisal.self_submitted_at ? "review" : "self", completed_at: null }).eq("id", appraisal.id);
    if (error) alert(error.message); else onBack();
  }
  async function sendBack() {
    if (!window.confirm(`Send the self-assessment back to ${name} so they can change it?`)) return;
    const { error } = await supabase.from("staff_appraisals").update({ status: "self", self_submitted_at: null }).eq("id", appraisal.id);
    if (error) alert(error.message); else onBack();
  }

  const editable = canEdit && !done;
  const tiles = facts ? [
    ["Days at school", facts.days_in],
    ["Late", facts.late ? `${facts.late} (${facts.late_minutes} min)` : 0],
    ["Absent (no leave)", facts.absent],
    ["Approved leave days", facts.leave_days],
    ["PD hours", facts.pd_hours],
    ["PD overdue", facts.pd_overdue]
  ] : [];

  return (
    <div style={wrap}>
      <button style={{ ...ghostBtn, marginBottom: 12 }} onClick={onBack}>‹ All staff</button>
      <h2 style={{ ...heading, marginBottom: 4 }}>{name} · {PERIODS[appraisal.period]}</h2>
      <p style={{ ...small, marginBottom: 12 }}>
        {appraisal.self_submitted_at ? `Self-assessment sent ${fmtDate(appraisal.self_submitted_at)}` : "Self-assessment not sent yet"}
        {done && ` · Completed ${fmtDate(appraisal.completed_at)}`}
      </p>

      <section style={card}>
        <p style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 600 }}>From the Hub</p>
        {!facts ? <p style={small}>Loading…</p> : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 8 }}>
            {tiles.map(([k, v]) => (
              <div key={k} style={{ background: COLORS.tint, borderRadius: 10, padding: "8px 10px" }}>
                <p style={{ margin: 0, fontSize: 12, color: COLORS.muted }}>{k}</p>
                <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: COLORS.brand }}>{v}</p>
              </div>
            ))}
          </div>
        )}
        <p style={{ ...small, marginTop: 8, fontSize: 12 }}>From Staff check-in, Leave requests and Professional development, since the first day of school.</p>
      </section>

      <section style={card}>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1.1fr)", gap: 8, fontSize: 12, fontWeight: 700, color: COLORS.muted, marginBottom: 6 }}>
          <span>Area</span><span>Self</span><span>Director</span>
        </div>
        {CRITERIA.map((c) => (
          <div key={c.id} style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1.1fr)", gap: 8, alignItems: "center", padding: "8px 0", borderTop: `1px solid ${COLORS.line}` }}>
            <span style={{ fontSize: 14 }}>{c.label}</span>
            <span style={{ fontSize: 13, color: COLORS.muted }}>{SCALE_LABEL[appraisal.self_ratings?.[c.id]] || "—"}</span>
            {editable ? (
              <select aria-label={`Director rating: ${c.label}`} value={form.ratings[c.id] || ""}
                onChange={(e) => setForm({ ...form, ratings: { ...form.ratings, [c.id]: e.target.value } })}
                style={{ ...input, minHeight: 36, padding: "6px 8px", fontSize: 13 }}>
                <option value="">Choose…</option>
                {SCALE.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            ) : <span style={{ fontSize: 13, fontWeight: 600 }}>{SCALE_LABEL[form.ratings[c.id]] || "—"}</span>}
          </div>
        ))}
      </section>

      <section style={card}>
        <p style={{ margin: "0 0 6px", fontSize: 14, fontWeight: 600 }}>Self-assessment comment</p>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap", background: COLORS.surface2, borderRadius: 10, padding: 10 }}>
          {appraisal.self_comment || "Nothing written yet."}
        </p>
        <label style={label} htmlFor="appr-comment">Director's comments and goals</label>
        {editable
          ? <textarea id="appr-comment" rows={5} value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} style={{ ...input, resize: "vertical" }} />
          : <p id="appr-comment" style={{ margin: 0, fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{form.comment || "—"}</p>}
      </section>

      <section style={{ ...card, opacity: isEnd ? 1 : 0.7 }}>
        <p style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 600 }}>Contract recommendation {!isEnd && <span style={{ fontWeight: 500, color: COLORS.muted }}>· end of year only</span>}</p>
        {isEnd ? (
          <>
            <div style={row}>
              {RECOMMENDATIONS.map((r) => (
                <button key={r.id} disabled={!editable} style={form.recommendation === r.id ? chipOn : chip}
                  onClick={() => setForm({ ...form, recommendation: r.id })}>{r.label}</button>
              ))}
            </div>
            <label style={label} htmlFor="appr-rec">Note (conditions, reasons)</label>
            {editable
              ? <textarea id="appr-rec" rows={3} value={form.recommendation_note} onChange={(e) => setForm({ ...form, recommendation_note: e.target.value })} style={{ ...input, resize: "vertical" }} />
              : <p id="appr-rec" style={{ margin: 0, fontSize: 14, whiteSpace: "pre-wrap" }}>{form.recommendation_note || "—"}</p>}
          </>
        ) : <p style={small}>Given at the end-of-year appraisal, before contracts are renewed.</p>}
      </section>

      {canEdit && (
        <div style={row}>
          {!done && <button style={primaryBtn} disabled={saving} onClick={() => save(true)}>Mark as done</button>}
          {!done && <button style={ghostBtn} disabled={saving} onClick={() => save(false)}>{saving ? "Saving…" : "Save draft"}</button>}
          {!done && appraisal.status === "review" && <button style={ghostBtn} onClick={sendBack}>Send self-assessment back</button>}
          {done && <button style={ghostBtn} onClick={reopen}>Reopen</button>}
        </div>
      )}
    </div>
  );
}

// ---------- Staff: my self-assessment (shown inside Professional development) ----------

export function MyAppraisal() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  async function load() {
    const { data, error } = await supabase.rpc("appraisal_my_open");
    if (error) setError(error.message);
    setItems(data || []);
  }
  useEffect(() => { load(); }, []);
  if (error) return <p style={{ ...card, color: COLORS.bad }}>{error}</p>;
  if (!items) return <p style={small}>Loading…</p>;
  if (!items.length) return <p style={card}>No self-assessment is open right now. Ms Myriam will let you know when it is time (mid-year and end of year).</p>;
  return items.map((a) => <SelfForm key={a.id} a={a} onSaved={load} />);
}

function SelfForm({ a, onSaved }) {
  const [ratings, setRatings] = useState(a.self_ratings || {});
  const [comment, setComment] = useState(a.self_comment || "");
  const [saving, setSaving] = useState(false);
  const sent = a.status !== "self";

  async function save(submit) {
    if (submit) {
      if (CRITERIA.some((c) => !ratings[c.id])) { alert("Please rate yourself in every area first."); return; }
      if (!comment.trim()) { alert("Please write your comment first."); return; }
      if (!window.confirm("Send your self-assessment to Ms Myriam? You won't be able to change it after.")) return;
    }
    setSaving(true);
    const { error } = await supabase.rpc("appraisal_submit_self", { p_id: a.id, p_ratings: ratings, p_comment: comment, p_submit: submit });
    setSaving(false);
    if (error) { alert(error.message); return; }
    if (!submit) alert("Saved. You can come back and finish later.");
    onSaved();
  }

  return (
    <section style={card}>
      <p style={{ margin: "0 0 4px", fontSize: 16, fontWeight: 700 }}>{PERIODS[a.period]} self-assessment</p>
      <p style={{ ...small, marginBottom: 10 }}>
        {sent ? `Sent ${fmtDate(a.self_submitted_at)}. Ms Myriam will discuss your appraisal with you.` : "Rate yourself honestly in each area, then write about your strengths and your goals."}
      </p>
      {CRITERIA.map((c) => (
        <div key={c.id} style={{ padding: "10px 0", borderTop: `1px solid ${COLORS.line}` }}>
          <label htmlFor={`self-${c.id}`} style={{ display: "block", fontSize: 14, fontWeight: 600 }}>{c.label}</label>
          <p style={{ ...small, fontSize: 12, margin: "2px 0 6px" }}>{c.hint}</p>
          <select id={`self-${c.id}`} disabled={sent} value={ratings[c.id] || ""} onChange={(e) => setRatings({ ...ratings, [c.id]: e.target.value })} style={input}>
            <option value="">Choose…</option>
            {SCALE.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </div>
      ))}
      <label style={label} htmlFor={`self-comment-${a.id}`}>My strengths, what I want to improve, and the support I need</label>
      <textarea id={`self-comment-${a.id}`} rows={5} disabled={sent} value={comment} onChange={(e) => setComment(e.target.value)} style={{ ...input, resize: "vertical" }} />
      {!sent && (
        <div style={{ ...row, marginTop: 12 }}>
          <button style={primaryBtn} disabled={saving} onClick={() => save(true)}>Send to Ms Myriam</button>
          <button style={ghostBtn} disabled={saving} onClick={() => save(false)}>{saving ? "Saving…" : "Save draft"}</button>
        </div>
      )}
    </section>
  );
}

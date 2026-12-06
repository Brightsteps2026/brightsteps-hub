import { useEffect, useState } from "react";
import { GraduationCap } from "lucide-react";
import { supabase } from "./lib/supabaseClient";
import { uploadAttachment, getAttachmentUrl } from "./lib/attachments";
import { MyAppraisal } from "./Appraisals";
import { pending } from "./data/pending";
import { COLORS, card as cardToken, chip, chipOn, primaryBtn, ghostBtn, input, label, pill } from "./ui/tokens";
import StaffDeadlinesCard from "./StaffDeadlines";

export { GraduationCap as PdIcon };

// Professional development (Myri, 1–2 Dec 2026). Staff screen, English only.
// Admin adds workshops (online course, webinar, in-school workshop, reading, peer observation),
// chooses who it is for and how it is shared: Personal, Shared with staff (everyone sees each
// other's reflections) or Team project (one shared plan). Optional questions and certificate.
// Staff can log training they found themselves; Ms Myriam approves it.
// Hours per staff member are kept for accreditation.

export const KINDS = [
  { id: "online_course", label: "Online course" },
  { id: "webinar", label: "Webinar" },
  { id: "in_school", label: "In-school workshop" },
  { id: "reading", label: "Reading" },
  { id: "peer_observation", label: "Peer observation" },
  { id: "other", label: "Other" }
];
const KIND = Object.fromEntries(KINDS.map((k) => [k.id, k.label]));
const SHARING = {
  personal: { label: "Personal", tone: "neutral", hint: "Only the staff member and the office see the work" },
  shared: { label: "Shared with staff", tone: "info", hint: "Everyone on it sees each other's reflections and answers" },
  team: { label: "Team project", tone: "brand", hint: "The group writes one shared plan together" }
};
const STATUS = {
  not_started: { label: "To do", tone: "warn" },
  started: { label: "In progress", tone: "info" },
  done: { label: "Done", tone: "ok" }
};
const AUDIENCE = [["all", "All staff"], ["teachers", "Teachers"], ["assistants", "Assistants"], ["people", "Choose people"]];

const wrap = { padding: "16px 16px 90px", maxWidth: 820, margin: "0 auto" };
const card = { ...cardToken, marginBottom: 12 };
const heading = { margin: "0 0 12px", fontSize: 18, fontWeight: 600 };
const small = { fontSize: 13, color: COLORS.muted, margin: 0 };
const row = { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" };
const stepLabel = { margin: "0 0 8px", fontSize: 12, fontWeight: 700, color: COLORS.brand, letterSpacing: "0.06em" };
const Pill = ({ tone, children }) => <span style={pill(tone)}>{children}</span>;

const fmtDay = (s) => (s ? new Date(String(s).slice(0, 10) + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "");
const today = () => new Date().toISOString().slice(0, 10);
const hoursText = (h) => `${Number(h || 0).toLocaleString("en-US", { maximumFractionDigits: 1 })} h`;
async function openFile(path) {
  try { window.open(await getAttachmentUrl(path), "_blank", "noopener"); }
  catch (e) { alert("Couldn't open the file: " + e.message); }
}
const safeLink = (l) => (/^https?:\/\//i.test(l || "") ? l : l ? `https://${l}` : null);

export default function ProfessionalDevelopmentTab({ profile }) {
  const role = profile?.role;
  if (role === "admin") return <OfficeView canEdit profile={profile} />;
  if (role === "accountant" || role === "viewer") return <OfficeView canEdit={false} />;
  if (role === "teacher" || role === "learning_assistant") return <StaffView profile={profile} />;
  return null;
}

// ======================= Staff =======================

function StaffView({ profile }) {
  const [section, setSection] = useState(() => { const s = pending.pdSection; pending.pdSection = null; return s || "mine"; });
  const [items, setItems] = useState([]);
  const [hours, setHours] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [logging, setLogging] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hasAppraisal, setHasAppraisal] = useState(false);

  async function load() {
    setError("");
    const [p, h, a] = await Promise.all([
      supabase.from("pd_participants").select("*, workshop:pd_workshops(*)").eq("staff_id", profile.id),
      supabase.rpc("pd_hours"),
      supabase.rpc("appraisal_my_open")
    ]);
    if (p.error) setError(p.error.message);
    setItems((p.data || []).filter((x) => x.workshop && !x.workshop.archived));
    setHours((h.data || []).find((x) => x.staff_id === profile.id) || null);
    setHasAppraisal((a.data || []).length > 0);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  const open = items.find((x) => x.workshop_id === openId);
  if (open) return <WorkshopStaff item={open} profile={profile} onBack={() => { setOpenId(null); load(); }} />;
  if (logging) return <LogOwnForm profile={profile} onDone={() => { setLogging(false); load(); }} />;

  const assigned = items.filter((x) => !x.workshop.self_logged);
  const todo = assigned.filter((x) => x.status !== "done").sort((a, b) => String(a.workshop.due_date || "9").localeCompare(String(b.workshop.due_date || "9")));
  const done = items.filter((x) => x.status === "done").sort((a, b) => String(b.done_at).localeCompare(String(a.done_at)));
  const next = todo.find((x) => x.workshop.due_date);
  const list = section === "mine" ? todo : section === "done" ? done : [];

  return (
    <div style={wrap}>
      <h2 style={heading}>Professional development</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginBottom: 12 }}>
        <Tile k="Hours this year" v={hours ? Number(hours.hours).toLocaleString("en-US", { maximumFractionDigits: 1 }) : "0"} />
        <Tile k="Completed" v={`${assigned.filter((x) => x.status === "done").length} of ${assigned.length}`} />
        <Tile k="Next due" v={next ? fmtDay(next.workshop.due_date) : "—"} />
      </div>
      <div style={{ ...row, marginBottom: 12 }}>
        <button style={section === "mine" ? chipOn : chip} onClick={() => setSection("mine")}>To do ({todo.length})</button>
        <button style={section === "done" ? chipOn : chip} onClick={() => setSection("done")}>Completed</button>
        <button style={section === "appraisal" ? chipOn : chip} onClick={() => setSection("appraisal")}>
          My appraisal{hasAppraisal ? " •" : ""}
        </button>
      </div>
      {section === "appraisal" ? <MyAppraisal /> : loading ? <p style={small}>Loading…</p> : error ? <p style={{ ...card, color: COLORS.bad }}>{error}</p> : (
        <>
          {list.length === 0 && <p style={card}>{section === "mine" ? "Nothing to do right now." : "Nothing completed yet."}</p>}
          {list.map((x) => <WorkshopCard key={x.workshop_id} item={x} onOpen={() => setOpenId(x.workshop_id)} />)}
          <button onClick={() => setLogging(true)}
            style={{ ...ghostBtn, width: "100%", minHeight: 48, border: `1px dashed ${COLORS.brand}`, color: COLORS.brand, fontSize: 15 }}>
            + Log training I did myself
          </button>
        </>
      )}
    </div>
  );
}

function Tile({ k, v }) {
  return (
    <div style={{ background: COLORS.tint, borderRadius: 12, padding: 10 }}>
      <p style={{ margin: 0, fontSize: 12, color: COLORS.muted }}>{k}</p>
      <p style={{ margin: "2px 0 0", fontSize: 17, fontWeight: 700, color: COLORS.brand }}>{v}</p>
    </div>
  );
}

function WorkshopCard({ item, onOpen }) {
  const w = item.workshop;
  const st = w.self_logged
    ? (w.approval === "approved" ? { label: "Approved", tone: "ok" } : w.approval === "declined" ? { label: "Not approved", tone: "bad" } : { label: "Waiting for approval", tone: "warn" })
    : STATUS[item.status];
  const overdue = item.status !== "done" && w.due_date && w.due_date < today();
  return (
    <button onClick={onOpen} style={{ ...card, width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit", display: "flex", flexDirection: "column", gap: 6 }}>
      <span style={{ ...row, justifyContent: "space-between", width: "100%" }}>
        <Pill tone={w.self_logged ? "neutral" : SHARING[w.sharing].tone}>{w.self_logged ? "Logged by me" : SHARING[w.sharing].label}</Pill>
        <Pill tone={overdue ? "bad" : st.tone}>{overdue ? "Overdue" : st.label}</Pill>
      </span>
      <span style={{ fontSize: 16, fontWeight: 600, color: COLORS.ink }}>{w.title}</span>
      <span style={small}>{[KIND[w.kind], w.hours ? hoursText(w.hours) : null, w.due_date && item.status !== "done" ? `Due ${fmtDay(w.due_date)}` : null].filter(Boolean).join(" · ")}</span>
    </button>
  );
}

function WorkshopStaff({ item, profile, onBack }) {
  const w = item.workshop;
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [reflection, setReflection] = useState(item.reflection || "");
  const [team, setTeam] = useState("");
  const [teamInfo, setTeamInfo] = useState(null);
  const [others, setOthers] = useState([]);
  const [names, setNames] = useState({});
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [course, setCourse] = useState(null);
  const done = item.status === "done";
  // A BrightSteps course hosted on the Hub (/pd/<name>.html) saves its own progress (public/pd/sync.js).
  const courseName = (/\/pd\/([a-z0-9-]+)\.html/i.exec(w.link || "") || [])[1]?.toLowerCase() || null;

  useEffect(() => {
    if (!courseName) return;
    supabase.from("pd_course_progress").select("state, updated_at").eq("course", courseName).eq("staff_id", profile.id).maybeSingle()
      .then(({ data }) => setCourse(data || null));
  }, [courseName, profile.id]);
  const open = w.sharing === "shared" || w.sharing === "team";

  useEffect(() => {
    (async () => {
      const [q, a, n] = await Promise.all([
        supabase.from("pd_questions").select("*").eq("workshop_id", w.id).order("position"),
        supabase.from("pd_answers").select("*"),
        supabase.rpc("pd_staff_names")
      ]);
      const qs = q.data || [];
      setQuestions(qs);
      const ids = new Set(qs.map((x) => x.id));
      const mine = {};
      (a.data || []).filter((x) => ids.has(x.question_id) && x.staff_id === profile.id).forEach((x) => { mine[x.question_id] = x.answer || ""; });
      setAnswers(mine);
      setNames(Object.fromEntries((n.data || []).map((x) => [x.id, x.name])));
      if (open) {
        const o = await supabase.from("pd_participants").select("*").eq("workshop_id", w.id).neq("staff_id", profile.id);
        const otherAnswers = (a.data || []).filter((x) => ids.has(x.question_id) && x.staff_id !== profile.id);
        setOthers((o.data || []).map((p) => ({ ...p, answers: otherAnswers.filter((x) => x.staff_id === p.staff_id) })));
      }
      if (w.sharing === "team") {
        const t = await supabase.from("pd_team_notes").select("*").eq("workshop_id", w.id).maybeSingle();
        setTeam(t.data?.body || "");
        setTeamInfo(t.data || null);
      }
    })();
  }, [w.id]);

  async function save(status) {
    setSaving(true);
    try {
      let cert = null;
      if (file) cert = await uploadAttachment(file, `pd-cert/${profile.id}`);
      for (const q of questions) {
        const v = answers[q.id];
        if (v === undefined) continue;
        const { error } = await supabase.from("pd_answers").upsert({ question_id: q.id, staff_id: profile.id, answer: v, updated_at: new Date().toISOString() });
        if (error) throw error;
      }
      if (w.sharing === "team") {
        const { error } = await supabase.rpc("pd_save_team_note", { p_workshop: w.id, p_body: team });
        if (error) throw error;
      }
      if (status === "done" && questions.some((q) => !(answers[q.id] || "").trim())) throw new Error("Please answer every question first.");
      if (status === "done" && w.sharing === "team" && !team.trim()) throw new Error("Please write the team plan first.");
      const { error } = await supabase.rpc("pd_save_progress", {
        p_workshop: w.id, p_status: status, p_reflection: reflection,
        p_cert_path: cert?.path || null, p_cert_name: cert?.name || null
      });
      if (error) throw error;
      onBack();
    } catch (e) {
      alert(e.message || String(e));
    } finally {
      setSaving(false);
    }
  }

  const link = safeLink(w.link);
  let step = 0;
  return (
    <div style={wrap}>
      <button style={{ ...ghostBtn, marginBottom: 12 }} onClick={onBack}>‹ Professional development</button>
      <h2 style={{ ...heading, marginBottom: 4 }}>{w.title}</h2>
      <p style={{ ...small, marginBottom: 12 }}>{[KIND[w.kind], w.provider, w.hours ? hoursText(w.hours) : null, w.due_date ? `Due ${fmtDay(w.due_date)}` : null].filter(Boolean).join(" · ")}</p>
      {!w.self_logged && (
        <p style={{ ...card, background: COLORS.infoBg, color: "#124A80", border: "none", boxShadow: "none", fontSize: 13, lineHeight: 1.5 }}>
          <strong>{SHARING[w.sharing].label}.</strong> {w.sharing === "personal" ? "Only you and the office see your work." : w.sharing === "shared" ? "Your reflection and answers are visible to the other staff on this workshop, so everyone can learn from each other." : "Your team writes one shared plan together."}
        </p>
      )}

      <section style={card}>
        <p style={stepLabel}>STEP {++step} · DO THE WORKSHOP</p>
        {w.note && <p style={{ margin: "0 0 10px", fontSize: 14, lineHeight: 1.5 }}>Note from Ms Myriam: {w.note}</p>}
        {link ? <a href={link} target="_blank" rel="noopener noreferrer" style={{ ...primaryBtn, display: "block", textAlign: "center", textDecoration: "none", padding: "12px 16px" }}>Open the {w.kind === "reading" ? "reading" : "course"}</a>
          : <p style={small}>No link. Follow Ms Myriam's instructions.</p>}
        {courseName && (
          <p style={{ ...small, marginTop: 8 }}>
            {course
              ? `Your progress: ${(course.state?.done || []).length} of ${course.state?._total || "?"} modules read · last saved ${fmtDay(course.updated_at)}. The course opens where you left off, on any device.`
              : "Your progress in the course is saved to your Hub account, so you can stop and continue later on any device."}
          </p>
        )}
        {item.status === "not_started" && <button style={{ ...ghostBtn, marginTop: 10 }} disabled={saving} onClick={() => save("started")}>I've started</button>}
      </section>

      {(w.certificate_required || item.certificate_path) && (
        <section style={card}>
          <p style={stepLabel}>STEP {++step} · CERTIFICATE</p>
          {item.certificate_path && (
            <p style={{ margin: "0 0 8px", fontSize: 14 }}>
              <button style={{ ...ghostBtn, minHeight: 36 }} onClick={() => openFile(item.certificate_path)}>Open {item.certificate_name || "certificate"}</button>
            </p>
          )}
          {!done && (
            <>
              <label style={{ ...label, marginTop: 0 }} htmlFor="pd-cert">{item.certificate_path ? "Replace the certificate" : "Upload your certificate (photo or PDF)"}</label>
              <input id="pd-cert" type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} style={{ ...input, padding: 10 }} />
            </>
          )}
        </section>
      )}

      {questions.length > 0 && (
        <section style={card}>
          <p style={stepLabel}>STEP {++step} · CHECK YOUR UNDERSTANDING</p>
          {questions.map((q, i) => (
            <div key={q.id} style={{ marginBottom: 14 }}>
              <p style={{ margin: "0 0 6px", fontSize: 14, fontWeight: 600 }}>{i + 1}. {q.prompt}</p>
              {q.options && q.options.length ? q.options.map((o) => (
                <label key={o} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14, border: `1px solid ${answers[q.id] === o ? COLORS.brand : COLORS.line}`, background: answers[q.id] === o ? COLORS.tint : "#fff", borderRadius: 10, padding: 10, marginBottom: 6, cursor: done ? "default" : "pointer" }}>
                  <input type="radio" name={`q-${q.id}`} disabled={done} checked={answers[q.id] === o} onChange={() => setAnswers({ ...answers, [q.id]: o })} /> {o}
                </label>
              )) : (
                <textarea aria-label={`Answer to question ${i + 1}`} rows={3} disabled={done} value={answers[q.id] || ""} onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })} style={{ ...input, resize: "vertical" }} />
              )}
            </div>
          ))}
        </section>
      )}

      {w.sharing === "team" ? (
        <section style={card}>
          <p style={stepLabel}>STEP {++step} · TEAM PLAN</p>
          <label htmlFor="pd-team" style={{ display: "block", fontSize: 14, fontWeight: 600, marginBottom: 6 }}>What will your team do differently? Who does what, and by when?</label>
          <textarea id="pd-team" rows={7} value={team} onChange={(e) => setTeam(e.target.value)} style={{ ...input, resize: "vertical" }} />
          {teamInfo?.updated_by && <p style={{ ...small, fontSize: 12, marginTop: 6 }}>Last edited by {names[teamInfo.updated_by] || "a colleague"} · {fmtDay(teamInfo.updated_at)}</p>}
          <label htmlFor="pd-refl" style={{ ...label }}>My own reflection (optional)</label>
          <textarea id="pd-refl" rows={3} disabled={done} value={reflection} onChange={(e) => setReflection(e.target.value)} style={{ ...input, resize: "vertical" }} />
        </section>
      ) : (
        <section style={card}>
          <p style={stepLabel}>STEP {++step} · REFLECTION</p>
          <label htmlFor="pd-refl" style={{ display: "block", fontSize: 14, fontWeight: 600, marginBottom: 6 }}>What will you change in your classroom?</label>
          <textarea id="pd-refl" rows={5} disabled={done} value={reflection} onChange={(e) => setReflection(e.target.value)} style={{ ...input, resize: "vertical" }} />
        </section>
      )}

      {!done ? (
        <div style={{ ...row, marginBottom: 16 }}>
          <button style={{ ...primaryBtn, background: COLORS.ok }} disabled={saving} onClick={() => save("done")}>{saving ? "Saving…" : "Mark as done"}</button>
          <button style={ghostBtn} disabled={saving} onClick={() => save(item.status === "not_started" ? "started" : item.status)}>Save for later</button>
        </div>
      ) : (
        <div style={{ ...row, marginBottom: 16 }}>
          <Pill tone="ok">Done {fmtDay(item.done_at)}</Pill>
          {w.sharing === "team" && <button style={ghostBtn} disabled={saving} onClick={() => save("done")}>Save team plan</button>}
        </div>
      )}

      {open && (
        <section>
          <p style={{ margin: "6px 0 10px", fontSize: 16, fontWeight: 700 }}>{w.sharing === "team" ? "Your team" : "What colleagues learned"}</p>
          {others.length === 0 && <p style={small}>No one else is on this workshop yet.</p>}
          {others.map((o) => (
            <div key={o.staff_id} style={{ background: COLORS.surface2, borderRadius: 14, padding: 12, marginBottom: 8 }}>
              <p style={{ ...row, margin: "0 0 4px", fontSize: 13, fontWeight: 600, justifyContent: "space-between" }}>
                <span>{names[o.staff_id] || "Colleague"}</span>
                <Pill tone={STATUS[o.status].tone}>{STATUS[o.status].label}</Pill>
              </p>
              {o.reflection
                ? <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{o.reflection}</p>
                : <p style={{ ...small, fontSize: 13 }}>No reflection yet.</p>}
              {o.answers.length > 0 && questions.filter((q) => !q.options?.length).map((q) => {
                const a = o.answers.find((x) => x.question_id === q.id);
                return a?.answer ? <p key={q.id} style={{ margin: "6px 0 0", fontSize: 13, lineHeight: 1.45 }}><span style={{ color: COLORS.muted }}>{q.prompt}</span><br />{a.answer}</p> : null;
              })}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

function LogOwnForm({ profile, onDone }) {
  const [f, setF] = useState({ title: "", kind: "online_course", provider: "", link: "", hours: "", date: today(), reflection: "" });
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function save() {
    if (!f.title.trim()) { alert("Write the title of the training."); return; }
    if (!(Number(f.hours) > 0)) { alert("How many hours was it?"); return; }
    if (!f.reflection.trim()) { alert("Write what you will change in your classroom."); return; }
    setSaving(true);
    try {
      let cert = null;
      if (file) cert = await uploadAttachment(file, `pd-cert/${profile.id}`);
      const { error } = await supabase.rpc("pd_log_own", { p: { ...f, cert_path: cert?.path || null, cert_name: cert?.name || null } });
      if (error) throw error;
      alert("Sent to Ms Myriam for approval.");
      onDone();
    } catch (e) {
      alert(e.message || String(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={wrap}>
      <button style={{ ...ghostBtn, marginBottom: 12 }} onClick={onDone}>‹ Professional development</button>
      <h2 style={heading}>Log training I did myself</h2>
      <section style={card}>
        <label style={{ ...label, marginTop: 0 }} htmlFor="lo-title">Title</label>
        <input id="lo-title" value={f.title} onChange={set("title")} style={input} />
        <label style={label} htmlFor="lo-kind">Type</label>
        <select id="lo-kind" value={f.kind} onChange={set("kind")} style={input}>{KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select>
        <label style={label} htmlFor="lo-prov">Provider (optional)</label>
        <input id="lo-prov" value={f.provider} onChange={set("provider")} style={input} />
        <label style={label} htmlFor="lo-link">Link (optional)</label>
        <input id="lo-link" value={f.link} onChange={set("link")} style={input} inputMode="url" />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
          <div><label style={label} htmlFor="lo-h">Hours</label><input id="lo-h" type="number" min="0.5" step="0.5" value={f.hours} onChange={set("hours")} style={input} /></div>
          <div><label style={label} htmlFor="lo-d">Date finished</label><input id="lo-d" type="date" value={f.date} max={today()} onChange={set("date")} style={input} /></div>
        </div>
        <label style={label} htmlFor="lo-refl">What will you change in your classroom?</label>
        <textarea id="lo-refl" rows={4} value={f.reflection} onChange={set("reflection")} style={{ ...input, resize: "vertical" }} />
        <label style={label} htmlFor="lo-cert">Certificate (optional, photo or PDF)</label>
        <input id="lo-cert" type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} style={{ ...input, padding: 10 }} />
      </section>
      <button style={primaryBtn} disabled={saving} onClick={save}>{saving ? "Sending…" : "Send for approval"}</button>
    </div>
  );
}

// ======================= Office (admin edits; accountant and viewer read) =======================

function OfficeView({ canEdit, profile }) {
  const [section, setSection] = useState("workshops");
  const [workshops, setWorkshops] = useState([]);
  const [parts, setParts] = useState([]);
  const [names, setNames] = useState([]);
  const [hours, setHours] = useState([]);
  const [editing, setEditing] = useState(null); // workshop object or {} for new
  const [openId, setOpenId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    const [w, p, n, h] = await Promise.all([
      supabase.from("pd_workshops").select("*").order("created_at", { ascending: false }),
      supabase.from("pd_participants").select("*"),
      supabase.rpc("pd_staff_names"),
      supabase.rpc("pd_hours")
    ]);
    const err = w.error || p.error || n.error || h.error;
    if (err) setError(err.message);
    setWorkshops(w.data || []);
    setParts(p.data || []);
    setNames(n.data || []);
    setHours(h.data || []);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  const nameOf = Object.fromEntries(names.map((x) => [x.id, x.name]));
  if (editing) return <WorkshopForm workshop={editing} names={names} parts={parts} onDone={() => { setEditing(null); load(); }} />;
  const open = workshops.find((w) => w.id === openId);
  if (open) return <WorkshopOffice w={open} parts={parts.filter((p) => p.workshop_id === open.id)} nameOf={nameOf} canEdit={canEdit}
    onEdit={() => { setOpenId(null); setEditing(open); }} onBack={() => { setOpenId(null); load(); }} />;

  const assigned = workshops.filter((w) => !w.self_logged && !w.archived);
  const pending = workshops.filter((w) => w.self_logged && w.approval === "pending");
  const logged = workshops.filter((w) => w.self_logged && w.approval !== "pending");

  function exportCsv() {
    const lines = [["Staff member", "Role", "Hours", "Completed"].join(",")]
      .concat(hours.map((h) => [`"${h.name}"`, h.role === "learning_assistant" ? "Learning assistant" : "Teacher", h.hours, h.done].join(",")));
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "professional-development-hours-2026-2027.csv";
    a.click();
  }

  return (
    <div style={wrap}>
      <h2 style={heading}>Professional development</h2>
      <div style={{ ...row, marginBottom: 12 }}>
        <button style={section === "workshops" ? chipOn : chip} onClick={() => setSection("workshops")}>Workshops</button>
        <button style={section === "progress" ? chipOn : chip} onClick={() => setSection("progress")}>Hours per staff</button>
        <button style={section === "approve" ? chipOn : chip} onClick={() => setSection("approve")}>To approve{pending.length ? ` (${pending.length})` : ""}</button>
        {canEdit && <button style={section === "deadlines" ? chipOn : chip} onClick={() => setSection("deadlines")}>Deadlines</button>}
      </div>
      {section === "deadlines" && canEdit && <StaffDeadlinesCard profile={profile} only="pd" />}
      {loading ? <p style={small}>Loading…</p> : error ? <p style={{ ...card, color: COLORS.bad }}>{error}</p> : (
        <>
          {section === "workshops" && (
            <>
              {canEdit && <button style={{ ...primaryBtn, width: "100%", minHeight: 48, marginBottom: 12 }} onClick={() => setEditing({})}>+ Add a workshop</button>}
              {assigned.length === 0 && <p style={card}>No workshops yet.</p>}
              {assigned.map((w) => {
                const ps = parts.filter((p) => p.workshop_id === w.id);
                const d = ps.filter((p) => p.status === "done").length;
                const overdue = w.due_date && w.due_date < today() && d < ps.length;
                return (
                  <button key={w.id} onClick={() => setOpenId(w.id)} style={{ ...card, width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit", display: "flex", flexDirection: "column", gap: 6 }}>
                    <span style={{ ...row, justifyContent: "space-between", width: "100%" }}>
                      <Pill tone={SHARING[w.sharing].tone}>{SHARING[w.sharing].label}</Pill>
                      <Pill tone={d === ps.length && ps.length ? "ok" : overdue ? "bad" : "neutral"}>{d} of {ps.length} done</Pill>
                    </span>
                    <span style={{ fontSize: 16, fontWeight: 600, color: COLORS.ink }}>{w.title}</span>
                    <span style={small}>{[KIND[w.kind], w.hours ? hoursText(w.hours) : null, w.due_date ? `Due ${fmtDay(w.due_date)}` : null].filter(Boolean).join(" · ")}</span>
                    <span style={{ height: 6, background: COLORS.neutralBg, borderRadius: 99, overflow: "hidden" }}>
                      <span style={{ display: "block", height: 6, width: `${ps.length ? (d / ps.length) * 100 : 0}%`, background: COLORS.ok }} />
                    </span>
                  </button>
                );
              })}
            </>
          )}

          {section === "progress" && (
            <section style={card}>
              <div style={{ ...row, justifyContent: "space-between", marginBottom: 8 }}>
                <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>2026–2027 · completed and approved training</p>
                <button style={{ ...ghostBtn, minHeight: 36 }} onClick={exportCsv}>Export for accreditation</button>
              </div>
              {hours.map((h) => (
                <div key={h.staff_id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "9px 0", borderTop: `1px solid ${COLORS.line}`, fontSize: 14 }}>
                  <span>{h.name} <span style={{ color: COLORS.muted, fontSize: 12 }}>{h.role === "learning_assistant" ? "Assistant" : ""}</span></span>
                  <span><strong>{hoursText(h.hours)}</strong> <span style={{ color: COLORS.muted, fontSize: 12 }}>· {h.done} done{h.assigned ? ` of ${h.assigned} assigned` : ""}</span></span>
                </div>
              ))}
            </section>
          )}

          {section === "approve" && (
            <>
              {pending.length === 0 && <p style={card}>Nothing to approve.</p>}
              {pending.map((w) => <LoggedCard key={w.id} w={w} p={parts.find((p) => p.workshop_id === w.id)} nameOf={nameOf} canEdit={canEdit} onChanged={load} />)}
              {logged.length > 0 && <p style={{ margin: "16px 0 8px", fontSize: 14, fontWeight: 600 }}>Already decided</p>}
              {logged.map((w) => <LoggedCard key={w.id} w={w} p={parts.find((p) => p.workshop_id === w.id)} nameOf={nameOf} canEdit={false} onChanged={load} />)}
            </>
          )}
        </>
      )}
    </div>
  );
}

function LoggedCard({ w, p, nameOf, canEdit, onChanged }) {
  async function decide(approval) {
    const { error } = await supabase.rpc("pd_decide", { p_workshop: w.id, p_approval: approval });
    if (error) { alert(error.message); return; }
    onChanged();
  }
  return (
    <section style={card}>
      <p style={{ ...row, margin: "0 0 4px", justifyContent: "space-between" }}>
        <strong style={{ fontSize: 15 }}>{p ? nameOf[p.staff_id] : "Staff member"}</strong>
        <Pill tone={w.approval === "approved" ? "ok" : w.approval === "declined" ? "bad" : "warn"}>{w.approval === "approved" ? "Approved" : w.approval === "declined" ? "Not approved" : "To approve"}</Pill>
      </p>
      <p style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 600 }}>{w.title}</p>
      <p style={small}>{[KIND[w.kind], w.provider, hoursText(w.hours), w.due_date ? `Finished ${fmtDay(w.due_date)}` : null].filter(Boolean).join(" · ")}</p>
      {safeLink(w.link) && <p style={{ margin: "6px 0 0", fontSize: 13 }}><a href={safeLink(w.link)} target="_blank" rel="noopener noreferrer">Open the link</a></p>}
      {p?.reflection && <p style={{ margin: "8px 0 0", fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap", background: COLORS.surface2, borderRadius: 10, padding: 10 }}>{p.reflection}</p>}
      <div style={{ ...row, marginTop: 10 }}>
        {p?.certificate_path && <button style={{ ...ghostBtn, minHeight: 36 }} onClick={() => openFile(p.certificate_path)}>Open certificate</button>}
        {canEdit && <button style={{ ...primaryBtn, background: COLORS.ok }} onClick={() => decide("approved")}>Approve</button>}
        {canEdit && <button style={ghostBtn} onClick={() => decide("declined")}>Don't approve</button>}
      </div>
    </section>
  );
}

function WorkshopOffice({ w, parts, nameOf, canEdit, onEdit, onBack }) {
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState([]);
  const [team, setTeam] = useState(null);
  const [openStaff, setOpenStaff] = useState(null);

  useEffect(() => {
    (async () => {
      const q = await supabase.from("pd_questions").select("*").eq("workshop_id", w.id).order("position");
      setQuestions(q.data || []);
      const ids = (q.data || []).map((x) => x.id);
      if (ids.length) {
        const a = await supabase.from("pd_answers").select("*").in("question_id", ids);
        setAnswers(a.data || []);
      }
      if (w.sharing === "team") {
        const t = await supabase.from("pd_team_notes").select("*").eq("workshop_id", w.id).maybeSingle();
        setTeam(t.data || null);
      }
    })();
  }, [w.id]);

  async function archive() {
    if (!window.confirm("Remove this workshop from the lists? Hours already completed are kept.")) return;
    const { error } = await supabase.from("pd_workshops").update({ archived: true }).eq("id", w.id);
    if (error) alert(error.message); else onBack();
  }
  async function remind() {
    const { data, error } = await supabase.rpc("pd_remind", { p_workshop: w.id });
    if (error) { alert(error.message); return; }
    alert(data ? `Reminder sent to ${data} staff member${data === 1 ? "" : "s"}.` : "Everyone has finished.");
  }

  const sorted = [...parts].sort((a, b) => (nameOf[a.staff_id] || "").localeCompare(nameOf[b.staff_id] || ""));
  return (
    <div style={wrap}>
      <button style={{ ...ghostBtn, marginBottom: 12 }} onClick={onBack}>‹ Workshops</button>
      <h2 style={{ ...heading, marginBottom: 4 }}>{w.title}</h2>
      <p style={{ ...small, marginBottom: 8 }}>{[KIND[w.kind], w.provider, w.hours ? hoursText(w.hours) : null, w.due_date ? `Due ${fmtDay(w.due_date)}` : null].filter(Boolean).join(" · ")}</p>
      <div style={{ ...row, marginBottom: 12 }}>
        <Pill tone={SHARING[w.sharing].tone}>{SHARING[w.sharing].label}</Pill>
        {w.certificate_required && <Pill tone="neutral">Certificate required</Pill>}
        {questions.length > 0 && <Pill tone="neutral">{questions.length} question{questions.length === 1 ? "" : "s"}</Pill>}
      </div>
      {canEdit && (
        <div style={{ ...row, marginBottom: 12 }}>
          <button style={primaryBtn} onClick={onEdit}>Edit</button>
          <button style={ghostBtn} onClick={remind}>Remind those not done</button>
          <button style={ghostBtn} onClick={archive}>Remove</button>
        </div>
      )}
      {w.sharing === "team" && (
        <section style={card}>
          <p style={{ margin: "0 0 6px", fontSize: 14, fontWeight: 600 }}>Team plan</p>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{team?.body || "Not written yet."}</p>
        </section>
      )}
      {sorted.map((p) => {
        const st = STATUS[p.status];
        const mine = answers.filter((a) => a.staff_id === p.staff_id);
        const isOpen = openStaff === p.staff_id;
        return (
          <section key={p.staff_id} style={card}>
            <button onClick={() => setOpenStaff(isOpen ? null : p.staff_id)} style={{ all: "unset", cursor: "pointer", display: "flex", justifyContent: "space-between", width: "100%", gap: 8, alignItems: "center" }}>
              <strong style={{ fontSize: 15 }}>{nameOf[p.staff_id] || "Staff member"}</strong>
              <span style={row}>{p.certificate_path && <Pill tone="neutral">Certificate</Pill>}<Pill tone={st.tone}>{st.label}{p.done_at ? ` · ${fmtDay(p.done_at)}` : ""}</Pill></span>
            </button>
            {isOpen && (
              <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                {p.reflection ? <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap" }}><span style={{ color: COLORS.muted }}>Reflection</span><br />{p.reflection}</p> : <p style={small}>No reflection yet.</p>}
                {questions.map((q, i) => {
                  const a = mine.find((x) => x.question_id === q.id);
                  return <p key={q.id} style={{ margin: 0, fontSize: 14, lineHeight: 1.45 }}><span style={{ color: COLORS.muted }}>{i + 1}. {q.prompt}</span><br />{a?.answer || "—"}</p>;
                })}
                {p.certificate_path && <button style={{ ...ghostBtn, minHeight: 36, alignSelf: "flex-start" }} onClick={() => openFile(p.certificate_path)}>Open certificate</button>}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function WorkshopForm({ workshop, names, parts, onDone }) {
  const isNew = !workshop.id;
  const current = parts.filter((p) => p.workshop_id === workshop.id).map((p) => p.staff_id);
  const [f, setF] = useState({
    title: workshop.title || "", kind: workshop.kind || "online_course", provider: workshop.provider || "", link: workshop.link || "",
    hours: workshop.hours ?? "", due_date: workshop.due_date || "", note: workshop.note || "",
    audience: workshop.audience || "all", sharing: workshop.sharing || "shared", certificate_required: !!workshop.certificate_required,
    people: workshop.audience === "people" ? current : []
  });
  const [questions, setQuestions] = useState([]);
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const staff = names.filter((n) => n.role === "teacher" || n.role === "learning_assistant");

  useEffect(() => {
    if (isNew) return;
    supabase.from("pd_questions").select("*").eq("workshop_id", workshop.id).order("position").then(({ data }) =>
      setQuestions((data || []).map((q) => ({ id: q.id, prompt: q.prompt, choice: !!(q.options && q.options.length), options: (q.options || []).join("\n") }))));
  }, [workshop.id]);

  async function save() {
    if (!f.title.trim()) { alert("Write a title."); return; }
    if (f.audience === "people" && f.people.length === 0) { alert("Choose at least one person."); return; }
    if (f.sharing === "team" && f.audience !== "people" && !window.confirm("A team project for everyone means all staff write one plan together. Continue?")) return;
    setSaving(true);
    const payload = {
      ...f, id: workshop.id || null, hours: String(f.hours || 0),
      questions: questions.map((q) => ({ id: q.id || null, prompt: q.prompt, options: q.choice ? q.options.split("\n").map((s) => s.trim()).filter(Boolean) : null }))
    };
    const { error } = await supabase.rpc("pd_save_workshop", { p: payload });
    setSaving(false);
    if (error) { alert(error.message); return; }
    onDone();
  }

  return (
    <div style={wrap}>
      <button style={{ ...ghostBtn, marginBottom: 12 }} onClick={onDone}>‹ Workshops</button>
      <h2 style={heading}>{isNew ? "Add a workshop" : "Edit workshop"}</h2>
      <section style={card}>
        <label style={{ ...label, marginTop: 0 }} htmlFor="wf-title">Title</label>
        <input id="wf-title" value={f.title} onChange={set("title")} style={input} />
        <label style={label} htmlFor="wf-kind">Type</label>
        <select id="wf-kind" value={f.kind} onChange={set("kind")} style={input}>{KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select>
        <label style={label} htmlFor="wf-prov">Provider (optional)</label>
        <input id="wf-prov" value={f.provider} onChange={set("provider")} style={input} />
        <label style={label} htmlFor="wf-link">Link (optional)</label>
        <input id="wf-link" value={f.link} onChange={set("link")} style={input} inputMode="url" placeholder="https://" />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
          <div><label style={label} htmlFor="wf-h">Hours</label><input id="wf-h" type="number" min="0" step="0.5" value={f.hours} onChange={set("hours")} style={input} /></div>
          <div><label style={label} htmlFor="wf-d">Due date</label><input id="wf-d" type="date" value={f.due_date} onChange={set("due_date")} style={input} /></div>
        </div>
        <label style={label} htmlFor="wf-note">Note for staff (optional)</label>
        <textarea id="wf-note" rows={2} value={f.note} onChange={set("note")} style={{ ...input, resize: "vertical" }} />
      </section>

      <section style={card}>
        <p style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 600 }}>Who is it for?</p>
        <div style={row}>
          {AUDIENCE.map(([id, l]) => <button key={id} style={f.audience === id ? chipOn : chip} onClick={() => setF({ ...f, audience: id })}>{l}</button>)}
        </div>
        {f.audience === "people" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 6, marginTop: 10 }}>
            {staff.map((s) => (
              <label key={s.id} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14, padding: "6px 4px" }}>
                <input type="checkbox" checked={f.people.includes(s.id)}
                  onChange={(e) => setF({ ...f, people: e.target.checked ? [...f.people, s.id] : f.people.filter((x) => x !== s.id) })} />
                {s.name}
              </label>
            ))}
          </div>
        )}
        {!isNew && <p style={{ ...small, fontSize: 12, marginTop: 8 }}>New people get a notice. People who have already started are never removed.</p>}

        <p style={{ margin: "16px 0 8px", fontSize: 14, fontWeight: 600 }}>How is it shared?</p>
        {Object.entries(SHARING).map(([id, s]) => (
          <label key={id} style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 14, border: `1px solid ${f.sharing === id ? COLORS.brand : COLORS.line}`, background: f.sharing === id ? COLORS.tint : "#fff", borderRadius: 10, padding: 10, marginBottom: 6, cursor: "pointer" }}>
            <input type="radio" name="wf-sharing" checked={f.sharing === id} onChange={() => setF({ ...f, sharing: id })} style={{ marginTop: 3 }} />
            <span><strong>{s.label}</strong><br /><span style={{ color: COLORS.muted, fontSize: 13 }}>{s.hint}</span></span>
          </label>
        ))}
        <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14, marginTop: 8 }}>
          <input type="checkbox" checked={f.certificate_required} onChange={(e) => setF({ ...f, certificate_required: e.target.checked })} /> Certificate required
        </label>
      </section>

      <section style={card}>
        <p style={{ margin: "0 0 4px", fontSize: 14, fontWeight: 600 }}>Questions to check understanding (optional)</p>
        <p style={{ ...small, marginBottom: 10 }}>A written answer, or multiple choice. You read the answers on the workshop page.</p>
        {questions.map((q, i) => (
          <div key={i} style={{ border: `1px solid ${COLORS.line}`, borderRadius: 10, padding: 10, marginBottom: 8 }}>
            <label style={{ ...label, marginTop: 0 }} htmlFor={`wq-${i}`}>Question {i + 1}</label>
            <input id={`wq-${i}`} value={q.prompt} onChange={(e) => setQuestions(questions.map((x, j) => (j === i ? { ...x, prompt: e.target.value } : x)))} style={input} />
            <div style={{ ...row, marginTop: 8 }}>
              <button style={!q.choice ? chipOn : chip} onClick={() => setQuestions(questions.map((x, j) => (j === i ? { ...x, choice: false } : x)))}>Written answer</button>
              <button style={q.choice ? chipOn : chip} onClick={() => setQuestions(questions.map((x, j) => (j === i ? { ...x, choice: true } : x)))}>Multiple choice</button>
              <button style={{ ...ghostBtn, minHeight: 36, marginLeft: "auto" }} onClick={() => setQuestions(questions.filter((_, j) => j !== i))}>Remove</button>
            </div>
            {q.choice && (
              <>
                <label style={label} htmlFor={`wo-${i}`}>Choices (one per line)</label>
                <textarea id={`wo-${i}`} rows={3} value={q.options} onChange={(e) => setQuestions(questions.map((x, j) => (j === i ? { ...x, options: e.target.value } : x)))} style={{ ...input, resize: "vertical" }} />
              </>
            )}
          </div>
        ))}
        <button style={ghostBtn} onClick={() => setQuestions([...questions, { prompt: "", choice: false, options: "" }])}>+ Add a question</button>
      </section>

      <button style={{ ...primaryBtn, width: "100%", minHeight: 48 }} disabled={saving} onClick={save}>
        {saving ? "Saving…" : isNew ? "Save and notify staff" : "Save changes"}
      </button>
    </div>
  );
}

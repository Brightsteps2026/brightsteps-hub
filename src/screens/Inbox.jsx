import { useState, useEffect, useMemo, useCallback } from "react";
import { ArrowLeft, Plus, Search, Users } from "lucide-react";
import { supabase } from "../lib/supabaseClient";
import { pending } from "../data/pending";
import { StudentMessages, useStaffPeople } from "./Messages";
import ClassMessage from "./ClassMessage";
import { useLanguage } from "../lib/i18n";
import { GRADES } from "../data/constants";

// Staff Messages inbox (Myri, 28 Nov 2026): every conversation in one list,
// newest first, instead of opening each student's profile. Tap a row to open
// the conversation. The database decides which conversations each person sees
// (public.my_message_threads, same rules as the messages themselves).
// Dec 2026: every staff member also has a private thread with the Director
// (thread "staff"): staff see "Ms Myriam · Director" at the top; the Director
// sees a "Staff · private" section and can start one from "New message".

const POLL_MS = 30 * 1000;
const THREAD_NAMES = { family: "Parents", student: "Student", office: "Office", director: "Director", staff: "Staff", transport: "Transport" };
const DIRECTOR_ID = "c7938eac-08fb-4ac9-933d-0cb24d27082b";

const initials = (name) =>
  (name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");

function when(ts) {
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const days = (now - d) / 86400000;
  if (days < 6) return d.toLocaleDateString("en-GB", { weekday: "short" });
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function InboxTab({ data, profile }) {
  const role = profile?.role;
  const isDirector = profile?.id === DIRECTOR_ID;
  const canWrite = role === "admin" || role === "teacher";
  const onlyDirectorThread = role === "accountant"; // the accountant has no student conversations
  const people = useStaffPeople(isDirector);
  const personName = (id) => people.find((p) => p.id === id)?.name || "Staff member";
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(null); // { studentId, thread }
  const [picking, setPicking] = useState(false);
  const [classOpen, setClassOpen] = useState(false);
  // Dec 2026 (Myri): sort the inbox by grade level. "All" by default.
  const [gradeFilter, setGradeFilter] = useState("all");

  const load = useCallback(async () => {
    const { data: r, error: e } = await supabase.rpc("my_message_threads");
    if (e) setError("Messages couldn't be loaded."); else { setError(""); setRows(r || []); }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(() => { if (!document.hidden) load(); }, POLL_MS);
    const onVisible = () => { if (!document.hidden) load(); };
    window.addEventListener("bs-messages-changed", load);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      window.removeEventListener("bs-messages-changed", load);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  // The bell: open that student's conversation straight away.
  useEffect(() => {
    if (pending.messageStudentId) { setOpen({ studentId: pending.messageStudentId, thread: null }); pending.messageStudentId = null; }
    const onOpen = (e) => { pending.messageStudentId = null; setPicking(false); setOpen({ studentId: e.detail, thread: null }); };
    window.addEventListener("bs-open-thread", onOpen);
    return () => window.removeEventListener("bs-open-thread", onOpen);
  }, []);

  const students = data?.students || [];
  const byId = useMemo(() => Object.fromEntries(students.map((s) => [s.id, s])), [students]);
  const teacherGrades = role === "teacher" ? (profile.grades_assigned || []) : null;
  const myStudents = useMemo(
    () => students
      .filter((s) => !s.withdrawnOn && (!teacherGrades || teacherGrades.includes(s.grade)))
      .sort((a, b) => (a.name || "").localeCompare(b.name || "")),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [students, role, profile?.grades_assigned]
  );

  // Grades that have conversations, in school order, with their unread counts.
  const gradeChips = useMemo(() => {
    const unreadBy = {};
    const has = new Set();
    rows.forEach((r) => {
      const g = byId[r.student_id]?.grade;
      if (!g) return;
      has.add(g);
      unreadBy[g] = (unreadBy[g] || 0) + (r.unread || 0);
    });
    const order = (g) => { const i = GRADES.indexOf(g); return i < 0 ? 99 : i; };
    return [...has].sort((a, b) => order(a) - order(b) || a.localeCompare(b)).map((g) => ({ grade: g, unread: unreadBy[g] || 0 }));
  }, [rows, byId]);
  const activeGrade = gradeFilter !== "all" && gradeChips.some((c) => c.grade === gradeFilter) ? gradeFilter : "all";

  const list = rows
    .filter((r) => byId[r.student_id])
    .filter((r) => activeGrade === "all" || byId[r.student_id].grade === activeGrade)
    .filter((r) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (byId[r.student_id].name || "").toLowerCase().includes(q) || (r.last_author_name || "").toLowerCase().includes(q);
    })
    .sort((a, b) => new Date(b.last_at) - new Date(a.last_at));

  // Sorted for you (Myri, 28 Nov 2026), no filters to tap:
  // first the conversations where a family wrote last and you can answer,
  // then the rest by type.
  const canAnswer = (r) => role !== "learning_assistant" && (r.thread === "office" || r.thread === "director" ? isDirector : true);
  const waiting = list.filter((r) => (r.last_author_role === "parent" || r.last_author_role === "student") && canAnswer(r));
  const rest = list.filter((r) => !waiting.includes(r));
  const sections = [
    { key: "waiting", title: "Waiting for a reply", rows: waiting },
    { key: "director", title: "Director · private", rows: rest.filter((r) => r.thread === "director") },
    { key: "transport", title: "Transport", rows: rest.filter((r) => r.thread === "transport") },
    { key: "office", title: "School office", rows: rest.filter((r) => r.thread === "office") },
    { key: "family", title: "Parents and teachers", rows: rest.filter((r) => r.thread === "family") },
    { key: "student", title: "Students", rows: rest.filter((r) => r.thread === "student") }
  ].filter((sec) => sec.rows.length > 0);

  // Staff ↔ Director threads (not tied to a student).
  const staffRows = rows.filter((r) => r.thread === "staff").sort((a, b) => new Date(b.last_at) - new Date(a.last_at));
  const myDirectorRow = staffRows.find((r) => r.student_id === profile?.id) || null;
  const staffShown = staffRows.filter((r) => {
    const q = search.trim().toLowerCase();
    return !q || personName(r.student_id).toLowerCase().includes(q);
  });
  const staffUnread = staffRows.reduce((n, r) => n + (r.unread || 0), 0);
  const unreadTotal = rows.filter((r) => byId[r.student_id]).reduce((n, r) => n + (r.unread || 0), 0) + staffUnread;
  const isStaffOpen = open && !byId[open.studentId] && (open.thread === "staff"
    || (isDirector ? people.some((p) => p.id === open.studentId) || staffRows.some((r) => r.student_id === open.studentId)
                   : open.studentId === profile?.id));

  // ---- A staff member's private conversation with the Director ----
  if (isStaffOpen) {
    const who = isDirector ? personName(open.studentId) : "Ms Myriam · Director";
    return (
      <div className="bsf-screen">
        <button className="bsf-btn-ghost" onClick={() => { setOpen(null); load(); }} style={{ display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 12 }}>
          <ArrowLeft size={16} /> All messages
        </button>
        <section className="bsf-card">
          <p style={{ margin: "0 0 10px", fontSize: 18, fontWeight: 600 }}>{who}</p>
          <StudentMessages key={`staff:${open.studentId}`} kind="staff" student={{ id: open.studentId, name: isDirector ? personName(open.studentId) : (profile?.full_name || "you") }} />
        </section>
      </div>
    );
  }

  // ---- One conversation, full screen ----
  if (open && byId[open.studentId]) {
    const s = byId[open.studentId];
    return (
      <div className="bsf-screen">
        <button className="bsf-btn-ghost" onClick={() => { setOpen(null); load(); }} style={{ display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 12 }}>
          <ArrowLeft size={16} /> All messages
        </button>
        <section className="bsf-card">
          <p style={{ margin: "0 0 10px", fontSize: 18, fontWeight: 600 }}>
            {s.name}{s.grade ? <span className="bsf-muted" style={{ fontWeight: 400, fontSize: 14 }}> · {s.grade}</span> : null}
          </p>
          <StudentMessages key={`${s.id}:${open.thread || ""}`} student={s} data={data} initialThread={open.thread} />
        </section>
      </div>
    );
  }

  // ---- The list ----
  return (
    <div className="bsf-screen">
      <div className="bsf-hero">
        <p className="bsf-eyebrow">Messages</p>
        <h1>{unreadTotal > 0 ? `${unreadTotal} unread message${unreadTotal === 1 ? "" : "s"}` : "Your conversations"}</h1>
      </div>

      {!isDirector && (
        <section className="bsf-card" style={{ marginBottom: 14 }}>
          <p style={{ margin: "0 0 4px", fontSize: 12, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "#801524" }}>Director · private</p>
          <button
            onClick={() => setOpen({ studentId: profile?.id, thread: "staff" })}
            style={{ display: "flex", gap: 10, width: "100%", textAlign: "left", padding: "11px 2px", border: "none", background: "none", cursor: "pointer", fontFamily: "inherit", color: "var(--ink)" }}
          >
            <span style={{ width: 36, height: 36, borderRadius: "50%", background: myDirectorRow?.unread ? "#F5E4E6" : "#F4EFEF", color: "#801524", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 600, flex: "none" }}>MA</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <span style={{ fontSize: 14, fontWeight: myDirectorRow?.unread ? 700 : 500 }}>Ms Myriam · Director</span>
                {myDirectorRow && <span style={{ fontSize: 12, color: "#6B7578", whiteSpace: "nowrap" }}>{when(myDirectorRow.last_at)}</span>}
              </span>
              <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 13, color: myDirectorRow?.unread ? "var(--ink)" : "#6B7578", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {myDirectorRow ? myDirectorRow.last_body : "Write to Ms Myriam privately. Nobody else sees it."}
                </span>
                {myDirectorRow?.unread > 0 && (
                  <span style={{ background: "#801524", color: "#fff", borderRadius: 100, fontSize: 11, padding: "1px 7px", fontWeight: 600, flex: "none" }}>{myDirectorRow.unread}</span>
                )}
              </span>
            </span>
          </button>
        </section>
      )}

      {!onlyDirectorThread && (
      <section className="bsf-card">
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10 }}>
          <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 6, border: "1px solid var(--line)", borderRadius: 10, padding: "0 10px", background: "#fff" }}>
            <Search size={15} color="#6B7578" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isDirector ? "Search a student, parent or staff member" : "Search a student or parent"}
              style={{ border: "none", outline: "none", padding: "9px 0", flex: 1, fontSize: 14, fontFamily: "inherit", background: "transparent", minWidth: 0 }}
            />
          </div>
          {canWrite && (
            <button className="bsf-btn" onClick={() => setPicking((p) => !p)} style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
              <Plus size={16} /> New message
            </button>
          )}
          {canWrite && (
            <button className="bsf-btn-ghost" onClick={() => { setClassOpen((o) => !o); setPicking(false); }} style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
              <Users size={16} /> Whole class
            </button>
          )}
        </div>

        {classOpen && (
          <ClassMessage
            grades={GRADES.filter((g) => (role === "admin" || (profile?.grades_assigned || []).includes(g)) && students.some((s) => !s.withdrawnOn && s.grade === g))}
            countFor={(g) => students.filter((s) => !s.withdrawnOn && s.grade === g).length}
            senderRole={role}
            senderName={profile?.full_name}
            onClose={() => setClassOpen(false)}
            onSent={load}
          />
        )}

        {gradeChips.length > 1 && (
          <div className="bsf-chiprow" style={{ marginBottom: 10 }}>
            <button className={`bsf-chip ${activeGrade === "all" ? "active" : ""}`} onClick={() => setGradeFilter("all")}>
              All{unreadTotal > 0 ? ` (${unreadTotal})` : ""}
            </button>
            {gradeChips.map((c) => (
              <button key={c.grade} className={`bsf-chip ${activeGrade === c.grade ? "active" : ""}`} onClick={() => setGradeFilter(c.grade)}>
                {c.grade}{c.unread > 0 ? ` (${c.unread})` : ""}
              </button>
            ))}
          </div>
        )}

        {picking && (
          <div style={{ background: "#F6F6F8", border: "1px solid var(--line)", borderRadius: 10, padding: 12, marginBottom: 12 }}>
            <p style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 600 }}>Write to the parents of…</p>
            <select
              defaultValue=""
              onChange={(e) => { if (e.target.value) { setPicking(false); setOpen({ studentId: e.target.value, thread: "family" }); } }}
              style={{ width: "100%" }}
            >
              <option value="" disabled>Choose a student</option>
              {myStudents.filter((s) => activeGrade === "all" || s.grade === activeGrade).map((s) => <option key={s.id} value={s.id}>{s.name}{s.grade ? ` · ${s.grade}` : ""}</option>)}
            </select>
            {isDirector && people.length > 0 && (
              <>
                <p style={{ margin: "12px 0 8px", fontSize: 14, fontWeight: 600 }}>Or write privately to a staff member</p>
                <select
                  defaultValue=""
                  onChange={(e) => { if (e.target.value) { setPicking(false); setOpen({ studentId: e.target.value, thread: "staff" }); } }}
                  style={{ width: "100%" }}
                >
                  <option value="" disabled>Choose a staff member</option>
                  {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </>
            )}
          </div>
        )}

        {isDirector && staffShown.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <p style={{ margin: "0 0 4px", fontSize: 12, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: staffUnread > 0 ? "#801524" : "#6B7578" }}>
              Staff · private · {staffShown.length}
            </p>
            {staffShown.map((r) => {
              const name = personName(r.student_id);
              const isNew = r.unread > 0;
              const fromThem = r.last_author_name !== "Ms Myriam";
              return (
                <button
                  key={`staff:${r.student_id}`}
                  onClick={() => setOpen({ studentId: r.student_id, thread: "staff" })}
                  style={{ display: "flex", gap: 10, width: "100%", textAlign: "left", padding: "11px 2px", border: "none", borderTop: "1px solid var(--line)", background: "none", cursor: "pointer", fontFamily: "inherit", color: "var(--ink)" }}
                >
                  <span style={{ width: 36, height: 36, borderRadius: "50%", background: isNew ? "#F5E4E6" : "#F4EFEF", color: isNew ? "#801524" : "var(--ink)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 600, flex: "none" }}>
                    {initials(name)}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <span style={{ fontSize: 14, fontWeight: isNew ? 700 : 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name}</span>
                      <span style={{ fontSize: 12, color: "#6B7578", whiteSpace: "nowrap" }}>{when(r.last_at)}</span>
                    </span>
                    <span style={{ display: "block", fontSize: 12, color: "#801524" }}>Staff · {fromThem ? `from ${r.last_author_name}` : "you replied"}</span>
                    <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <span style={{ fontSize: 13, color: isNew ? "var(--ink)" : "#6B7578", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.last_body}</span>
                      {isNew && <span style={{ background: "#801524", color: "#fff", borderRadius: 100, fontSize: 11, padding: "1px 7px", fontWeight: 600, flex: "none" }}>{r.unread}</span>}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}


        {loading && <p className="bsf-empty">Loading…</p>}
        {!loading && error && <p className="bsf-empty">{error}</p>}
        {!loading && !error && list.length === 0 && !(isDirector && staffShown.length > 0) && (
          <p className="bsf-empty">{search ? "No conversation matches your search." : activeGrade !== "all" ? `No conversations in ${activeGrade} yet.` : "No conversations yet."}</p>
        )}

        {sections.map((sec) => (
          <div key={sec.key} style={{ marginTop: 14 }}>
            <p style={{ margin: "0 0 4px", fontSize: 12, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: sec.key === "waiting" ? "#801524" : "#6B7578" }}>
              {sec.title} · {sec.rows.length}
            </p>
        {sec.rows.map((r) => {
          const s = byId[r.student_id];
          const fromFamily = r.last_author_role === "parent" || r.last_author_role === "student";
          const sub = `${THREAD_NAMES[r.thread] || r.thread} · ${fromFamily ? `from ${r.last_author_name}` : `${r.last_author_name} replied`}`;
          const isNew = r.unread > 0;
          return (
            <button
              key={`${r.student_id}:${r.thread}`}
              onClick={() => setOpen({ studentId: r.student_id, thread: r.thread })}
              style={{ display: "flex", gap: 10, width: "100%", textAlign: "left", padding: "11px 2px", border: "none", borderTop: "1px solid var(--line)", background: "none", cursor: "pointer", fontFamily: "inherit", color: "var(--ink)" }}
            >
              <span style={{ width: 36, height: 36, borderRadius: "50%", background: isNew ? "#F5E4E6" : "#F4EFEF", color: isNew ? "#801524" : "var(--ink)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 600, flex: "none" }}>
                {initials(s.name)}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ fontSize: 14, fontWeight: isNew ? 700 : 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {s.name}{s.grade ? ` · ${s.grade}` : ""}
                  </span>
                  <span style={{ fontSize: 12, color: "#6B7578", whiteSpace: "nowrap" }}>{when(r.last_at)}</span>
                </span>
                <span style={{ display: "block", fontSize: 12, color: r.thread === "director" || r.thread === "office" || r.thread === "transport" ? "#801524" : "#6B7578" }}>{sub}</span>
                <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 13, color: isNew ? "var(--ink)" : "#6B7578", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.last_body}</span>
                  {isNew && (
                    <span style={{ background: "#801524", color: "#fff", borderRadius: 100, fontSize: 11, padding: "1px 7px", fontWeight: 600, flex: "none" }}>{r.unread}</span>
                  )}
                </span>
              </span>
            </button>
          );
        })}
          </div>
        ))}
      </section>
      )}
    </div>
  );
}

// Parents' Messages tab (Myri, 28 Nov 2026): replaces the messages at the bottom
// of the child's page. One child at a time; for each child, the parent chooses
// Teachers, School office or Director (inside StudentMessages).
function ParentMessagesTab({ data, profile }) {
  const { language } = useLanguage();
  const fr = language === "fr";
  const linked = profile?.student_ids || [];
  const kids = (data?.students || []).filter((s) => linked.includes(s.id));
  const [childId, setChildId] = useState(() => {
    const id = pending.messageStudentId;
    pending.messageStudentId = null;
    return id && linked.includes(id) ? id : null;
  });
  const [unread, setUnread] = useState({});

  useEffect(() => {
    const onOpen = (e) => { pending.messageStudentId = null; if (linked.includes(e.detail)) setChildId(e.detail); };
    window.addEventListener("bs-open-thread", onOpen);
    return () => window.removeEventListener("bs-open-thread", onOpen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked.join(",")]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const { data: rows, error } = await supabase.rpc("my_unread_messages");
      if (cancelled || error) return;
      const m = {};
      (rows || []).forEach((r) => { m[r.student_id] = (m[r.student_id] || 0) + r.unread; });
      setUnread(m);
    };
    load();
    const id = setInterval(() => { if (!document.hidden) load(); }, POLL_MS);
    window.addEventListener("bs-messages-changed", load);
    return () => { cancelled = true; clearInterval(id); window.removeEventListener("bs-messages-changed", load); };
  }, []);

  // Open the child with something new first, otherwise the first child.
  const active = kids.find((k) => k.id === childId) || kids.find((k) => unread[k.id] > 0) || kids[0];
  const total = Object.values(unread).reduce((n, x) => n + x, 0);

  return (
    <div className="bsf-screen">
      <div className="bsf-hero">
        <p className="bsf-eyebrow">Messages</p>
        <h1>{total > 0
          ? (fr ? `${total} message${total > 1 ? "s" : ""} non lu${total > 1 ? "s" : ""}` : `${total} unread message${total > 1 ? "s" : ""}`)
          : (fr ? "Écrire à l'école" : "Write to the school")}</h1>
      </div>
      {kids.length === 0 && <p className="bsf-empty">{fr ? "Aucun enfant lié à votre compte." : "No child is linked to your account."}</p>}
      {kids.length > 1 && (
        <div className="bsf-chiprow" style={{ marginBottom: 12 }}>
          {kids.map((k) => (
            <button key={k.id} className={`bsf-chip ${active && active.id === k.id ? "active" : ""}`} onClick={() => setChildId(k.id)}>
              {(k.name || "").split(" ")[0]}{unread[k.id] > 0 ? ` (${unread[k.id]})` : ""}
            </button>
          ))}
        </div>
      )}
      {active && (
        <section className="bsf-card">
          <StudentMessages key={active.id} student={active} data={data} />
        </section>
      )}
    </div>
  );
}

export { InboxTab, ParentMessagesTab };

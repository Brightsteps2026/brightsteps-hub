// Student sign-in (Myri, 20 Dec 2026): the Director creates student accounts, resets passwords and
// picture codes, unlocks locked codes, and prints sign-in cards (English, then French).
// KG to Grade 2 sign in with 3 pictures; Grade 3 and up with their student ID and a password
// (they choose their own at the first sign-in). Edge function: supabase/functions/student-logins.
// Passwords and picture codes are shown only once, when they are made: print the cards straight away.

import { useEffect, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { supabase } from "./lib/supabaseClient";
import { GRADES } from "./data/constants";
import { PICTURES, pictureById } from "./lib/pictures";
import { COLORS, card as cardToken, chip, chipOn, primaryBtn, ghostBtn, pill } from "./ui/tokens";

const card = { ...cardToken, marginBottom: 14 };
const small = { fontSize: 13, color: COLORS.muted };
const call = async (body) => {
  const { data, error } = await supabase.functions.invoke("student-logins", { body });
  if (error) {
    let msg = error.message;
    try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch {}
    throw new Error(msg || "Something went wrong");
  }
  if (data?.error) throw new Error(data.error);
  return data;
};

export default function StudentSignIn({ students = [] }) {
  const [list, setList] = useState(null);
  const [err, setErr] = useState("");
  const [grade, setGrade] = useState("all");
  const [busy, setBusy] = useState(false);
  const [cards, setCards] = useState([]);
  const load = () => call({ action: "list" }).then((d) => setList(d.students || [])).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  if (err && !list) return <p className="bsf-formerror">{err}</p>;
  if (!list) return <p className="bsf-muted">Loading…</p>;
  const grades = GRADES.filter((g) => list.some((s) => s.grade === g));
  const shown = list.filter((s) => grade === "all" || s.grade === grade)
    .sort((a, b) => GRADES.indexOf(a.grade) - GRADES.indexOf(b.grade) || a.name.localeCompare(b.name));
  const missing = shown.filter((s) => s.id_number && (!s.has_account || (s.pictures_mode && !s.has_pictures)));

  const run = async (fn) => {
    setBusy(true); setErr("");
    try { await fn(); } catch (e) { setErr(e.message); }
    setBusy(false); load();
  };
  const createMissing = () => run(async () => {
    const d = await call({ action: "create", students: missing.map((s) => s.hub_id) });
    const made = (d.results || []).filter((r) => !r.error && (r.password || r.pictures));
    const failed = (d.results || []).filter((r) => r.error);
    setCards((c) => [...c, ...made]);
    if (failed.length) setErr(failed.map((f) => `${f.name || f.hub_id}: ${f.error}`).join(" · "));
  });
  const one = (action, s) => run(async () => {
    if (action === "reset_password" && !window.confirm(`Give ${s.name} a new first password? The old one stops working.`)) return;
    if (action === "new_pictures" && !window.confirm(`Give ${s.name} new pictures? The old pictures stop working.`)) return;
    const d = await call({ action, student: s.hub_id });
    if (d.password || d.pictures) setCards((c) => [...c.filter((x) => x.hub_id !== s.hub_id), { hub_id: s.hub_id, name: d.name, grade: d.grade, id_number: d.id_number, password: d.password || null, pictures: d.pictures || null }]);
  });

  // The Hub gives every student an ID on their file; for some it never reached the students table,
  // which sign-in uses ("ID missing", 22 Dec 2026). Copy it across, never reusing another child's ID.
  const addId = (s) => run(async () => {
    const id = students.find((x) => x.id === s.hub_id)?.studentIdNumber;
    if (!id) throw new Error(`${s.name} has no ID on the student's file yet. Refresh the Hub and try again.`);
    const { data: used, error: readErr } = await supabase.from("students").select("legacy_id").eq("student_id_number", id);
    if (readErr) throw new Error(readErr.message);
    if (students.some((x) => x.id !== s.hub_id && x.studentIdNumber === id) || (used || []).some((x) => x.legacy_id !== s.hub_id)) {
      throw new Error(`ID ${id} already belongs to another student. Nothing was changed.`);
    }
    const { data: saved, error } = await supabase.from("students").update({ student_id_number: id })
      .eq("legacy_id", s.hub_id).is("student_id_number", null).select("id");
    if (error) throw new Error(error.message);
    if (!saved?.length) throw new Error(`The ID for ${s.name} was not saved. Refresh the page and check again.`);
  });

  return (
    <>
      <section style={card}>
        <h2 style={{ margin: 0, fontSize: 17 }}>Student sign-in</h2>
        <p style={{ fontSize: 14, margin: "6px 0 0", lineHeight: 1.5 }}>
          KG to Grade 2 sign in with <strong>3 pictures</strong>. Grade 3 and up sign in with their <strong>student ID and a password</strong>, and choose their own password the first time.
          Pre-N and PreK practice from their parent's account. Passwords and pictures are shown only once: print the cards straight away.
        </p>
      </section>

      {cards.length > 0 && (
        <section style={{ ...card, background: COLORS.okBg, borderColor: COLORS.okBg }}>
          <strong>{cards.length} sign-in card{cards.length === 1 ? "" : "s"} ready to print.</strong>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
            <button style={primaryBtn} onClick={() => showCards(cards)}>Print the cards</button>
            <button style={ghostBtn} onClick={() => { if (window.confirm("Clear these cards? The passwords and pictures will not be shown again.")) setCards([]); }}>Clear</button>
          </div>
        </section>
      )}

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        <button style={grade === "all" ? chipOn : chip} onClick={() => setGrade("all")}>All grades</button>
        {grades.map((g) => <button key={g} style={grade === g ? chipOn : chip} onClick={() => setGrade(g)}>{g}</button>)}
      </div>
      {err && <p className="bsf-formerror">{err}</p>}
      {missing.length > 0 && (
        <button style={{ ...primaryBtn, marginBottom: 12 }} disabled={busy} onClick={createMissing}>
          {busy ? "Working…" : `Create sign-in for ${missing.length} student${missing.length === 1 ? "" : "s"}${grade === "all" ? "" : ` in ${grade}`}`}
        </button>
      )}
      <section style={{ ...card, padding: 0, overflow: "hidden" }}>
        {shown.map((s) => (
          <div key={s.hub_id} style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", padding: "12px 14px", borderTop: `1px solid ${COLORS.line}` }}>
            <div style={{ flex: "1 1 200px" }}>
              <strong>{s.name}</strong>
              <div style={small}>{s.grade} · ID {s.id_number || "missing"} · {s.pictures_mode ? "pictures" : "ID and password"}</div>
            </div>
            {!s.id_number ? <button style={primaryBtn} disabled={busy} onClick={() => addId(s)}>Add ID</button>
              : !s.has_account ? <span style={pill("neutral")}>No sign-in yet</span>
              : s.pictures_mode
                ? (s.locked ? <span style={pill("bad")}>Locked</span> : s.has_pictures ? <span style={pill("ok")}>{s.last_picture_login ? "Has signed in" : "Ready"}</span> : <span style={pill("warn")}>No pictures yet</span>)
                : <span style={pill(s.password_changed ? "ok" : "warn")}>{s.password_changed ? "Has signed in" : "First password not changed yet"}</span>}
            {s.has_account && s.pictures_mode && s.locked && <button style={ghostBtn} disabled={busy} onClick={() => one("unlock", s)}>Unlock</button>}
            {s.has_account && s.pictures_mode && <button style={ghostBtn} disabled={busy} onClick={() => one("new_pictures", s)}>New pictures</button>}
            {s.has_account && !s.pictures_mode && <button style={ghostBtn} disabled={busy} onClick={() => one("reset_password", s)}>New password</button>}
          </div>
        ))}
      </section>
    </>
  );
}

// Printable cards, 2 per row: English first, then French.
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function cardHtml(c) {
  const logo = window.location.origin + "/logo-mark-wide.png?v=3";
  const pics = (c.pictures || []).map(pictureById).filter(Boolean);
  const picRow = pics.map((p, i) => `<div class="pic"><div class="n">${i + 1}</div>${renderToStaticMarkup(<p.Icon size={40} color={p.color} strokeWidth={1.8} />)}<div>${esc(p.en)} / ${esc(p.fr)}</div></div>`).join("");
  return `<div class="card">
    <div class="head"><img src="${logo}" alt=""><div><strong>BrightSteps Hub</strong><br>hub.bischoolci.org</div></div>
    <div class="name">${esc(c.name)}</div>
    <div class="grade">${esc(c.grade)}</div>
    <div class="row"><span>Student ID / Identifiant</span><b>${esc(c.id_number)}</b></div>
    ${c.password ? `<div class="row"><span>First password / Premier mot de passe</span><b>${esc(c.password)}</b></div>
      <p>1. Open hub.bischoolci.org and tap <b>Student</b>. 2. Type your ID and this password. 3. Choose your own new password.</p>
      <p class="fr">1. Ouvrez hub.bischoolci.org et touchez <b>Élève</b>. 2. Saisissez l'identifiant et ce mot de passe. 3. Choisissez un nouveau mot de passe.</p>` : ""}
    ${pics.length ? `<div class="pics">${picRow}</div>
      <p>Open hub.bischoolci.org, tap <b>Student</b>, then <b>Young students: sign in with pictures</b>. Type the ID, then tap the 3 pictures in this order.</p>
      <p class="fr">Ouvrez hub.bischoolci.org, touchez <b>Élève</b>, puis <b>Petits élèves : se connecter avec des images</b>. Saisissez l'identifiant, puis touchez les 3 images dans cet ordre.</p>` : ""}
    <p class="keep">Keep this card at home. Do not share it. / Gardez cette carte à la maison. Ne la partagez pas.</p>
  </div>`;
}
function showCards(cards) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Sign-in cards</title><style>
    body{font-family:Arial,sans-serif;color:#241012;margin:16px}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
    .card{border:1.5px solid #801524;border-radius:12px;padding:12px 14px;break-inside:avoid;font-size:11.5px;line-height:1.4}
    .head{display:flex;gap:10px;align-items:center;margin-bottom:6px}.head img{height:34px}
    .name{font-size:17px;font-weight:700;margin-top:4px}.grade{color:#5F6B6D;margin-bottom:6px}
    .row{display:flex;justify-content:space-between;gap:8px;border-top:1px solid #EEE;padding:5px 0}.row b{font-size:15px;letter-spacing:1px}
    .pics{display:flex;gap:8px;justify-content:center;margin:8px 0}.pic{text-align:center;border:1px solid #E2C6CB;border-radius:10px;padding:6px 8px;min-width:70px}
    .pic .n{font-weight:700;color:#801524}.fr{color:#3B4A4C}.keep{font-size:10px;color:#5F6B6D;margin-bottom:0}
    p{margin:6px 0}
    @media print{body{margin:8mm}}
  </style></head><body><div class="grid">${cards.map(cardHtml).join("")}</div></body></html>`;
  const overlay = document.createElement("div");
  Object.assign(overlay.style, { position: "fixed", inset: "0", zIndex: "9999", background: "rgba(36,16,18,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" });
  const box = document.createElement("div");
  Object.assign(box.style, { background: "#fff", borderRadius: "14px", width: "100%", maxWidth: "900px", height: "92vh", display: "flex", flexDirection: "column", overflow: "hidden" });
  const frame = document.createElement("iframe");
  frame.title = "Sign-in cards";
  Object.assign(frame.style, { border: "0", width: "100%", flex: "1 1 auto" });
  const bar = document.createElement("div");
  Object.assign(bar.style, { display: "flex", gap: "8px", padding: "12px 16px", borderTop: "1px solid #E8E4E6" });
  const mk = (label, primary) => {
    const b = document.createElement("button");
    b.textContent = label;
    Object.assign(b.style, { flex: "1", padding: "10px 14px", borderRadius: "8px", cursor: "pointer", fontSize: "14px", border: "1px solid #801524", background: primary ? "#801524" : "#fff", color: primary ? "#fff" : "#801524" });
    return b;
  };
  const closeBtn = mk("Close", false);
  const printBtn = mk("Print or save as PDF", true);
  bar.append(closeBtn, printBtn); box.append(frame, bar); overlay.append(box); document.body.append(overlay);
  const fd = frame.contentDocument; fd.open(); fd.write(html); fd.close();
  closeBtn.addEventListener("click", () => overlay.remove());
  printBtn.addEventListener("click", () => { frame.contentWindow.focus(); frame.contentWindow.print(); });
}

export { PICTURES };

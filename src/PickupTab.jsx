import { useEffect, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import { useLanguage } from "./lib/i18n";
import { uploadAttachment, getAttachmentUrl } from "./lib/attachments";
import { COLORS, card as cardToken, chip, chipOn, primaryBtn, ghostBtn, input, label, pill } from "./ui/tokens";

// Pick-up (Myri, 7 Dec 2026). Tables and rules: supabase/pickup.sql.
// Parents keep the list of adults who may collect their child (photo optional) and can send a
// one-day permission before 12:00. Anyone working at the school can do dismissal: they see every
// child and record who collected; parents get a notice. Families see it only once the admin turns
// it on (planned for August 2027). Parent screen follows the EN/FR toggle; staff screen is English only.

const card = { ...cardToken, marginBottom: 12 };

export function usePickupOn() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    supabase.from("pickup_settings").select("enabled").eq("id", 1).maybeSingle().then(({ data }) => setOn(!!data?.enabled));
  }, []);
  return on;
}

function Photo({ path, name, size = 40 }) {
  const [url, setUrl] = useState(null);
  useEffect(() => { let live = true; if (path) getAttachmentUrl(path).then((u) => live && setUrl(u)).catch(() => {}); return () => { live = false; }; }, [path]);
  const initials = (name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  return url
    ? <img src={url} alt={name} style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", flex: "none" }} />
    : <span aria-hidden="true" style={{ width: size, height: size, borderRadius: "50%", background: COLORS.tint, color: COLORS.brand, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: size / 3, fontWeight: 600, flex: "none" }}>{initials}</span>;
}

const todayISO = () => new Date().toISOString().slice(0, 10); // Abidjan = UTC
const hhmm = (ts) => new Date(ts).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Abidjan" });

export default function PickupTab({ profile }) {
  const role = profile?.role;
  if (role === "parent") return <ParentPickup />;
  return <GatePickup isAdmin={role === "admin"} />;
}

// ---------------------------------------------------------------------------
// Parents

const TXT = {
  en: {
    who: (n) => `Who can collect ${n}`,
    whoHelp: "The school only hands your child to the people on this list.",
    none: "Nobody on the list yet. Add the adults who may collect your child.",
    add: "Add a person",
    other: "Someone else on a given day",
    fullName: "Full name",
    relationship: "Relationship (father, aunt, driver…)",
    phone: "Phone number",
    idNumber: "ID card number (optional)",
    photo: "Photo (optional)",
    save: "Save",
    edit: "Edit",
    cancel: "Cancel",
    remove: "Remove",
    removeAsk: (n) => `Remove ${n} from the list?`,
    day: "Day",
    oneDayHelp: "For today, send it before 12:00. After that, please call the school.",
    send: "Tell the school",
    coming: "One-day permissions",
    tooLate: "It's too late to add someone for today on the Hub. Please call the school.",
    needName: "Write the person's full name.",
    saved: "Saved.",
    sent: "Thank you. The school knows who is collecting your child.",
    recent: "Recent pick-ups",
    collectedBy: "Collected by",
    refused: "Refused",
    at: "at",
    loading: "Loading…",
    noChildren: "No child linked to your account."
  },
  fr: {
    who: (n) => `Qui peut récupérer ${n}`,
    whoHelp: "L'école ne confie votre enfant qu'aux personnes de cette liste.",
    none: "Personne sur la liste pour l'instant. Ajoutez les adultes autorisés à récupérer votre enfant.",
    add: "Ajouter une personne",
    other: "Une autre personne un jour donné",
    fullName: "Nom et prénom",
    relationship: "Lien (père, tante, chauffeur…)",
    phone: "Numéro de téléphone",
    idNumber: "Numéro de pièce d'identité (facultatif)",
    photo: "Photo (facultatif)",
    save: "Enregistrer",
    edit: "Modifier",
    cancel: "Annuler",
    remove: "Retirer",
    removeAsk: (n) => `Retirer ${n} de la liste ?`,
    day: "Jour",
    oneDayHelp: "Pour aujourd'hui, envoyez-le avant 12h00. Après, merci d'appeler l'école.",
    send: "Prévenir l'école",
    coming: "Autorisations pour un jour",
    tooLate: "Il est trop tard pour ajouter quelqu'un pour aujourd'hui sur le Hub. Merci d'appeler l'école.",
    needName: "Écrivez le nom et prénom de la personne.",
    saved: "Enregistré.",
    sent: "Merci. L'école sait qui vient chercher votre enfant.",
    recent: "Dernières sorties",
    collectedBy: "Récupéré(e) par",
    refused: "Refusé",
    at: "à",
    loading: "Chargement…",
    noChildren: "Aucun enfant lié à votre compte."
  }
};

function ParentPickup() {
  const { language } = useLanguage();
  const lang = language === "fr" ? "fr" : "en";
  const T = TXT[lang];
  const locale = lang === "fr" ? "fr-FR" : "en-GB";
  const [kids, setKids] = useState(null);
  const [msg, setMsg] = useState("");
  const load = () => supabase.rpc("pickup_my_children").then(({ data }) => setKids(data || []));
  useEffect(() => { load(); }, []);
  if (!kids) return <div style={{ padding: 16 }}><div style={card}>{T.loading}</div></div>;
  if (!kids.length) return <div style={{ padding: 16 }}><div style={card}>{T.noChildren}</div></div>;
  return (
    <div style={{ padding: "16px 16px 90px" }}>
      {msg && <div style={{ ...card, background: COLORS.okBg, borderColor: COLORS.okBg, fontSize: 14 }}>{msg}</div>}
      {kids.map((k) => <ChildPickup key={k.student_id} k={k} T={T} locale={locale} reload={load} setMsg={setMsg} />)}
    </div>
  );
}

function PersonForm({ T, studentId, person, oneDay, onDone, onCancel }) {
  const [f, setF] = useState({ full_name: person?.full_name || "", relationship: person?.relationship || "", phone: person?.phone || "", id_number: person?.id_number || "", date: todayISO() });
  const [file, setFile] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save() {
    if (!f.full_name.trim()) return setErr(T.needName);
    setBusy(true); setErr("");
    try {
      const photo = file ? await uploadAttachment(file, `pickup/${studentId}`) : null;
      const p = { ...f, student_id: studentId, id: person?.id || "", photo_path: photo?.path || "" };
      const { error } = await supabase.rpc(oneDay ? "pickup_today_add" : "pickup_person_save", { p });
      if (error) throw error;
      onDone();
    } catch (e) {
      setErr(/TOO_LATE/.test(e.message || "") ? T.tooLate : e.message || String(e));
    } finally { setBusy(false); }
  }
  return (
    <div style={{ marginTop: 10, padding: 12, border: `1px solid ${COLORS.line}`, borderRadius: 10 }}>
      {oneDay && (
        <>
          <p style={{ margin: "0 0 6px", fontSize: 13, color: COLORS.muted }}>{T.oneDayHelp}</p>
          <label style={{ ...label, marginTop: 0 }}>{T.day}<input type="date" min={todayISO()} value={f.date} onChange={set("date")} style={{ ...input, marginTop: 5 }} /></label>
        </>
      )}
      <label style={label}>{T.fullName}<input value={f.full_name} onChange={set("full_name")} maxLength={120} style={{ ...input, marginTop: 5 }} /></label>
      {!oneDay && <label style={label}>{T.relationship}<input value={f.relationship} onChange={set("relationship")} maxLength={60} style={{ ...input, marginTop: 5 }} /></label>}
      <label style={label}>{T.phone}<input value={f.phone} onChange={set("phone")} inputMode="tel" maxLength={40} style={{ ...input, marginTop: 5 }} /></label>
      <label style={label}>{T.idNumber}<input value={f.id_number} onChange={set("id_number")} maxLength={60} style={{ ...input, marginTop: 5 }} /></label>
      <label style={label}>{T.photo}<input type="file" accept="image/*" capture="user" onChange={(e) => setFile(e.target.files?.[0] || null)} style={{ ...input, marginTop: 5, padding: 8 }} /></label>
      {err && <p style={{ color: COLORS.bad, fontSize: 13, margin: "8px 0 0" }}>{err}</p>}
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button style={primaryBtn} disabled={busy} onClick={save}>{busy ? "…" : oneDay ? T.send : T.save}</button>
        <button style={ghostBtn} onClick={onCancel}>{T.cancel}</button>
      </div>
    </div>
  );
}

function ChildPickup({ k, T, locale, reload, setMsg }) {
  const [form, setForm] = useState(null); // "add" | "day" | person
  const done = (m) => { setForm(null); setMsg(m); reload(); };
  return (
    <section style={card}>
      <p style={{ margin: "0 0 2px", fontSize: 16, fontWeight: 600 }}>{T.who(k.name)}</p>
      <p style={{ margin: "0 0 10px", fontSize: 13, color: COLORS.muted }}>{T.whoHelp}</p>
      {k.people.length === 0 && <p style={{ fontSize: 14, color: COLORS.warn, margin: "0 0 8px" }}>{T.none}</p>}
      {k.people.map((p) => (
        <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: `1px solid ${COLORS.line}` }}>
          <Photo path={p.photo_path} name={p.full_name} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>{p.full_name}</div>
            <div style={{ fontSize: 12, color: COLORS.muted }}>{[p.relationship, p.phone].filter(Boolean).join(" · ")}</div>
          </div>
          <button style={{ ...chip, padding: "4px 10px" }} onClick={() => setForm(p)}>{T.edit}</button>
          <button style={{ ...chip, padding: "4px 10px", color: COLORS.bad }} onClick={async () => {
            if (!window.confirm(T.removeAsk(p.full_name))) return;
            const { error } = await supabase.rpc("pickup_person_delete", { p_id: p.id });
            if (error) return window.alert(error.message);
            reload();
          }}>{T.remove}</button>
        </div>
      ))}
      {form && typeof form === "object" && <PersonForm T={T} studentId={k.student_id} person={form} onDone={() => done(T.saved)} onCancel={() => setForm(null)} />}
      {form === "add" && <PersonForm T={T} studentId={k.student_id} onDone={() => done(T.saved)} onCancel={() => setForm(null)} />}
      {form === "day" && <PersonForm T={T} studentId={k.student_id} oneDay onDone={() => done(T.sent)} onCancel={() => setForm(null)} />}
      {!form && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
          <button style={ghostBtn} onClick={() => { setMsg(""); setForm("add"); }}>{T.add}</button>
          <button style={ghostBtn} onClick={() => { setMsg(""); setForm("day"); }}>{T.other}</button>
        </div>
      )}

      {k.today.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <p style={{ margin: "0 0 4px", fontSize: 13, fontWeight: 600 }}>{T.coming}</p>
          {k.today.map((t) => (
            <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderTop: `1px solid ${COLORS.line}`, fontSize: 14 }}>
              <span style={pill("warn")}>{new Date(t.pickup_date + "T12:00:00").toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" })}</span>
              <span style={{ flex: 1 }}>{t.full_name}{t.phone ? ` · ${t.phone}` : ""}</span>
              <button style={{ ...chip, padding: "4px 10px" }} onClick={async () => { await supabase.rpc("pickup_today_cancel", { p_id: t.id }); reload(); }}>{T.cancel}</button>
            </div>
          ))}
        </div>
      )}

      {k.log.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <p style={{ margin: "0 0 4px", fontSize: 13, fontWeight: 600 }}>{T.recent}</p>
          {k.log.map((l, i) => (
            <p key={i} style={{ margin: 0, padding: "4px 0", fontSize: 13, color: l.kind === "refused" ? COLORS.bad : COLORS.text2 || COLORS.muted }}>
              {new Date(l.date + "T12:00:00").toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" })} · {l.kind === "refused" ? `${T.refused}: ${l.by}` : `${T.collectedBy} ${l.by}`} {T.at} {hhmm(l.at)}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Staff at dismissal (English only)

function GatePickup({ isAdmin }) {
  const [list, setList] = useState(null);
  const [err, setErr] = useState("");
  const [on, setOn] = useState(null);
  const [view, setView] = useState("waiting");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);
  const [msg, setMsg] = useState("");

  async function load() {
    const [s, l] = await Promise.all([
      supabase.from("pickup_settings").select("enabled").eq("id", 1).maybeSingle(),
      supabase.rpc("pickup_gate_list", { p_date: todayISO() })
    ]);
    setOn(!!s.data?.enabled);
    if (l.error) { setErr(l.error.message); setList([]); return; }
    setErr(""); setList(l.data || []);
  }
  useEffect(() => { load(); const id = setInterval(load, 30000); return () => clearInterval(id); }, []);

  if (!list) return <div style={{ padding: 16 }}><div style={card}>Loading…</div></div>;

  const collected = (c) => c.log.find((l) => l.kind === "collected");
  const groups = {
    waiting: list.filter((c) => !collected(c) && !c.bus),
    collected: list.filter((c) => collected(c)),
    bus: list.filter((c) => !collected(c) && c.bus)
  };
  const term = q.trim().toLowerCase();
  const shown = term ? list.filter((c) => c.name.toLowerCase().includes(term)) : groups[view];

  async function toggleOn() {
    const next = !on;
    if (!window.confirm(next ? "Turn pick-up on for everyone? Parents will see the Pick-up page and get notices when their child is collected." : "Turn pick-up off for families and staff? Only you will see it.")) return;
    const { error } = await supabase.from("pickup_settings").update({ enabled: next }).eq("id", 1);
    if (error) return window.alert(error.message);
    load();
  }

  return (
    <div style={{ padding: "16px 16px 90px" }}>
      {isAdmin && on === false && (
        <div style={{ ...card, background: COLORS.warnBg || COLORS.tint, borderColor: "transparent" }}>
          <p style={{ margin: "0 0 4px", fontSize: 14, fontWeight: 600 }}>Pick-up is off for families and staff</p>
          <p style={{ margin: "0 0 8px", fontSize: 13, color: COLORS.muted }}>Planned to start in August 2027. Only you see this page for now, and no notices are sent. You can add people for a child to test it.</p>
          <button style={ghostBtn} onClick={toggleOn}>Turn on for everyone</button>
        </div>
      )}
      {err && <div style={{ ...card, color: COLORS.bad, fontSize: 14 }}>{err}</div>}
      {msg && <div style={{ ...card, background: COLORS.okBg, borderColor: COLORS.okBg, fontSize: 14 }}>{msg}</div>}

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
        {[["waiting", "Waiting"], ["collected", "Collected"], ["bus", "On the bus"]].map(([k, l]) => (
          <button key={k} style={{ ...(view === k && !term ? chipOn : chip), padding: "5px 11px" }} onClick={() => { setView(k); setOpen(null); }}>{l} ({groups[k].length})</button>
        ))}
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a student" style={{ ...input, marginBottom: 10 }} />

      <div style={card}>
        {shown.length === 0 && <p style={{ margin: 0, fontSize: 14, color: COLORS.muted }}>{term ? "No student found." : view === "waiting" ? "Every child has been collected." : "Nobody here."}</p>}
        {shown.map((c) => {
          const col = collected(c);
          const isOpen = open === c.student_id;
          const noList = c.people.filter((p) => p.kind === "allowed").length === 0;
          return (
            <div key={c.student_id} style={{ borderTop: `1px solid ${COLORS.line}` }}>
              <div onClick={() => setOpen(isOpen ? null : c.student_id)} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "10px 2px", cursor: "pointer" }}>
                <span style={{ fontSize: 14 }}><strong>{c.name}</strong> <span style={{ color: COLORS.faint, fontSize: 13 }}>{c.grade}</span></span>
                <span style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
                  {c.people.some((p) => p.kind === "not_allowed") && <span style={pill("bad")}>Check list</span>}
                  {c.today.length > 0 && !col && <span style={pill("warn")}>Today: {c.today.map((t) => t.full_name).join(", ")}</span>}
                  {col && <span style={{ fontSize: 12, color: COLORS.ok }}>✓ {col.by} · {hhmm(col.at)}</span>}
                  {!col && c.bus && <span style={{ fontSize: 12, color: COLORS.muted }}>Bus</span>}
                  {!col && noList && !c.bus && <span style={{ fontSize: 12, color: COLORS.muted }}>No list</span>}
                </span>
              </div>
              {isOpen && <GateChild c={c} isAdmin={isAdmin} done={(m) => { setOpen(null); setMsg(m); load(); }} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function GateChild({ c, isAdmin, done }) {
  const [other, setOther] = useState(false);
  const [refuse, setRefuse] = useState(false);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const col = c.log.find((l) => l.kind === "collected");
  const allowed = c.people.filter((p) => p.kind === "allowed");
  const banned = c.people.filter((p) => p.kind === "not_allowed");

  async function record(person, today) {
    const who = person ? person.full_name : today ? today.full_name : name;
    if (!person && !today && !name.trim()) return window.alert("Write who collected the child.");
    if (!window.confirm(`${c.name} collected by ${who}?`)) return;
    setBusy(true);
    const { error } = await supabase.rpc("pickup_record", { p_student: c.student_id, p_person: person?.id || null, p_today: today?.id || null, p_name: person || today ? null : name, p_note: note || null });
    setBusy(false);
    if (error) return window.alert(error.message);
    done(`${c.name}: collected by ${who}.`);
  }
  async function refuseIt() {
    if (!name.trim()) return window.alert("Write the person's name.");
    setBusy(true);
    const { error } = await supabase.rpc("pickup_refuse", { p_student: c.student_id, p_name: name, p_note: note || null });
    setBusy(false);
    if (error) return window.alert(error.message);
    done(`${c.name}: refused pick-up recorded. Call the parent now.`);
  }

  const personBtn = (p, today) => (
    <button key={p.id} disabled={busy || !!col} onClick={() => record(today ? null : p, today ? p : null)}
      style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", padding: 8, marginBottom: 6, borderRadius: 10, background: "#fff", cursor: col ? "default" : "pointer", border: `1px solid ${today ? COLORS.warn : COLORS.line}` }}>
      <Photo path={p.photo_path} name={p.full_name} size={48} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 14, fontWeight: 600 }}>{p.full_name}{today ? " · today only" : ""}</span>
        <span style={{ display: "block", fontSize: 12, color: COLORS.muted }}>{[p.relationship, p.phone, p.id_number && `ID ${p.id_number}`].filter(Boolean).join(" · ")}</span>
      </span>
      {!col && <span style={{ fontSize: 12, color: COLORS.brand, fontWeight: 600 }}>Collected</span>}
    </button>
  );

  return (
    <div style={{ padding: "4px 2px 12px" }}>
      {banned.length > 0 && (
        <div style={{ background: COLORS.badBg, borderRadius: 10, padding: 10, marginBottom: 8 }}>
          <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: COLORS.bad }}>Must NOT collect this child</p>
          {banned.map((p) => <p key={p.id} style={{ margin: "4px 0 0", fontSize: 13, color: COLORS.bad }}>{p.full_name}{p.note ? ` · ${p.note}` : ""}</p>)}
        </div>
      )}
      {col && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8, fontSize: 13 }}>
          <span style={{ color: COLORS.ok }}>Collected by {col.by} at {hhmm(col.at)}</span>
          <button style={{ ...chip, padding: "4px 10px" }} onClick={async () => { if (!window.confirm("Undo this pick-up?")) return; await supabase.rpc("pickup_undo", { p_id: col.id }); done("Pick-up undone."); }}>Undo</button>
        </div>
      )}
      {c.today.map((t) => personBtn(t, true))}
      {allowed.map((p) => personBtn(p, false))}
      {allowed.length === 0 && c.today.length === 0 && <p style={{ fontSize: 13, color: COLORS.warn, margin: "0 0 8px" }}>The family has not added anyone yet. Check with the parent before letting the child go.</p>}
      {c.log.filter((l) => l.kind === "refused").map((l) => <p key={l.id} style={{ fontSize: 12, color: COLORS.bad, margin: "0 0 6px" }}>Refused at {hhmm(l.at)}: {l.by}</p>)}

      {!col && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
          <button style={{ ...chip, padding: "5px 11px" }} onClick={() => { setOther(!other); setRefuse(false); }}>Someone else (parent confirmed by phone)</button>
          <button style={{ ...chip, padding: "5px 11px", color: COLORS.bad, borderColor: "#F09595" }} onClick={() => { setRefuse(!refuse); setOther(false); }}>Not on the list: refuse</button>
          {isAdmin && <button style={{ ...chip, padding: "5px 11px" }} onClick={() => setAdding(!adding)}>Add to list</button>}
        </div>
      )}
      {(other || refuse) && (
        <div style={{ marginTop: 8 }}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Person's full name" style={{ ...input, marginBottom: 6 }} />
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={refuse ? "What happened (optional)" : "Who confirmed, e.g. mother by phone"} style={{ ...input, marginBottom: 6 }} />
          {other
            ? <button style={primaryBtn} disabled={busy} onClick={() => record(null, null)}>Record collected</button>
            : <button style={{ ...primaryBtn, background: COLORS.bad }} disabled={busy} onClick={refuseIt}>Record refusal and tell parents</button>}
        </div>
      )}
      {adding && <AdminAdd c={c} done={done} />}
    </div>
  );
}

function AdminAdd({ c, done }) {
  const [f, setF] = useState({ kind: "allowed", full_name: "", relationship: "", phone: "", note: "" });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <div style={{ marginTop: 8, padding: 10, border: `1px solid ${COLORS.line}`, borderRadius: 10 }}>
      <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
        <button style={f.kind === "allowed" ? chipOn : chip} onClick={() => setF({ ...f, kind: "allowed" })}>May collect</button>
        <button style={f.kind === "not_allowed" ? chipOn : chip} onClick={() => setF({ ...f, kind: "not_allowed" })}>Must not collect</button>
      </div>
      <input value={f.full_name} onChange={set("full_name")} placeholder="Full name" style={{ ...input, marginBottom: 6 }} />
      <input value={f.relationship} onChange={set("relationship")} placeholder="Relationship" style={{ ...input, marginBottom: 6 }} />
      <input value={f.phone} onChange={set("phone")} placeholder="Phone" style={{ ...input, marginBottom: 6 }} />
      <input value={f.note} onChange={set("note")} placeholder={f.kind === "not_allowed" ? "Reason (e.g. court order of …)" : "Note (optional)"} style={{ ...input, marginBottom: 6 }} />
      <button style={primaryBtn} onClick={async () => {
        if (!f.full_name.trim()) return window.alert("Write the name.");
        const { error } = await supabase.rpc("pickup_person_save", { p: { ...f, student_id: c.student_id } });
        if (error) return window.alert(error.message);
        done(`${f.full_name} added for ${c.name}.`);
      }}>Save</button>
    </div>
  );
}

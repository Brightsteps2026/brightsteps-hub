// Health and emergency details, confirmed by the parents (Myri, 22 Dec 2026).
// Every question needs an answer, so "none" and "not asked" are never confused. Closed until the Director opens it.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import { useLanguage } from "./lib/i18n";
import { GRADES } from "./data/constants";
import { COLORS, card, input, primaryBtn, ghostBtn, pill } from "./ui/tokens";

const T = {
  en: { title: "Health and emergency details", intro: "Please check this for each child. In an emergency, the school relies on it.",
    allergies: "Allergies (food, medicine, insects…)", conditions: "Medical conditions or regular medicine", none: "None", yes: "Yes", what: "Please describe",
    emergency: "Who should we call if we can't reach you?", name: "Full name", relationship: "Relationship to the child", phone: "Phone number",
    save: "Confirm", saving: "Saving…", done: "Thank you. The school has received it.", fill: "Please answer both health questions and give an emergency contact with a phone number.",
    failed: "Not saved. Please check your internet connection and try again.", start: "Fill in", left: "to confirm" },
  fr: { title: "Santé et contact d'urgence", intro: "Merci de vérifier ces informations pour chaque enfant. L'école s'y fie en cas d'urgence.",
    allergies: "Allergies (aliments, médicaments, insectes…)", conditions: "Problèmes de santé ou traitement régulier", none: "Aucun", yes: "Oui", what: "Merci de préciser",
    emergency: "Qui devons-nous appeler si vous n'êtes pas joignable ?", name: "Nom complet", relationship: "Lien avec l'enfant", phone: "Numéro de téléphone",
    save: "Confirmer", saving: "Enregistrement…", done: "Merci. L'école a bien reçu ces informations.", fill: "Merci de répondre aux deux questions de santé et d'indiquer un contact d'urgence avec son numéro.",
    failed: "Non enregistré. Vérifiez votre connexion internet et réessayez.", start: "Remplir", left: "à confirmer" }
};
export const digits = (v) => String(v || "").replace(/\D/g, "").length;
export function readyToSend(f) {
  const ok = (c, text) => c === "none" || (c === "yes" && !!text.trim());
  return ok(f.aChoice, f.allergies) && ok(f.cChoice, f.conditions) && !!f.name.trim() && digits(f.phone) >= 8;
}

function Question({ id, label, choice, text, onChoice, onText, L }) {
  return (
    <fieldset style={{ border: 0, padding: 0, margin: "0 0 14px" }}>
      <legend style={{ fontSize: 14, fontWeight: 600, padding: 0, marginBottom: 6 }}>{label}</legend>
      <div style={{ display: "flex", gap: 18 }}>
        {["none", "yes"].map((v) => (
          <label key={v} style={{ display: "inline-flex", alignItems: "center", gap: 8, minHeight: 44, fontSize: 15 }}>
            <input type="radio" name={id} checked={choice === v} onChange={() => onChoice(v)} style={{ width: 20, height: 20 }} /> {L[v]}
          </label>
        ))}
      </div>
      {choice === "yes" && <textarea aria-label={`${label}: ${L.what}`} placeholder={L.what} rows={2} maxLength={600} value={text} onChange={(e) => onText(e.target.value)} style={input} />}
    </fieldset>
  );
}

function ChildForm({ kid, L, onSaved }) {
  const [f, setF] = useState({ aChoice: kid.allergies ? "yes" : "", allergies: kid.allergies || "", cChoice: kid.conditions ? "yes" : "", conditions: kid.conditions || "",
    name: kid.emergency_name || "", relationship: kid.emergency_relationship || "", phone: kid.emergency_phone || "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const send = async (e) => {
    e.preventDefault();
    if (!readyToSend(f)) { setErr(L.fill); return; }
    setBusy(true); setErr("");
    const { error } = await supabase.rpc("health_submit", { p_student: kid.id, p: {
      allergies: f.aChoice === "yes" ? f.allergies : "", allergies_none: f.aChoice === "none", conditions: f.cChoice === "yes" ? f.conditions : "", conditions_none: f.cChoice === "none",
      emergency_name: f.name, emergency_relationship: f.relationship, emergency_phone: f.phone } });
    setBusy(false);
    if (error) { setErr(L.failed); return; }
    onSaved(kid.id);
  };
  const field = (k, label, extra) => (
    <label style={{ display: "block", fontSize: 14, marginBottom: 10 }}>{label}
      <input value={f[k]} onChange={(e) => set(k)(e.target.value)} maxLength={120} style={{ ...input, marginTop: 4, fontSize: 16 }} {...extra} /></label>
  );
  return (
    <form onSubmit={send} style={{ paddingTop: 12 }}>
      <Question id={`a-${kid.id}`} label={L.allergies} choice={f.aChoice} text={f.allergies} onChoice={set("aChoice")} onText={set("allergies")} L={L} />
      <Question id={`c-${kid.id}`} label={L.conditions} choice={f.cChoice} text={f.conditions} onChoice={set("cChoice")} onText={set("conditions")} L={L} />
      <p style={{ fontSize: 14, fontWeight: 600, margin: "0 0 8px" }}>{L.emergency}</p>
      {field("name", L.name)}
      {field("relationship", L.relationship)}
      {field("phone", L.phone, { type: "tel", autoComplete: "off" })}
      {err && <p role="alert" style={{ color: COLORS.bad, fontSize: 14 }}>{err}</p>}
      <button type="submit" disabled={busy} style={{ ...primaryBtn, minHeight: 46, width: "100%" }}>{busy ? L.saving : L.save}</button>
    </form>
  );
}

// Parent Dashboard: shows only while the form is open and a child is still to confirm.
export function ParentHealthCard() {
  const { language } = useLanguage();
  const L = T[language] || T.en;
  const [kids, setKids] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [saved, setSaved] = useState([]);
  useEffect(() => {
    let live = true;
    supabase.rpc("health_my_children").then(({ data }) => { if (live && data?.open) setKids((data.children || []).filter((k) => !k.confirmed_at)); });
    return () => { live = false; };
  }, []);
  if (!kids.length) return null;
  return (
    <section style={{ ...card, marginBottom: 14, borderColor: COLORS.brand }} aria-label={L.title}>
      <h2 style={{ margin: 0, fontFamily: "'Fraunces', serif", fontSize: 18, fontWeight: 600 }}>{L.title}</h2>
      <p style={{ margin: "4px 0 8px", fontSize: 14, color: COLORS.muted }}>{L.intro}</p>
      {kids.map((k) => (
        <div key={k.id} style={{ borderTop: `1px solid ${COLORS.line}`, padding: "10px 0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <strong>{k.name}</strong>
            {saved.includes(k.id) ? <span style={pill("ok")}>✓</span>
              : openId !== k.id && <button type="button" style={{ ...primaryBtn, minHeight: 44 }} onClick={() => setOpenId(k.id)}>{L.start}</button>}
          </div>
          {saved.includes(k.id) ? <p role="status" style={{ margin: "6px 0 0", fontSize: 14, color: COLORS.ok }}>{L.done}</p>
            : openId === k.id && <ChildForm kid={k} L={L} onSaved={(id) => { setSaved((s) => [...s, id]); setOpenId(null); }} />}
        </div>
      ))}
    </section>
  );
}

// Students tab, for the office: who has confirmed, who is missing, and the switch.
export function HealthOffice() {
  const [d, setD] = useState(null);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => supabase.rpc("health_status").then(({ data }) => setD(data || null)), []);
  useEffect(() => { load(); }, [load]);
  if (!d) return null;
  const rows = d.rows || [], done = rows.filter((r) => r.confirmed_at), check = done.filter((r) => r.differs);
  const flip = async () => {
    if (!d.open && !window.confirm("Open this form to families? Every parent with a child still to confirm gets a notification.")) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("health_open", { p_open: !d.open });
    setBusy(false);
    if (error) { window.alert(error.message); return; }
    if (!d.open) window.alert(`The form is open. ${data} parent accounts were notified.`);
    load();
  };
  return (
    <section style={{ ...card, margin: "0 0 14px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div><strong>Health and emergency details</strong>
          <p style={{ margin: "2px 0 0", fontSize: 13, color: COLORS.muted }}>{done.length} of {rows.length} confirmed by parents · {d.open ? "open to families" : "closed to families"}</p></div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" style={ghostBtn} onClick={() => setShow(!show)}>{show ? "Hide list" : "See the list"}</button>
          <button type="button" style={d.open ? ghostBtn : primaryBtn} disabled={busy} onClick={flip}>{d.open ? "Close" : "Open to families"}</button>
        </div>
      </div>
      {check.length > 0 && <p style={{ ...pill("warn"), display: "block", whiteSpace: "normal", marginTop: 10, padding: "8px 12px" }}>Please check with the family: {check.map((r) => r.name).join(", ")}. The parent answered "None", but the student's file lists something. The file was not changed.</p>}
      {show && GRADES.filter((g) => rows.some((r) => r.grade === g)).map((g) => (
        <div key={g} style={{ marginTop: 14 }}>
          <strong style={{ fontSize: 14 }}>{g}</strong>
          {rows.filter((r) => r.grade === g).map((r) => (
            <div key={r.id} style={{ borderTop: `1px solid ${COLORS.line}`, padding: "8px 0", fontSize: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><span>{r.name}</span>
                <span style={pill(r.confirmed_at ? "ok" : r.has_parent ? "warn" : "bad")}>{r.confirmed_at ? "Confirmed" : r.has_parent ? "Not confirmed" : "No parent account"}</span></div>
              {r.confirmed_at && <div style={{ color: COLORS.muted, marginTop: 4, lineHeight: 1.5 }}>Allergies: {r.allergies || "none"} · Medical: {r.conditions || "none"} · Emergency: {r.emergency_name}{r.emergency_relationship ? ` (${r.emergency_relationship})` : ""}, {r.emergency_phone}</div>}
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

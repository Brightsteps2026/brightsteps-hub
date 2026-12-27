import { useEffect, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import { useLanguage } from "./lib/i18n";
import { COLORS, chip, primaryBtn, ghostBtn, input, label, pill } from "./ui/tokens";
import { PAY_TO, yearLabel, card, heading, bigBtn, bigGhost, money, fmtDate, PriceHero, PaymentDates, GoodToKnow, OfficeHeader, OfficeFees, OpenToFamilies, OfficeStats, PaperFormPicker, PreviewFrame } from "./ui/registration";

// Canteen registration for next school year (Myri, 6 Dec 2026). Tables and rules: supabase/canteen-registration-2027.sql.
// Yearly fee 450,000 FCFA in 4 equal payments, never on a tuition date (Myri, 27 Dec 2026; dates in ui/registration.jsx); allergies and dietary needs collected at registration.
// Parent card follows the EN/FR toggle; office screen is English only.

const TXT = {
  en: {
    title: (y) => `Canteen ${yearLabel(y)}`,
    intro: "A hot meal with dessert, every school day of the year.",
    per: "per child, for the full school year",
    see: "See details and register",
    hide: "Close",
    who: "Register your child",
    by: (d) => `Please register by ${d}.`,
    know: "Good to know",
    allergies: "Food allergies (write \"None\" if none)",
    diet: "Dietary needs (for example no pork, vegetarian) (optional)",
    contact: "Parent to call about lunch",
    phone: "Phone number",
    note: "Anything the kitchen should know? (optional)",
    rulesTitle: "Rules",
    rules: [
      "The canteen place is confirmed only once Payment 1 is received in full (by June 30, 2027, or at registration for families who join later).",
      "Each payment is due by its date. If a payment is late, the school may stop lunches after 5 days.",
      "The fee is for the full school year, not for a number of days. It is not reduced for school holidays or absences.",
      "Payments already made are not refunded. If your child stops the canteen, nothing more is charged after that.",
      "Please tell the school straight away about any new allergy or change in dietary needs."
    ],
    accept: "I have read and accept these rules.",
    send: "Register",
    update: "Save changes",
    sending: "Sending…",
    status: { pending: "Received. Waiting for Payment 1", confirmed: "Confirmed", declined: "Not confirmed. Please contact the school.", cancelled: "Cancelled" },
    payTo: (n) => `Send Payment 1 of ${n} FCFA to ${PAY_TO} (mobile money), or pay at the school. Your place is confirmed as soon as the school records it.`,
    change: "Change",
    cancel: "Cancel registration",
    cancelAsk: "Cancel this canteen registration?",
    register: "Register for the canteen",
    close: "Close",
    needAllergies: "Please answer the allergies question (write \"None\" if none).",
    needPhone: "Add a phone number.",
    needRules: "Please accept the rules.",
    thanks: "Thank you. The school has your registration."
  },
  fr: {
    title: (y) => `Cantine ${yearLabel(y)}`,
    intro: "Un repas chaud avec dessert, chaque jour de classe de l'année.",
    per: "par enfant, pour toute l'année scolaire",
    see: "Voir les détails et inscrire",
    hide: "Fermer",
    who: "Inscrire votre enfant",
    by: (d) => `Merci d'inscrire votre enfant au plus tard le ${d}.`,
    know: "Bon à savoir",
    allergies: "Allergies alimentaires (écrivez « Aucune » s'il n'y en a pas)",
    diet: "Régime alimentaire (par exemple sans porc, végétarien) (facultatif)",
    contact: "Parent à appeler pour la cantine",
    phone: "Numéro de téléphone",
    note: "Quelque chose à signaler à la cuisine ? (facultatif)",
    rulesTitle: "Règlement",
    rules: [
      "La place à la cantine n'est confirmée qu'après réception complète du versement 1 (au plus tard le 30 juin 2027, ou à l'inscription pour les familles arrivées plus tard).",
      "Chaque versement est dû au plus tard à sa date. En cas de retard, l'école peut suspendre les repas après 5 jours.",
      "Le tarif est annuel et ne correspond pas à un nombre de jours. Il n'est pas réduit pour les vacances scolaires ou les absences.",
      "Les versements effectués ne sont pas remboursés. Si votre enfant arrête la cantine, plus rien n'est facturé ensuite.",
      "Merci de signaler immédiatement à l'école toute nouvelle allergie ou tout changement de régime."
    ],
    accept: "J'ai lu et j'accepte ce règlement.",
    send: "Inscrire",
    update: "Enregistrer les modifications",
    sending: "Envoi…",
    status: { pending: "Reçue. En attente du versement 1", confirmed: "Confirmée", declined: "Non confirmée. Merci de contacter l'école.", cancelled: "Annulée" },
    payTo: (n) => `Envoyez le versement 1 de ${n} FCFA au ${PAY_TO} (mobile money), ou payez à l'école. Votre place est confirmée dès que l'école l'enregistre.`,
    change: "Modifier",
    cancel: "Annuler l'inscription",
    cancelAsk: "Annuler cette inscription à la cantine ?",
    register: "Inscrire à la cantine",
    close: "Fermer",
    needAllergies: "Merci de répondre à la question sur les allergies (écrivez « Aucune » s'il n'y en a pas).",
    needPhone: "Ajoutez un numéro de téléphone.",
    needRules: "Merci d'accepter le règlement.",
    thanks: "Merci. L'école a bien reçu votre inscription."
  }
};

// ---------- Parent Dashboard card ----------

export function CanteenRegistrationCard() {
  const { language } = useLanguage();
  const lang = language === "fr" ? "fr" : "en";
  const T = TXT[lang];
  const [kids, setKids] = useState([]);
  const [show, setShow] = useState(false);
  const load = () => supabase.rpc("canteen_reg_my_children").then(({ data }) => setKids(data || []));
  useEffect(() => { load(); }, []);
  if (!kids.length || !kids[0].open) return null;
  if (show) return <section className="bsf-card" style={{ ...card, borderRadius: 24 }}><ParentPage kids={kids} lang={lang} reload={load} /><button type="button" style={bigGhost} onClick={() => setShow(false)}>{T.hide}</button></section>;
  return (
    <section className="bsf-card" style={{ ...card, borderColor: COLORS.brand }}>
      <h2 style={{ ...heading, margin: "0 0 4px" }}>{T.title(kids[0].school_year)}</h2>
      <p style={{ margin: "0 0 12px", fontSize: 15, color: COLORS.text2 }}><strong>{money(kids[0].annual_fee, lang)} FCFA</strong> {T.per}{kids[0].deadline ? `. ${T.by(fmtDate(kids[0].deadline, lang))}` : ""}</p>
      <button type="button" style={bigBtn} onClick={() => setShow(true)}>{T.see}</button>
    </section>
  );
}

function ParentPage({ kids, lang, reload, preview }) {
  const T = TXT[lang];
  const fee = kids[0].annual_fee;
  return (
    <>
      <PriceHero title={T.title(kids[0].school_year)} intro={T.intro} fee={fee} per={T.per} lang={lang} />
      <PaymentDates fee={fee} lang={lang} />
      <section style={{ marginBottom: 20 }}>
        <h3 style={heading}>{T.who}</h3>
        {kids[0].deadline && <p style={{ margin: "0 0 8px", fontSize: 14, color: COLORS.muted }}>{T.by(fmtDate(kids[0].deadline, lang))}</p>}
        {kids.map((k) => <ChildReg key={k.student_id} k={k} T={T} lang={lang} reload={reload} preview={preview} />)}
      </section>
      <GoodToKnow title={T.know} items={T.rules} />
    </>
  );
}

function ChildReg({ k, T, lang, reload, preview }) {
  const active = k.status && k.status !== "cancelled";
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  return (
    <div style={{ padding: "10px 0", borderTop: `1px solid ${COLORS.line}` }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <span style={{ fontWeight: 600 }}>{k.name}</span>
        {active && <span style={pill(k.status === "confirmed" ? "ok" : k.status === "declined" ? "bad" : "warn")}>{T.status[k.status]}</span>}
      </div>
      {msg && <p style={{ fontSize: 13, color: COLORS.ok, margin: "6px 0 0" }}>{msg}</p>}
      {active && !open && (
        <>
          {k.status === "pending" && <p style={{ margin: "6px 0 0", fontSize: 13, color: COLORS.text2 || COLORS.muted }}>{T.payTo(money(k.annual_fee / 4, lang))}</p>}
          {k.status !== "confirmed" && (
            <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              <button style={chip} onClick={() => { setMsg(""); setOpen(true); }}>{T.change}</button>
              {k.status === "pending" && (
                <button style={{ ...chip, color: COLORS.bad }} onClick={async () => {
                  if (!window.confirm(T.cancelAsk)) return;
                  const { error } = await supabase.rpc("canteen_reg_cancel", { p_student: k.student_id });
                  if (error) return window.alert(error.message);
                  reload();
                }}>{T.cancel}</button>
              )}
            </div>
          )}
        </>
      )}
      {!active && !open && <button style={{ ...bigBtn, marginTop: 10 }} onClick={() => { setMsg(""); setOpen(true); }}>{T.register}</button>}
      {open && (
        <RegForm k={k} T={T} onCancel={() => setOpen(false)}
          onSave={async (v) => {
            if (preview) return "Preview: nothing is saved.";
            const { error } = await supabase.rpc("canteen_reg_submit", { p: { ...v, student_id: k.student_id } });
            if (error) return error.message;
            setOpen(false); setMsg(T.thanks); reload();
            return null;
          }} />
      )}
    </div>
  );
}

function RegForm({ k, T, onSave, onCancel, office }) {
  const [f, setF] = useState({ allergies: k.allergies || "", diet: k.diet || "", contact_name: k.contact_name || "", contact_phone: k.contact_phone || "", note: k.note || "" });
  const [rules, setRules] = useState(!!office);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setF({ ...f, [key]: e.target.value });
  async function save() {
    if (!office && !f.allergies.trim()) return setErr(T.needAllergies);
    if (!f.contact_phone.trim()) return setErr(T.needPhone);
    if (!rules) return setErr(T.needRules);
    setBusy(true);
    const e = await onSave({ ...f, rules: !office });
    setBusy(false);
    if (e) setErr(e);
  }
  return (
    <div style={{ marginTop: 8 }}>
      <label style={label}>{T.allergies}<input style={{ ...input, marginTop: 5 }} value={f.allergies} onChange={set("allergies")} maxLength={500} /></label>
      <label style={label}>{T.diet}<input style={{ ...input, marginTop: 5 }} value={f.diet} onChange={set("diet")} maxLength={500} /></label>
      <label style={label}>{T.contact}<input style={{ ...input, marginTop: 5 }} value={f.contact_name} onChange={set("contact_name")} maxLength={120} /></label>
      <label style={label}>{T.phone}<input style={{ ...input, marginTop: 5 }} value={f.contact_phone} onChange={set("contact_phone")} inputMode="tel" maxLength={40} /></label>
      <label style={label}>{T.note}<textarea rows={2} style={{ ...input, marginTop: 5, resize: "vertical" }} value={f.note} onChange={set("note")} maxLength={500} /></label>
      {!office && (
        <div style={{ background: COLORS.surface2 || "#f7f4f4", borderRadius: 12, padding: 12, marginTop: 12 }}>
          <p style={{ margin: "0 0 6px", fontSize: 14, fontWeight: 600 }}>{T.rulesTitle}</p>
          <ol style={{ margin: "0 0 8px", paddingLeft: 18, fontSize: 13, lineHeight: 1.5 }}>{T.rules.map((r) => <li key={r}>{r}</li>)}</ol>
          <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 14, fontWeight: 600 }}>
            <input type="checkbox" checked={rules} onChange={(e) => setRules(e.target.checked)} style={{ marginTop: 3 }} /> {T.accept}
          </label>
        </div>
      )}
      {err && <p style={{ color: COLORS.bad, fontSize: 13, margin: "8px 0 0" }}>{err}</p>}
      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        <button type="button" style={primaryBtn} disabled={busy} onClick={save}>{busy ? T.sending : k.status && k.status !== "cancelled" ? T.update : T.send}</button>
        <button type="button" style={ghostBtn} onClick={onCancel}>{T.close}</button>
      </div>
    </div>
  );
}

// ---------- Office: Canteen › Registrations (admin, English only) ----------

const STATUS_LABEL = { pending: "Waiting for Payment 1", confirmed: "Confirmed", declined: "Declined", cancelled: "Cancelled by parent" };
const STATUS_TONE = { pending: "warn", confirmed: "ok", declined: "bad", cancelled: "neutral" };

export function CanteenRegistrationsOffice() {
  const [preview, setPreview] = useState("");
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState("");
  const [rows, setRows] = useState([]);
  const [students, setStudents] = useState([]);
  const [deadline, setDeadline] = useState("");
  const [paper, setPaper] = useState(null);
  const [pick, setPick] = useState("");

  async function load() {
    const { data: st, error: err } = await supabase.from("canteen_reg_settings").select("*").eq("id", 1).single();
    if (err) { setError(err.message); return; }
    setError("");
    setSettings(st);
    setDeadline(st?.reg_deadline || "");
    const [r, s] = await Promise.all([
      supabase.from("canteen_registrations").select("*").eq("school_year", st?.reg_year || "2027-2028").order("submitted_at", { ascending: false }),
      supabase.from("students").select("id, full_name, first_name, last_name, grade").is("withdrawn_on", null).order("full_name")
    ]);
    setRows(r.data || []);
    setStudents(s.data || []);
  }
  useEffect(() => { load(); }, []);

  if (!settings) return <div style={card}>{error ? <>Could not load the registrations: {error} <button style={{ ...chip, marginLeft: 8 }} onClick={load}>Try again</button></> : "Loading…"}</div>;

  const nameOf = (id) => {
    const s = students.find((x) => x.id === id);
    return s ? ([s.first_name, s.last_name].filter(Boolean).join(" ") || s.full_name) : "Student";
  };
  const gradeOf = (id) => students.find((x) => x.id === id)?.grade || "";
  const live = rows.filter((r) => r.status !== "cancelled");
  const withAllergies = live.filter((r) => r.allergies && !/^(none|aucune?|non|no|rien|-)\.?$/i.test(r.allergies.trim()));

  async function toggle(openIt) {
    if (openIt && !window.confirm("Open canteen registration? Every parent gets a notification asking them to register on their Dashboard.")) return;
    const { data, error } = await supabase.rpc("canteen_reg_open", { p_open: openIt, p_deadline: deadline || null });
    if (error) return window.alert(error.message);
    if (openIt) window.alert(`Canteen registration is open. ${data} parent accounts were notified.`);
    load();
  }
  async function decide(r, status) {
    if (status === "confirmed" && !window.confirm(`Confirm ${nameOf(r.student_id)}? Do this once Payment 1 (${money(r.annual_fee / 4)} FCFA) is received. The parents are notified.`)) return;
    if (status === "declined" && !window.confirm(`Decline ${nameOf(r.student_id)}'s registration? The parents are notified.`)) return;
    const { error } = await supabase.rpc("canteen_reg_decide", { p_id: r.id, p_status: status });
    if (error) return window.alert(error.message);
    load();
  }

  if (preview) return (
    <PreviewFrame lang={preview} setLang={setPreview} onClose={() => setPreview("")}>
      <ParentPage lang={preview} preview reload={() => {}} kids={[{ student_id: "preview", name: preview === "fr" ? "Votre enfant" : "Your child", school_year: settings.reg_year, deadline: deadline || null, annual_fee: settings.annual_fee }]} />
    </PreviewFrame>
  );
  if (paper) return (
    <div style={{ ...card, borderRadius: 20 }}>
      <h3 style={{ ...heading, margin: "0 0 2px" }}>Paper form</h3>
      <p style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{nameOf(paper.student_id)} · {gradeOf(paper.student_id)}</p>
      <RegForm k={paper} T={TXT.en} office onCancel={() => setPaper(null)}
        onSave={async (v) => {
          const { error } = await supabase.rpc("canteen_reg_submit", { p: { ...v, student_id: paper.student_id } });
          if (error) return error.message;
          setPaper(null); setPick(""); load();
          return null;
        }} />
    </div>
  );

  return (
    <>
      <OfficeHeader title={`Canteen ${yearLabel(settings.reg_year)}`} open={settings.reg_open} />
      <OfficeFees fees={[{ label: "Fee for the year", fee: settings.annual_fee }]} />
      <OpenToFamilies open={settings.reg_open} deadline={deadline} setDeadline={setDeadline} onToggle={toggle} onPreview={() => setPreview("en")} />
      <h3 style={heading}>Students registered</h3>
      <OfficeStats stats={[{ label: "Registered", n: live.length, tone: "plain" }, { label: "Confirmed", n: rows.filter((r) => r.status === "confirmed").length, tone: "ok" }, { label: "Allergies", n: withAllergies.length, tone: "bad" }]} />
      {rows.length === 0 && <p style={{ margin: "0 0 12px", background: COLORS.surface2, borderRadius: 16, padding: 18, textAlign: "center", fontSize: 15, color: COLORS.muted }}>No registrations yet. They will appear here as families register.</p>}
      <PaperFormPicker students={students} nameOf={nameOf} pick={pick} setPick={setPick} onStart={() => setPaper({ student_id: pick, ...(rows.find((r) => r.student_id === pick) || {}) })} />

      {rows.map((r) => {
        const allergy = withAllergies.includes(r);
        return (
          <div key={r.id} style={{ ...card, ...(allergy ? { borderLeft: `4px solid ${COLORS.bad}` } : {}) }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ fontWeight: 600 }}>{nameOf(r.student_id)} <span style={{ fontWeight: 400, color: COLORS.muted, fontSize: 13 }}>· {gradeOf(r.student_id)}</span></span>
              <span style={pill(STATUS_TONE[r.status])}>{STATUS_LABEL[r.status]}</span>
            </div>
            <p style={{ margin: "4px 0 0", fontSize: 14 }}>
              {allergy ? <strong style={{ color: COLORS.bad }}>Allergies: {r.allergies}</strong> : <span>Allergies: {r.allergies || "not given"}</span>}
              {r.diet ? ` · Diet: ${r.diet}` : ""}
            </p>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: COLORS.muted }}>
              {[r.contact_name, r.contact_phone].filter(Boolean).join(" · ")}
              {` · ${r.source === "paper" ? "Paper form" : "On the Hub"} · ${new Date(r.submitted_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
            </p>
            {r.note && <p style={{ margin: "4px 0 0", fontSize: 13 }}>{r.note}</p>}
            <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              {r.status === "pending" && <button style={{ ...chip, borderColor: COLORS.ok, color: COLORS.ok }} onClick={() => decide(r, "confirmed")}>Payment 1 received: confirm</button>}
              {r.status === "pending" && <button style={{ ...chip, color: COLORS.bad }} onClick={() => decide(r, "declined")}>Decline</button>}
              {(r.status === "confirmed" || r.status === "declined") && <button style={chip} onClick={() => decide(r, "pending")}>Undo</button>}
            </div>
          </div>
        );
      })}
    </>
  );
}

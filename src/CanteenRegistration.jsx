import { useEffect, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import { useLanguage } from "./lib/i18n";
import { COLORS, card as cardToken, chip, primaryBtn, ghostBtn, input, label, pill } from "./ui/tokens";
import { REG_DUE, money, fmtDate } from "./BusRegistration";

// Canteen registration for next school year (Myri, 6 Dec 2026). Tables and rules: supabase/canteen-registration-2027.sql.
// Annual fee 450,000 FCFA in 4 equal payments on the tuition dates; allergies and dietary needs collected at registration.
// Parent card follows the EN/FR toggle; office screen is English only.

const card = { ...cardToken, marginBottom: 12 };
const PAY_TO = "07 10 11 01 33";

const TXT = {
  en: {
    title: (y) => `Canteen ${y}: registration`,
    intro: (y, d) => `Register your child for school lunch for ${y}${d ? ` by ${d}` : ""}. The fee covers lunch every school day, from the first day (25 August 2027) to the last day.`,
    year: "per school year",
    plan: "Payment plan: 4 equal payments",
    due: "Due by",
    each: "each",
    allergies: "Food allergies (write \"None\" if none)",
    diet: "Dietary needs (for example no pork, vegetarian) (optional)",
    contact: "Parent to call about lunch",
    phone: "Phone number",
    note: "Anything the kitchen should know? (optional)",
    rulesTitle: "Rules",
    rules: [
      "The canteen place is confirmed only once Payment 1 is received (by 20 August 2027).",
      "Each payment is due by its date. If a payment is late, the school may stop lunches after 5 days.",
      "The fee covers the whole school year. There is no reduction for short months or occasional absences.",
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
    title: (y) => `Cantine ${y} : inscription`,
    intro: (y, d) => `Inscrivez votre enfant à la cantine pour ${y}${d ? ` avant le ${d}` : ""}. Le tarif couvre le déjeuner de chaque jour d'école, du premier jour (25 août 2027) au dernier jour.`,
    year: "par année scolaire",
    plan: "Paiement : 4 versements égaux",
    due: "À payer au plus tard le",
    each: "chacun",
    allergies: "Allergies alimentaires (écrivez « Aucune » s'il n'y en a pas)",
    diet: "Régime alimentaire (par exemple sans porc, végétarien) (facultatif)",
    contact: "Parent à appeler pour la cantine",
    phone: "Numéro de téléphone",
    note: "Quelque chose à signaler à la cuisine ? (facultatif)",
    rulesTitle: "Règlement",
    rules: [
      "La place à la cantine n'est confirmée qu'après réception du versement 1 (au plus tard le 20 août 2027).",
      "Chaque versement est dû au plus tard à sa date. En cas de retard, l'école peut suspendre les repas après 5 jours.",
      "Le tarif couvre toute l'année scolaire. Aucune réduction pour les mois courts ou les absences ponctuelles.",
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

function PlanTable({ fee, T, lang }) {
  return (
    <div style={{ background: COLORS.surface2 || "#f7f4f4", borderRadius: 12, padding: 12, margin: "10px 0" }}>
      <p style={{ margin: "0 0 6px", fontSize: 14, fontWeight: 600 }}>{money(fee)} FCFA {T.year}</p>
      <p style={{ margin: "0 0 6px", fontSize: 13, color: COLORS.muted }}>{T.plan} · {money(fee / 4)} FCFA {T.each}</p>
      {REG_DUE.map((d, i) => (
        <div key={d} style={{ display: "flex", justifyContent: "space-between", fontSize: 14, padding: "3px 0" }}>
          <span>{i + 1}. {T.due} {fmtDate(d, lang)}</span><strong>{money(fee / 4)}</strong>
        </div>
      ))}
    </div>
  );
}

// ---------- Parent Dashboard card ----------

export function CanteenRegistrationCard() {
  const { language } = useLanguage();
  const lang = language === "fr" ? "fr" : "en";
  const T = TXT[lang];
  const [kids, setKids] = useState([]);
  const load = () => supabase.rpc("canteen_reg_my_children").then(({ data }) => setKids(data || []));
  useEffect(() => { load(); }, []);
  if (!kids.length || !kids[0].open) return null;
  const year = kids[0].school_year;
  const d = kids[0].deadline ? fmtDate(kids[0].deadline, lang) : "";
  return (
    <section className="bsf-card" style={{ ...card, borderColor: COLORS.brand }}>
      <h2 style={{ margin: "0 0 4px" }}>{T.title(year)}</h2>
      <p style={{ margin: "0 0 4px", fontSize: 14, color: COLORS.muted }}>{T.intro(year, d)}</p>
      <PlanTable fee={kids[0].annual_fee} T={T} lang={lang} />
      {kids.map((k) => <ChildReg key={k.student_id} k={k} T={T} reload={load} />)}
    </section>
  );
}

function ChildReg({ k, T, reload }) {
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
          {k.status === "pending" && <p style={{ margin: "6px 0 0", fontSize: 13, color: COLORS.text2 || COLORS.muted }}>{T.payTo(money(k.annual_fee / 4))}</p>}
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
      {!active && !open && <button style={{ ...ghostBtn, marginTop: 8 }} onClick={() => { setMsg(""); setOpen(true); }}>{T.register}</button>}
      {open && (
        <RegForm k={k} T={T} onCancel={() => setOpen(false)}
          onSave={async (v) => {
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
  const [show, setShow] = useState(false);
  const [settings, setSettings] = useState(null);
  const [rows, setRows] = useState([]);
  const [students, setStudents] = useState([]);
  const [deadline, setDeadline] = useState("");
  const [paper, setPaper] = useState(null);
  const [pick, setPick] = useState("");

  async function load() {
    const { data: st } = await supabase.from("canteen_reg_settings").select("*").eq("id", 1).single();
    setSettings(st);
    setDeadline(st?.reg_deadline || "");
    const [r, s] = await Promise.all([
      supabase.from("canteen_registrations").select("*").eq("school_year", st?.reg_year || "2027-2028").order("submitted_at", { ascending: false }),
      supabase.from("students").select("id, full_name, first_name, last_name, grade").is("withdrawn_on", null).order("full_name")
    ]);
    setRows(r.data || []);
    setStudents(s.data || []);
  }
  useEffect(() => { if (show) load(); }, [show]);

  const head = (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
      <span style={{ fontSize: 15, fontWeight: 600 }}>Registrations {settings?.reg_year || "2027-2028"}</span>
      <button style={chip} onClick={() => setShow(!show)}>{show ? "Hide" : "Open"}</button>
    </div>
  );
  if (!show || !settings) return <div style={card}>{head}</div>;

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

  return (
    <>
      <div style={card}>
        {head}
        <p style={{ margin: "6px 0 10px", fontSize: 13, color: COLORS.muted }}>
          {settings.reg_open ? "Open" : "Closed"} · {money(settings.annual_fee)} FCFA a year, 4 × {money(settings.annual_fee / 4)} due by 20 Aug, 31 Oct, 30 Jan and 31 Mar. A place is confirmed once Payment 1 is received.
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {!settings.reg_open ? (
            <>
              <span style={{ fontSize: 13, color: COLORS.muted }}>Register by</span>
              <input type="date" style={{ ...input, width: 170, minHeight: 36 }} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
              <button style={primaryBtn} onClick={() => toggle(true)}>Open and notify parents</button>
            </>
          ) : <button style={ghostBtn} onClick={() => toggle(false)}>Close registration</button>}
        </div>
        <p style={{ margin: "10px 0 0", fontSize: 13 }}>
          <strong>{live.length}</strong> registered · <strong>{rows.filter((r) => r.status === "confirmed").length}</strong> confirmed · <strong>{withAllergies.length}</strong> with allergies
        </p>
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${COLORS.line}` }}>
          <p style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 600 }}>Enter a paper form</p>
          {!paper ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <select style={{ ...input, flex: 1, minWidth: 200 }} value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">Choose a student…</option>
                {students.map((s) => <option key={s.id} value={s.id}>{nameOf(s.id)} · {s.grade}</option>)}
              </select>
              <button style={ghostBtn} disabled={!pick} onClick={() => setPaper({ student_id: pick, ...(rows.find((r) => r.student_id === pick) || {}) })}>Enter form</button>
            </div>
          ) : (
            <>
              <p style={{ margin: 0, fontSize: 14 }}>{nameOf(paper.student_id)} · {gradeOf(paper.student_id)}</p>
              <RegForm k={paper} T={TXT.en} office onCancel={() => setPaper(null)}
                onSave={async (v) => {
                  const { error } = await supabase.rpc("canteen_reg_submit", { p: { ...v, student_id: paper.student_id } });
                  if (error) return error.message;
                  setPaper(null); setPick(""); load();
                  return null;
                }} />
            </>
          )}
        </div>
      </div>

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

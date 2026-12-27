import { useEffect, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import { useLanguage } from "./lib/i18n";
import { COLORS, chip, chipOn, primaryBtn, ghostBtn, input, label, pill } from "./ui/tokens";
import { PAY_TO, yearLabel, card, heading, bigBtn, bigGhost, money, fmtDate, PriceHero, PaymentDates, GoodToKnow, OfficeHeader, OfficeFees, OpenToFamilies, OfficeStats, PaperFormPicker, PreviewFrame } from "./ui/registration";

// School bus registration for next school year (Myri, 6 Dec 2026). Tables and rules: supabase/bus-registration-2027.sql.
// Yearly fee in 4 equal payments, never on a tuition date (Myri, 27 Dec 2026; dates in ui/registration.jsx).
// A place counts only once Payment 1 is received. Parent card follows the EN/FR toggle; office screen is English only.

export const REG_ZONES = [
  { id: "bassam", label: "Grand-Bassam", fee: 550000 },
  { id: "modeste", label: "Modeste", fee: 550000 },
  { id: "rosier", label: "Rosier", fee: 550000 },
  { id: "yaou", label: "Yaou", fee: 650000 }
];
const zoneOf = (id) => REG_ZONES.find((z) => z.id === id);
const coordsFrom = (text) => {
  const m = String(text || "").match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/);
  return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null;
};

const TXT = {
  en: {
    title: (y) => `School bus ${yearLabel(y)}`,
    intro: "From home to school in the morning and back in the afternoon, every school day of the year.",
    per: "per child, for the full school year",
    see: "See details and register",
    hide: "Close",
    who: "Register your child",
    by: (d) => `Please register by ${d}.`,
    know: "Good to know",
    area: "Area",
    year: "per school year",
    home: "Home location",
    useHere: "I'm at home: use my current location",
    locating: "Finding your location…",
    gotHere: "Location found",
    geoFailed: "Your phone did not share its location. Please allow location access, or paste a link instead.",
    orPaste: "Or paste a Google Maps or WhatsApp location link",
    landmark: "Landmark or directions (optional)",
    contact: "Parent to call about the bus",
    phone: "Phone number",
    otherPhone: "Other phone number (optional)",
    note: "Anything the driver should know? (optional)",
    rulesTitle: "Rules",
    rules: [
      "The bus place is confirmed only once Payment 1 is received in full (by June 30, 2027, or at registration for families who join later). The school prepares the route in July.",
      "Each payment is due by its date. If a payment is late, the school may stop the bus service after 5 days.",
      "The fee is for the full school year, not for a number of days. It is not reduced for school holidays, absences or days without the bus.",
      "Payments already made are not refunded. If your child stops the bus, nothing more is charged after that.",
      "Your child must be ready at the door when the bus arrives. The bus waits 2 minutes at most."
    ],
    accept: "I have read and accept these rules.",
    send: "Register",
    update: "Save changes",
    sending: "Sending…",
    status: { pending: "Received. Waiting for Payment 1", confirmed: "Confirmed", declined: "Not confirmed. Please contact the school.", cancelled: "Cancelled" },
    payTo: (n) => `Send Payment 1 of ${n} FCFA to ${PAY_TO} (mobile money), or pay at the school. Your place is confirmed as soon as the school records it.`,
    change: "Change",
    cancel: "Cancel registration",
    cancelAsk: "Cancel this bus registration?",
    register: "Register for the bus",
    close: "Close",
    needArea: "Choose an area.",
    needHome: "Add your home location (current location or a map link).",
    needPhone: "Add a phone number.",
    needRules: "Please accept the rules.",
    thanks: "Thank you. The school has your registration."
  },
  fr: {
    title: (y) => `Transport scolaire ${yearLabel(y)}`,
    intro: "De la maison à l'école le matin et retour l'après-midi, chaque jour de classe de l'année.",
    per: "par enfant, pour toute l'année scolaire",
    see: "Voir les détails et inscrire",
    hide: "Fermer",
    who: "Inscrire votre enfant",
    by: (d) => `Merci d'inscrire votre enfant au plus tard le ${d}.`,
    know: "Bon à savoir",
    area: "Zone",
    year: "par année scolaire",
    home: "Localisation du domicile",
    useHere: "Je suis à la maison : utiliser ma position actuelle",
    locating: "Recherche de votre position…",
    gotHere: "Position trouvée",
    geoFailed: "Votre téléphone n'a pas partagé sa position. Autorisez l'accès à la localisation, ou collez plutôt un lien.",
    orPaste: "Ou collez un lien de localisation Google Maps ou WhatsApp",
    landmark: "Point de repère ou indications (facultatif)",
    contact: "Parent à appeler pour le car",
    phone: "Numéro de téléphone",
    otherPhone: "Autre numéro (facultatif)",
    note: "Quelque chose à signaler au chauffeur ? (facultatif)",
    rulesTitle: "Règlement",
    rules: [
      "La place dans le car n'est confirmée qu'après réception complète du versement 1 (au plus tard le 30 juin 2027, ou à l'inscription pour les familles arrivées plus tard). L'école prépare l'itinéraire en juillet.",
      "Chaque versement est dû au plus tard à sa date. En cas de retard, l'école peut suspendre le transport après 5 jours.",
      "Le tarif est annuel et ne correspond pas à un nombre de jours. Il n'est pas réduit pour les vacances scolaires, les absences ou les jours sans car.",
      "Les versements effectués ne sont pas remboursés. Si votre enfant arrête le car, plus rien n'est facturé ensuite.",
      "Votre enfant doit être prêt devant la porte à l'arrivée du car. Le car attend 2 minutes au maximum."
    ],
    accept: "J'ai lu et j'accepte ce règlement.",
    send: "Inscrire",
    update: "Enregistrer les modifications",
    sending: "Envoi…",
    status: { pending: "Reçue. En attente du versement 1", confirmed: "Confirmée", declined: "Non confirmée. Merci de contacter l'école.", cancelled: "Annulée" },
    payTo: (n) => `Envoyez le versement 1 de ${n} FCFA au ${PAY_TO} (mobile money), ou payez à l'école. Votre place est confirmée dès que l'école l'enregistre.`,
    change: "Modifier",
    cancel: "Annuler l'inscription",
    cancelAsk: "Annuler cette inscription au transport ?",
    register: "Inscrire au transport",
    close: "Fermer",
    needArea: "Choisissez une zone.",
    needHome: "Ajoutez la localisation du domicile (position actuelle ou lien de carte).",
    needPhone: "Ajoutez un numéro de téléphone.",
    needRules: "Merci d'accepter le règlement.",
    thanks: "Merci. L'école a bien reçu votre inscription."
  }
};

// ---------- Parent Dashboard card ----------

export function BusRegistrationCard() {
  const { language } = useLanguage();
  const lang = language === "fr" ? "fr" : "en";
  const T = TXT[lang];
  const [kids, setKids] = useState([]);
  const [show, setShow] = useState(false);
  const load = () => supabase.rpc("bus_reg_my_children").then(({ data }) => setKids(data || []));
  useEffect(() => { load(); }, []);
  if (!kids.length || !kids[0].open) return null;
  if (show) return <section className="bsf-card" style={{ ...card, borderRadius: 24 }}><ParentPage kids={kids} lang={lang} reload={load} /><button type="button" style={bigGhost} onClick={() => setShow(false)}>{T.hide}</button></section>;
  return (
    <section className="bsf-card" style={{ ...card, borderColor: COLORS.brand }}>
      <h2 style={{ ...heading, margin: "0 0 4px" }}>{T.title(kids[0].school_year)}</h2>
      <p style={{ margin: "0 0 12px", fontSize: 15, color: COLORS.text2 }}>{T.intro}{kids[0].deadline ? ` ${T.by(fmtDate(kids[0].deadline, lang))}` : ""}</p>
      <button type="button" style={bigBtn} onClick={() => setShow(true)}>{T.see}</button>
    </section>
  );
}

function ZonePicker({ zone, onPick }) {
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      {REG_ZONES.map((z) => <button key={z.id} type="button" aria-pressed={zone === z.id} style={{ ...(zone === z.id ? chipOn : chip), minHeight: 44, fontSize: 14 }} onClick={() => onPick(z.id)}>{z.label}</button>)}
    </div>
  );
}

function ParentPage({ kids, lang, reload, preview }) {
  const T = TXT[lang];
  const [zone, setZone] = useState(kids.find((k) => k.zone)?.zone || "bassam");
  const z = zoneOf(zone);
  return (
    <>
      <PriceHero title={T.title(kids[0].school_year)} intro={T.intro} fee={z.fee} per={`${z.label}, ${T.per}`} lang={lang} />
      <section style={{ marginBottom: 20 }}>
        <h3 style={heading}>{T.area}</h3>
        <ZonePicker zone={zone} onPick={setZone} />
      </section>
      <PaymentDates fee={z.fee} lang={lang} />
      <section style={{ marginBottom: 20 }}>
        <h3 style={heading}>{T.who}</h3>
        {kids[0].deadline && <p style={{ margin: "0 0 8px", fontSize: 14, color: COLORS.muted }}>{T.by(fmtDate(kids[0].deadline, lang))}</p>}
        {kids.map((k) => <ChildReg key={k.student_id} k={k} zone={zone} T={T} lang={lang} reload={reload} preview={preview} />)}
      </section>
      <GoodToKnow title={T.know} items={T.rules} />
    </>
  );
}

function ChildReg({ k, zone, T, lang, reload, preview }) {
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
          <p style={{ margin: "6px 0 0", fontSize: 14 }}>{T.area}: <strong>{zoneOf(k.zone)?.label}</strong> · {money(zoneOf(k.zone)?.fee, lang)} FCFA {T.year}</p>
          {k.status === "pending" && <p style={{ margin: "6px 0 0", fontSize: 13, color: COLORS.text2 || COLORS.muted }}>{T.payTo(money(zoneOf(k.zone)?.fee / 4, lang))}</p>}
          {k.status !== "confirmed" && (
            <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              <button style={chip} onClick={() => { setMsg(""); setOpen(true); }}>{T.change}</button>
              {k.status === "pending" && (
                <button style={{ ...chip, color: COLORS.bad }} onClick={async () => {
                  if (!window.confirm(T.cancelAsk)) return;
                  const { error } = await supabase.rpc("bus_reg_cancel", { p_student: k.student_id });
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
        <RegForm k={{ ...k, zone: k.zone || zone }} T={T} lang={lang} onCancel={() => setOpen(false)}
          onSave={async (v) => {
            if (preview) return "Preview: nothing is saved.";
            const { error } = await supabase.rpc("bus_reg_submit", { p: { ...v, student_id: k.student_id } });
            if (error) return error.message;
            setOpen(false); setMsg(T.thanks); reload();
            return null;
          }} />
      )}
    </div>
  );
}

function RegForm({ k, T, lang, onSave, onCancel, office }) {
  const [f, setF] = useState({
    zone: k.zone || "", home_link: k.home_link || "", home_note: k.home_note || "",
    contact_name: k.contact_name || "", contact_phone: k.contact_phone || "", other_phone: k.other_phone || "", note: k.note || ""
  });
  const [here, setHere] = useState(k.home_lat != null ? { lat: k.home_lat, lng: k.home_lng } : null);
  const [rules, setRules] = useState(!!office);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setF({ ...f, [key]: e.target.value });

  function useHere() {
    if (!navigator.geolocation) return setErr(T.geoFailed);
    setErr(T.locating);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setHere({ lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) }); setErr(""); },
      () => setErr(T.geoFailed),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  }

  async function save() {
    if (!f.zone) return setErr(T.needArea);
    const c = here || coordsFrom(f.home_link);
    if (!office && !c && !f.home_link.trim()) return setErr(T.needHome);
    if (!f.contact_phone.trim()) return setErr(T.needPhone);
    if (!rules) return setErr(T.needRules);
    setBusy(true);
    const e = await onSave({ ...f, home_lat: c?.lat ?? null, home_lng: c?.lng ?? null, rules: office ? false : true });
    setBusy(false);
    if (e) setErr(e);
  }

  return (
    <div style={{ marginTop: 8 }}>
      <p style={{ ...label, marginTop: 4 }}>{T.area}</p>
      <ZonePicker zone={f.zone} onPick={(zone) => setF({ ...f, zone })} />
      {zoneOf(f.zone) && <p style={{ margin: "8px 0 0", fontSize: 14 }}><strong>{money(zoneOf(f.zone).fee, lang)} FCFA</strong> {T.year} · 4 × {money(zoneOf(f.zone).fee / 4, lang)}</p>}

      <p style={label}>{T.home}</p>
      <button type="button" style={{ ...ghostBtn, width: "100%" }} onClick={useHere}>{T.useHere}</button>
      {here && <p style={{ fontSize: 13, color: COLORS.ok, margin: "6px 0 0" }}>{T.gotHere} ({here.lat.toFixed(5)}, {here.lng.toFixed(5)})</p>}
      <p style={{ fontSize: 13, color: COLORS.muted, margin: "10px 0 5px" }}>{T.orPaste}</p>
      <input style={input} value={f.home_link} onChange={set("home_link")} placeholder="https://maps.google.com/…" inputMode="url" />
      <label style={label}>{T.landmark}<input style={{ ...input, marginTop: 5 }} value={f.home_note} onChange={set("home_note")} maxLength={300} /></label>

      <label style={label}>{T.contact}<input style={{ ...input, marginTop: 5 }} value={f.contact_name} onChange={set("contact_name")} maxLength={120} /></label>
      <label style={label}>{T.phone}<input style={{ ...input, marginTop: 5 }} value={f.contact_phone} onChange={set("contact_phone")} inputMode="tel" maxLength={40} /></label>
      <label style={label}>{T.otherPhone}<input style={{ ...input, marginTop: 5 }} value={f.other_phone} onChange={set("other_phone")} inputMode="tel" maxLength={40} /></label>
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
      {err && <p style={{ color: err === T.locating ? COLORS.muted : COLORS.bad, fontSize: 13, margin: "8px 0 0" }}>{err}</p>}
      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        <button type="button" style={primaryBtn} disabled={busy} onClick={save}>{busy ? T.sending : k.status && k.status !== "cancelled" ? T.update : T.send}</button>
        <button type="button" style={ghostBtn} onClick={onCancel}>{T.close}</button>
      </div>
    </div>
  );
}

// ---------- Office: School bus › Registrations (English only) ----------

const STATUS_LABEL = { pending: "Waiting for Payment 1", confirmed: "Confirmed", declined: "Declined", cancelled: "Cancelled by parent" };
const STATUS_TONE = { pending: "warn", confirmed: "ok", declined: "bad", cancelled: "neutral" };

export function BusRegistrationsOffice() {
  const [preview, setPreview] = useState("");
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState("");
  const [rows, setRows] = useState([]);
  const [students, setStudents] = useState([]);
  const [deadline, setDeadline] = useState("");
  const [paper, setPaper] = useState(null);
  const [pick, setPick] = useState("");

  async function load() {
    const { data: st, error: err } = await supabase.from("bus_settings").select("reg_open, reg_year, reg_deadline").eq("id", 1).single();
    if (err) { setError(err.message); return; }
    setError("");
    setSettings(st);
    setDeadline(st?.reg_deadline || "");
    const [r, s] = await Promise.all([
      supabase.from("bus_registrations").select("*").eq("school_year", st?.reg_year || "2027-2028").order("submitted_at", { ascending: false }),
      supabase.from("students").select("id, full_name, first_name, last_name, grade").is("withdrawn_on", null).order("full_name")
    ]);
    setRows(r.data || []);
    setStudents(s.data || []);
  }
  useEffect(() => { load(); }, []);
  if (!settings) return <div style={{ padding: 16 }}><div style={card}>{error ? <>Could not load the registrations: {error} <button style={{ ...chip, marginLeft: 8 }} onClick={load}>Try again</button></> : "Loading…"}</div></div>;

  const nameOf = (id) => {
    const s = students.find((x) => x.id === id);
    return s ? ([s.first_name, s.last_name].filter(Boolean).join(" ") || s.full_name) : "Student";
  };
  const gradeOf = (id) => students.find((x) => x.id === id)?.grade || "";
  const live = rows.filter((r) => r.status !== "cancelled");
  const confirmed = rows.filter((r) => r.status === "confirmed");
  const byZone = REG_ZONES.map((z) => ({ ...z, n: live.filter((r) => r.zone === z.id).length })).filter((z) => z.n);

  async function toggle(openIt) {
    if (openIt && !window.confirm("Open bus registration? Every parent gets a notification asking them to register on their Dashboard.")) return;
    const { data, error } = await supabase.rpc("bus_reg_open", { p_open: openIt, p_deadline: deadline || null });
    if (error) return window.alert(error.message);
    if (openIt) window.alert(`Bus registration is open. ${data} parent accounts were notified.`);
    load();
  }
  async function decide(r, status) {
    if (status === "confirmed" && !window.confirm(`Confirm ${nameOf(r.student_id)}? Do this once Payment 1 (${money(r.annual_fee / 4)} FCFA) is received. The parents are notified.`)) return;
    if (status === "declined" && !window.confirm(`Decline ${nameOf(r.student_id)}'s registration? The parents are notified.`)) return;
    const { error } = await supabase.rpc("bus_reg_decide", { p_id: r.id, p_status: status });
    if (error) return window.alert(error.message);
    load();
  }
  const existing = (id) => rows.find((r) => r.student_id === id);

  if (preview) return (
    <div style={{ padding: "12px 16px 90px" }}>
      <PreviewFrame lang={preview} setLang={setPreview} onClose={() => setPreview("")}>
        <ParentPage lang={preview} preview reload={() => {}} kids={[{ student_id: "preview", name: preview === "fr" ? "Votre enfant" : "Your child", school_year: settings.reg_year, deadline: deadline || null }]} />
      </PreviewFrame>
    </div>
  );
  if (paper) return (
    <div style={{ padding: "12px 16px 90px" }}>
      <div style={{ ...card, borderRadius: 20 }}>
        <h3 style={{ ...heading, margin: "0 0 2px" }}>Paper form</h3>
        <p style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{nameOf(paper.student_id)} · {gradeOf(paper.student_id)}</p>
        <RegForm k={paper} T={TXT.en} lang="en" office onCancel={() => setPaper(null)}
          onSave={async (v) => {
            const { error } = await supabase.rpc("bus_reg_submit", { p: { ...v, student_id: paper.student_id } });
            if (error) return error.message;
            setPaper(null); setPick(""); load();
            return null;
          }} />
      </div>
    </div>
  );

  return (
    <div style={{ padding: "12px 16px 90px" }}>
      <OfficeHeader title={`School bus ${yearLabel(settings.reg_year)}`} open={settings.reg_open} />
      <OfficeFees fees={[{ label: "Grand-Bassam, Modeste, Rosier", fee: 550000 }, { label: "Yaou", fee: 650000 }]} />
      <OpenToFamilies open={settings.reg_open} deadline={deadline} setDeadline={setDeadline} onToggle={toggle} onPreview={() => setPreview("en")} />
      <h3 style={heading}>Students registered</h3>
      <OfficeStats stats={[{ label: "Registered", n: live.length, tone: "plain" }, { label: "Confirmed", n: confirmed.length, tone: "ok" }, { label: "To confirm", n: rows.filter((r) => r.status === "pending").length, tone: "warn" }]} />
      {byZone.length > 0 && <p style={{ margin: "0 0 12px", fontSize: 14, color: COLORS.muted }}>{byZone.map((z) => `${z.label} ${z.n}`).join(" · ")}</p>}
      {rows.length === 0 && <p style={{ margin: "0 0 12px", background: COLORS.surface2, borderRadius: 16, padding: 18, textAlign: "center", fontSize: 15, color: COLORS.muted }}>No registrations yet. They will appear here as families register.</p>}
      <PaperFormPicker students={students} nameOf={nameOf} pick={pick} setPick={setPick} onStart={() => setPaper({ student_id: pick, ...(existing(pick) || {}) })} />

      {rows.map((r) => {
        const z = zoneOf(r.zone);
        const map = r.home_lat != null ? `https://www.google.com/maps?q=${r.home_lat},${r.home_lng}` : (/^https:\/\//i.test(r.home_link || "") ? r.home_link : null);
        return (
          <div key={r.id} style={card}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ fontWeight: 600 }}>{nameOf(r.student_id)} <span style={{ fontWeight: 400, color: COLORS.muted, fontSize: 13 }}>· {gradeOf(r.student_id)}</span></span>
              <span style={pill(STATUS_TONE[r.status])}>{STATUS_LABEL[r.status]}</span>
            </div>
            <p style={{ margin: "4px 0 0", fontSize: 14 }}>{z?.label} · {money(r.annual_fee)} FCFA · Payment 1: {money(r.annual_fee / 4)}</p>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: COLORS.muted }}>
              {[r.contact_name, r.contact_phone, r.other_phone].filter(Boolean).join(" · ")}
              {r.home_note ? ` · ${r.home_note}` : ""}
              {` · ${r.source === "paper" ? "Paper form" : "On the Hub"} · ${new Date(r.submitted_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
            </p>
            {r.note && <p style={{ margin: "4px 0 0", fontSize: 13 }}>{r.note}</p>}
            <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
              {map && <a href={map} target="_blank" rel="noopener noreferrer" style={{ ...chip, textDecoration: "none" }}>Home on the map</a>}
              {r.status === "pending" && <button style={{ ...chip, borderColor: COLORS.ok, color: COLORS.ok }} onClick={() => decide(r, "confirmed")}>Payment 1 received: confirm</button>}
              {r.status === "pending" && <button style={{ ...chip, color: COLORS.bad }} onClick={() => decide(r, "declined")}>Decline</button>}
              {(r.status === "confirmed" || r.status === "declined") && <button style={chip} onClick={() => decide(r, "pending")}>Undo</button>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

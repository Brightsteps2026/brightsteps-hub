import { useEffect, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import { useLanguage } from "./lib/i18n";
import { Modal, SignaturePad } from "./ui/common";
import { COLORS, card, chip, chipOn, primaryBtn, ghostBtn, input, pill } from "./ui/tokens";
import { FeeSchedule, AgreementText, HandbookLink } from "./enrollment/EnrollmentDocs";
import { AGREEMENT } from "./enrollment/agreementText";
import { returningPlan, fcfa } from "./enrollment/feeMath";

// Parent Dashboard: Re-enrollment Form 2027–2028 (spec 15 Dec 2026; replaces the yes/no card
// of 20 Nov 2026). One form per child, pre-filled, signed with the Enrollment Agreement.
// Wording from the approved forms canvas. Follows the EN/FR toggle (never both side by side).

const TXT = {
  en: {
    title: (y) => `Re-enrollment ${y}`,
    intro: (d) => `For families already at BrightSteps. One form per child, please, returned by ${d}.`,
    next: "Next year", notSent: "Form not sent yet", fill: "Fill in the form", open: "See or change",
    sentYes: (d) => `Returning · agreement signed ${d}`, sentNo: "Not returning",
    formTitle: (n) => `Re-enrollment Form · ${n}`,
    s1: "The student", surname: "Surname", first: "First name(s)", now: "Grade this year", then: (y) => `Grade in ${y}`,
    s2: "Next school year", returnQ: (y) => `My child will return to BrightSteps in ${y}`, yes: "Yes", no: "No",
    why: "If not, may we ask why? (optional)",
    s3: "Transport and canteen", transport: "Transport", bus: "School bus", family: "Family",
    lunch: "Lunch", canteen: "School canteen", home: "From home",
    s4: "Tuition fees", plan: "Tuition payment", full: "In full", two: "2 installments", three: "3 installments",
    feeNote: (fee, dl, first) => `Re-enrollment fee: ${fee} per child, non-refundable, due by ${dl} to hold your child’s place. First tuition payment, or payment in full, due by ${first}. Re-enroll by ${dl} and your tuition stays at 2026–2027 rates.`,
    rate: (g, r) => `Tuition for ${g} at the returning-family rate: ${r}`,
    schedule: "What you will pay", by: "by", on: "on", fullOff: "5% off tuition",
    seeFees: "See the full Fee Schedule", hideFees: "Hide the Fee Schedule",
    s5: "Permissions", photo: "The school may use photos of my child", firstAid: "If I can't be reached, staff may give first aid and take my child to the nearest clinic",
    s6: "Information update", onFile: "What we have on file", changedQ: "Has any of your information changed since last year?",
    onlyChanged: "If yes, write only what has changed.",
    contact: "Phone / email", address: "Home address", emergency: "Emergency contact", pickup: "People allowed to collect", health: "Health or allergies",
    parent1: "Parent / guardian 1", parent2: "Parent / guardian 2", none: "Not on file",
    s7: "Signature", readAgreement: "Read the Enrollment Agreement", hideAgreement: "Hide the Enrollment Agreement",
    confirm: "I confirm this information is correct, and I accept the BrightSteps Enrollment Agreement, which I sign with this form.",
    name: "Parent / guardian name", date: "Date",
    send: "Send the form", sending: "Sending…", sendLeaving: "Send my answer",
    thanks: "Thank you. The form has been received.",
    err: {
      intent: "Please answer: will your child return?", missing: "Please answer every question in sections 03, 04 and 05.",
      changed: "Please say whether your information has changed.", sign: "Please type your name and tick the box to sign.",
      HANDBOOK_NOT_READY: "You can sign once the Parent and Student Handbook 2027–2028 is published.",
      REENROL_CLOSED: "Re-enrollment is closed. Please contact the office.", other: "The form was not sent. Please try again or contact the office."
    }
  },
  fr: {
    title: (y) => `Réinscription ${y}`,
    intro: (d) => `Pour les familles déjà à BrightSteps. Une fiche par enfant, à rendre au plus tard le ${d}.`,
    next: "L'an prochain", notSent: "Fiche pas encore envoyée", fill: "Remplir la fiche", open: "Voir ou modifier",
    sentYes: (d) => `Revient · contrat signé le ${d}`, sentNo: "Ne revient pas",
    formTitle: (n) => `Fiche de réinscription · ${n}`,
    s1: "L'élève", surname: "Nom", first: "Prénom(s)", now: "Classe cette année", then: (y) => `Classe en ${y}`,
    s2: "Année scolaire prochaine", returnQ: (y) => `Mon enfant reviendra à BrightSteps en ${y}`, yes: "Oui", no: "Non",
    why: "Si non, pouvons-nous savoir pourquoi ? (facultatif)",
    s3: "Transport et cantine", transport: "Transport", bus: "Car scolaire", family: "Famille",
    lunch: "Déjeuner", canteen: "Cantine de l'école", home: "Repas de la maison",
    s4: "Frais de scolarité", plan: "Paiement des frais de scolarité", full: "En une fois", two: "2 versements", three: "3 versements",
    feeNote: (fee, dl, first) => `Frais de réinscription : ${fee} par enfant, non remboursables, à régler au plus tard le ${dl} pour réserver la place de votre enfant. Premier versement ou paiement intégral au plus tard le ${first}. Réinscrivez-vous au plus tard le ${dl} et vos frais de scolarité restent aux tarifs 2026–2027.`,
    rate: (g, r) => `Frais de scolarité en ${g} au tarif familles actuelles : ${r}`,
    schedule: "Ce que vous paierez", by: "au plus tard le", on: "le", fullOff: "5 % de réduction",
    seeFees: "Voir la grille des frais complète", hideFees: "Masquer la grille des frais",
    s5: "Autorisations", photo: "L'école peut utiliser des photos de mon enfant", firstAid: "Si je suis injoignable, le personnel peut donner les premiers soins et conduire mon enfant à la clinique la plus proche",
    s6: "Mise à jour des informations", onFile: "Ce que nous avons dans le dossier", changedQ: "Vos informations ont-elles changé depuis l'an dernier ?",
    onlyChanged: "Si oui, indiquez seulement ce qui a changé.",
    contact: "Téléphone / e-mail", address: "Adresse du domicile", emergency: "Contact d'urgence", pickup: "Personnes autorisées à récupérer l'enfant", health: "Santé ou allergies",
    parent1: "Parent / tuteur 1", parent2: "Parent / tuteur 2", none: "Non renseigné",
    s7: "Signature", readAgreement: "Lire le Contrat de scolarité", hideAgreement: "Masquer le Contrat de scolarité",
    confirm: "Je certifie l'exactitude de ces informations et j'accepte le Contrat de scolarité BrightSteps, signé avec cette fiche.",
    name: "Nom du parent / tuteur", date: "Date",
    send: "Envoyer la fiche", sending: "Envoi…", sendLeaving: "Envoyer ma réponse",
    thanks: "Merci. La fiche a bien été reçue.",
    err: {
      intent: "Merci de répondre : votre enfant reviendra-t-il ?", missing: "Merci de répondre à chaque question des parties 03, 04 et 05.",
      changed: "Merci d'indiquer si vos informations ont changé.", sign: "Merci de taper votre nom et de cocher la case pour signer.",
      HANDBOOK_NOT_READY: "Vous pourrez signer dès que le Guide des parents et des élèves 2027–2028 sera publié.",
      REENROL_CLOSED: "La réinscription est fermée. Merci de contacter le secrétariat.", other: "La fiche n'a pas été envoyée. Merci de réessayer ou de contacter le secrétariat."
    }
  }
};

const GRADE_FR = { "Pre-N": "Pre-Nursery", PreK: "Pre-K", Kindergarten: "Kindergarten" };
const fmtDay = (iso, lang) => (iso ? new Date(String(iso).slice(0, 10) + "T12:00:00").toLocaleDateString(lang === "fr" ? "fr-FR" : "en-US", { day: "numeric", month: "long", year: "numeric" }) : "");

const sec = { borderTop: `1px solid ${COLORS.line}`, paddingTop: 12, marginTop: 14 };
const secH = { margin: "0 0 8px", fontSize: 15, fontWeight: 700, color: COLORS.ink };
const num = { color: COLORS.brand, marginRight: 8 };
const small = { fontSize: 13, color: COLORS.muted, margin: "6px 0 0", lineHeight: 1.5 };
const q = { fontSize: 14, margin: "10px 0 6px", color: COLORS.text2 };
const choices = { display: "flex", gap: 6, flexWrap: "wrap" };

function Choice({ value, options, onChange }) {
  return (
    <div style={choices} role="radiogroup">
      {options.map(([v, l]) => (
        <button key={String(v)} type="button" role="radio" aria-checked={value === v} style={value === v ? chipOn : chip} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

export function ReenrolmentCard({ resources }) {
  const { language } = useLanguage();
  const lang = language === "fr" ? "fr" : "en";
  const T = TXT[lang];
  const [form, setForm] = useState(null);
  const [openId, setOpenId] = useState(null);
  const load = () => supabase.rpc("reenrol_form").then(({ data }) => setForm(data || null));
  useEffect(() => { load(); }, []);
  if (!form?.settings?.open || !(form.children || []).length) return null;
  const st = form.settings;
  const child = (form.children || []).find((c) => c.student_id === openId);
  return (
    <section className="bsf-card" style={{ ...card, borderColor: COLORS.brand }}>
      <h2 style={{ margin: "0 0 4px" }}>{T.title(st.school_year.replace("-", "–"))}</h2>
      <p style={{ margin: "0 0 10px", fontSize: 14, color: COLORS.muted }}>{T.intro(fmtDay(st.deadline, lang))}</p>
      {form.children.map((c) => {
        const a = c.answer?.submitted_at ? c.answer : null;
        return (
          <div key={c.student_id} style={{ padding: "10px 0", borderTop: `1px solid ${COLORS.line}`, display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <div>
              <div style={{ fontWeight: 600 }}>{c.first_name} {c.last_name}</div>
              <div style={{ fontSize: 13, color: COLORS.muted }}>{T.next}: {GRADE_FR[c.next_grade] && lang === "fr" ? GRADE_FR[c.next_grade] : c.next_grade}</div>
              <span style={{ ...pill(!a ? "warn" : a.intent === "returning" ? "ok" : "neutral"), marginTop: 4 }}>
                {!a ? T.notSent : a.intent === "returning" ? T.sentYes(fmtDay(a.signed_at, lang)) : T.sentNo}
              </span>
            </div>
            <button style={a ? ghostBtn : primaryBtn} onClick={() => setOpenId(c.student_id)}>{a ? T.open : T.fill}</button>
          </div>
        );
      })}
      {child && (
        <Modal title={T.formTitle(child.first_name)} onClose={() => setOpenId(null)}>
          <ReenrolForm child={child} st={st} lang={lang} resources={resources} onDone={() => { setOpenId(null); load(); }} />
        </Modal>
      )}
    </section>
  );
}

function ReenrolForm({ child, st, lang, resources, onDone }) {
  const T = TXT[lang];
  const prev = child.answer?.submitted_at ? child.answer : null;
  const [f, setF] = useState({
    intent: prev?.intent || null, reason: prev?.intent === "leaving" ? prev.note || "" : "",
    transport: prev?.transport || null, lunch: prev?.lunch || null, payment_option: prev?.payment_option || null,
    photo_ok: prev?.photo_ok ?? null, first_aid_ok: prev?.first_aid_ok ?? null,
    info_changed: prev?.info_changed ?? null,
    changes: { contact: "", address: "", emergency: "", pickup: "", health: "", ...(prev?.changes || {}) },
    signer_name: "", accepted: false
  });
  const [showFees, setShowFees] = useState(false);
  const [showAgreement, setShowAgreement] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const year = st.school_year.replace("-", "–");
  const handbookReady = !!st.handbook_resource_id && (resources || []).some((r) => r.id === st.handbook_resource_id);
  const plan = returningPlan(child.returning_rate, f.payment_option);
  const dueDates = [st.first_payment_due, st.installment2_due, st.installment3_due];
  const gradeName = (g) => (lang === "fr" && GRADE_FR[g]) || g;

  async function send() {
    setErr("");
    if (!f.intent) return setErr(T.err.intent);
    if (f.intent === "returning") {
      if (!f.transport || !f.lunch || !f.payment_option || f.photo_ok === null || f.first_aid_ok === null) return setErr(T.err.missing);
      if (f.info_changed === null) return setErr(T.err.changed);
      if (!handbookReady) return setErr(T.err.HANDBOOK_NOT_READY);
      if (!f.signer_name.trim() || !f.accepted) return setErr(T.err.sign);
    }
    setBusy(true);
    const { error } = await supabase.rpc("reenrol_submit", { p_student: child.student_id, p: f });
    setBusy(false);
    if (error) {
      const code = Object.keys(T.err).find((k) => (error.message || "").includes(k));
      return setErr(T.err[code] || T.err.other);
    }
    setDone(true);
    setTimeout(onDone, 1400);
  }

  if (done) return <p style={{ ...pill("ok"), fontSize: 14, padding: "10px 14px" }}>{T.thanks}</p>;

  return (
    <div>
      <p style={{ ...small, marginTop: 0 }}>{T.intro(fmtDay(st.deadline, lang))}</p>

      <div style={sec}>
        <h3 style={secH}><span style={num}>01</span>{T.s1}</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8 }}>
          {[[T.surname, child.last_name], [T.first, child.first_name], [T.now, gradeName(child.grade)], [T.then(year), gradeName(child.next_grade)]].map(([l, v]) => (
            <div key={l} style={{ background: COLORS.surface2, borderRadius: 8, padding: "8px 10px" }}>
              <div style={{ fontSize: 12, color: COLORS.muted }}>{l}</div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{v || "—"}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={sec}>
        <h3 style={secH}><span style={num}>02</span>{T.s2}</h3>
        <p style={q}>{T.returnQ(year)}</p>
        <Choice value={f.intent} options={[["returning", T.yes], ["leaving", T.no]]} onChange={(v) => set("intent", v)} />
        {f.intent === "leaving" && (
          <>
            <p style={q}>{T.why}</p>
            <textarea style={{ ...input, minHeight: 70 }} value={f.reason} onChange={(e) => set("reason", e.target.value)} />
          </>
        )}
      </div>

      {f.intent === "returning" && (
        <>
          <div style={sec}>
            <h3 style={secH}><span style={num}>03</span>{T.s3}</h3>
            <p style={q}>{T.transport}</p>
            <Choice value={f.transport} options={[["bus", T.bus], ["family", T.family]]} onChange={(v) => set("transport", v)} />
            <p style={q}>{T.lunch}</p>
            <Choice value={f.lunch} options={[["canteen", T.canteen], ["home", T.home]]} onChange={(v) => set("lunch", v)} />
          </div>

          <div style={sec}>
            <h3 style={secH}><span style={num}>04</span>{T.s4}</h3>
            {child.returning_rate && <p style={{ ...q, fontWeight: 600, color: COLORS.ink }}>{T.rate(gradeName(child.next_grade), fcfa(child.returning_rate))}</p>}
            <p style={q}>{T.plan}</p>
            <Choice value={f.payment_option} options={[["full", T.full], ["2", T.two], ["3", T.three]]} onChange={(v) => set("payment_option", v)} />
            {plan.length > 0 && (
              <div style={{ background: COLORS.surface2, borderRadius: 8, padding: "8px 10px", marginTop: 8 }}>
                <div style={{ fontSize: 12, color: COLORS.muted, marginBottom: 2 }}>{T.schedule}</div>
                {plan.map((amt, i) => (
                  <div key={i} style={{ fontSize: 14, display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <span>{i === 0 ? T.by : T.on} {fmtDay(dueDates[i], lang)}{f.payment_option === "full" ? ` · ${T.fullOff}` : ""}</span>
                    <strong style={{ whiteSpace: "nowrap" }}>{fcfa(amt)}</strong>
                  </div>
                ))}
              </div>
            )}
            <p style={small}>{T.feeNote(fcfa(st.reenrol_fee), fmtDay(st.deadline, lang), fmtDay(st.first_payment_due, lang))}</p>
            <button type="button" style={{ ...ghostBtn, marginTop: 8 }} onClick={() => setShowFees(!showFees)}>{showFees ? T.hideFees : T.seeFees}</button>
            {showFees && <div style={{ marginTop: 8 }}><FeeSchedule lang={lang} highlight={child.next_grade} registrationFee={st.registration_fee} reenrolFee={st.reenrol_fee} /></div>}
          </div>

          <div style={sec}>
            <h3 style={secH}><span style={num}>05</span>{T.s5}</h3>
            <p style={q}>{T.photo}</p>
            <Choice value={f.photo_ok} options={[[true, T.yes], [false, T.no]]} onChange={(v) => set("photo_ok", v)} />
            <p style={q}>{T.firstAid}</p>
            <Choice value={f.first_aid_ok} options={[[true, T.yes], [false, T.no]]} onChange={(v) => set("first_aid_ok", v)} />
          </div>

          <div style={sec}>
            <h3 style={secH}><span style={num}>06</span>{T.s6}</h3>
            <div style={{ background: COLORS.surface2, borderRadius: 8, padding: "8px 10px" }}>
              <div style={{ fontSize: 12, color: COLORS.muted, marginBottom: 4 }}>{T.onFile}</div>
              {[[T.parent1, child.on_file?.guardian1], [T.parent2, child.on_file?.guardian2], [T.address, child.on_file?.address], [T.emergency, child.on_file?.emergency], [T.pickup, child.on_file?.pickup]].map(([l, v]) => (
                <div key={l} style={{ fontSize: 13, margin: "2px 0" }}><span style={{ color: COLORS.muted }}>{l}: </span>{v || <em style={{ color: COLORS.faint }}>{T.none}</em>}</div>
              ))}
            </div>
            <p style={q}>{T.changedQ}</p>
            <Choice value={f.info_changed} options={[[false, T.no], [true, T.yes]]} onChange={(v) => set("info_changed", v)} />
            {f.info_changed && (
              <>
                <p style={small}>{T.onlyChanged}</p>
                {["contact", "address", "emergency", "pickup", "health"].map((k) => (
                  <label key={k} style={{ display: "block", marginTop: 8 }}>
                    <span style={{ fontSize: 13, color: COLORS.muted }}>{T[k]}</span>
                    <input style={input} value={f.changes[k] || ""} onChange={(e) => set("changes", { ...f.changes, [k]: e.target.value })} />
                  </label>
                ))}
              </>
            )}
          </div>

          <div style={sec}>
            <h3 style={secH}><span style={num}>07</span>{T.s7}</h3>
            <button type="button" style={ghostBtn} onClick={() => setShowAgreement(!showAgreement)}>{showAgreement ? T.hideAgreement : T.readAgreement}</button>
            {showAgreement && <div style={{ marginTop: 4 }}><AgreementText lang={lang} /></div>}
            <HandbookLink lang={lang} resourceId={st.handbook_resource_id} resources={resources} />
            {handbookReady && (
              <>
                <label style={{ display: "flex", gap: 10, alignItems: "flex-start", marginTop: 12, fontSize: 14, lineHeight: 1.5 }}>
                  <input type="checkbox" checked={f.accepted} onChange={(e) => set("accepted", e.target.checked)} style={{ marginTop: 4, width: 20, height: 20, flex: "0 0 auto" }} />
                  <span>{T.confirm} {AGREEMENT[lang].accept}</span>
                </label>
                <p style={{ ...q, marginBottom: 4 }}>{T.name}</p>
                <SignaturePad onChange={(v) => set("signer_name", v)} />
                <p style={small}>{T.date}: {fmtDay(new Date().toISOString(), lang)}</p>
              </>
            )}
          </div>
        </>
      )}

      {err && <p role="alert" style={{ color: COLORS.bad, fontSize: 14, marginTop: 12 }}>{err}</p>}
      <button style={{ ...primaryBtn, marginTop: 14, width: "100%", opacity: busy ? 0.6 : 1 }} disabled={busy || (f.intent === "returning" && !handbookReady)} onClick={send}>
        {busy ? T.sending : f.intent === "leaving" ? T.sendLeaving : T.send}
      </button>
    </div>
  );
}

import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import AttachmentField from "../AttachmentField";
import { COLORS, card } from "../ui/tokens";
import { AGREEMENT } from "./agreementText";
import { installments, money, fcfa } from "./feeMath";

// Fee Schedule and Enrollment Agreement 2027–2028 as shown in the Hub (spec: "shown in
// enrollment and re-enrollment", read only). Wording from the approved forms canvas.
// `lang` is "en" or "fr": one language at a time, never side by side.

const FEES_TXT = {
  en: {
    title: "Fee Schedule 2027–2028",
    perChild: "All amounts are per child, per school year, in FCFA.",
    s1: "Annual tuition", grade: "Grade", newF: "New families", retF: "Returning families",
    sections: { early: "Early Years", primary: "Primary School", middle: "Middle School" },
    s2: "Registration fees",
    regNew: "Registration fee — new students", regRet: "Re-enrollment fee — returning students",
    regNote: "Per child. Non-refundable. Paid by 5 March 2027 to hold the place, in addition to tuition.",
    keepRate: "Returning families keep 2026–2027 tuition rates, applied to their child’s new grade, when they re-enroll and pay the re-enrollment fee by 5 March 2027.",
    s3: "Payment plans", two: "2 installments", three: "3 installments", enr: "Enrollment", d2: "30 Nov 2027", d3: "30 Jan 2028",
    planNote: "The first payment includes the 150 000 FCFA registration fee for new students. Returning students pay the 125 000 FCFA re-enrollment fee by 5 March 2027 to hold their place, so their first payment is 150 000 FCFA lower. For them, the first payment or payment in full is due by 31 July 2027, and installments are calculated on the returning-family rate (page 1). Amounts before any sibling discount.",
    s4: "Discounts", sib2: "Sibling discount — second child", sib3: "Sibling discount — third child", full: "Tuition paid in full at enrollment",
    discNote: "Discounts apply to tuition only and are not combined unless the school confirms it in writing.",
    s5: "Not included in tuition",
    notIncl: "Uniforms, canteen, school transport and extracurricular activities are charged separately.",
    seeAgreement: "Payment methods and conditions are set out in the BrightSteps Enrollment Agreement, which each family signs at enrollment."
  },
  fr: {
    title: "Frais de scolarité 2027–2028",
    perChild: "Tous les montants sont par enfant et par année scolaire, en FCFA.",
    s1: "Frais annuels", grade: "Classe", newF: "Nouvelles familles", retF: "Familles actuelles",
    sections: { early: "Maternelle", primary: "Primaire", middle: "Collège" },
    s2: "Frais d’inscription",
    regNew: "Frais d’inscription — nouveaux élèves", regRet: "Frais de réinscription — élèves actuels",
    regNote: "Par enfant. Non remboursables. Réglés au plus tard le 5 mars 2027 pour réserver la place, en plus des frais de scolarité.",
    keepRate: "Les familles actuelles conservent les tarifs 2026–2027, appliqués à la nouvelle classe de leur enfant, si elles se réinscrivent et règlent les frais de réinscription au plus tard le 5 mars 2027.",
    s3: "Modalités de paiement", two: "2 versements", three: "3 versements", enr: "Inscription", d2: "30 nov. 2027", d3: "30 janv. 2028",
    planNote: "Le premier versement comprend les frais d’inscription de 150 000 FCFA pour les nouveaux élèves. Les élèves actuels règlent les frais de réinscription de 125 000 FCFA au plus tard le 5 mars 2027 pour réserver leur place ; leur premier versement est donc réduit de 150 000 FCFA. Pour eux, le premier versement ou le paiement intégral est dû au plus tard le 31 juillet 2027, et les versements sont calculés sur le tarif familles actuelles (page 1). Montants avant réduction fratrie.",
    s4: "Réductions", sib2: "Réduction fratrie — deuxième enfant", sib3: "Réduction fratrie — troisième enfant", full: "Paiement intégral à l’inscription",
    discNote: "Les réductions portent uniquement sur les frais de scolarité et ne se cumulent pas, sauf accord écrit de l’école.",
    s5: "Non compris dans les frais de scolarité",
    notIncl: "Les uniformes, la cantine, le transport scolaire et les activités extrascolaires sont facturés à part.",
    seeAgreement: "Les moyens et conditions de paiement figurent dans le Contrat de scolarité BrightSteps, signé par chaque famille à l’inscription."
  }
};

const th = { textAlign: "right", padding: "6px 8px", fontSize: 12, color: COLORS.muted, borderBottom: `1px solid ${COLORS.line}`, whiteSpace: "nowrap", fontWeight: 600 };
const td = { textAlign: "right", padding: "6px 8px", fontSize: 13, borderBottom: `1px solid ${COLORS.line}`, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" };
const tdL = { ...td, textAlign: "left", whiteSpace: "normal" };
const groupRow = { ...tdL, fontSize: 12, fontWeight: 700, color: COLORS.brand, paddingTop: 12, textTransform: "uppercase", letterSpacing: "0.04em" };
const h3 = { margin: "18px 0 8px", fontSize: 15, fontWeight: 700, color: COLORS.ink };
const num = { color: COLORS.brand, marginRight: 8, fontVariantNumeric: "tabular-nums" };
const note = { fontSize: 13, color: COLORS.muted, margin: "8px 0 0", lineHeight: 1.5 };
const line = { display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: `1px solid ${COLORS.line}`, fontSize: 14 };

export function useFeeRows(year = "2027-2028") {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    supabase.from("fee_schedule").select("*").eq("school_year", year).order("sort").then(({ data }) => setRows(data || []));
  }, [year]);
  return rows;
}

// highlight: a Hub grade name (e.g. the child's 2027–2028 grade) to mark in the tables.
export function FeeSchedule({ lang = "en", highlight, registrationFee = 150000, reenrolFee = 125000 }) {
  const T = FEES_TXT[lang === "fr" ? "fr" : "en"];
  const rows = useFeeRows();
  if (!rows) return <p style={note}>…</p>;
  const label = (r) => (lang === "fr" ? r.label_fr : r.label_en);
  const mark = (r) => (highlight && r.grades.includes(highlight) ? { background: COLORS.tint } : null);
  const grouped = ["early", "primary", "middle"].map((s) => [s, rows.filter((r) => r.section === s)]);
  return (
    <div>
      <p style={{ ...note, marginTop: 0 }}>{T.perChild}</p>

      <h3 style={h3}><span style={num}>01</span>{T.s1}</h3>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={{ ...th, textAlign: "left" }}>{T.grade}</th><th style={th}>{T.newF}</th><th style={th}>{T.retF}</th></tr></thead>
          <tbody>
            {grouped.map(([s, list]) => [
              <tr key={s}><td colSpan={3} style={groupRow}>{T.sections[s]}</td></tr>,
              ...list.map((r) => (
                <tr key={r.sort} style={mark(r)}>
                  <td style={tdL}>{label(r)}</td><td style={td}>{money(r.new_rate)}</td><td style={{ ...td, fontWeight: 600 }}>{money(r.returning_rate)}</td>
                </tr>
              ))
            ])}
          </tbody>
        </table>
      </div>

      <h3 style={h3}><span style={num}>02</span>{T.s2}</h3>
      <div style={line}><span>{T.regNew}</span><strong style={{ whiteSpace: "nowrap" }}>{fcfa(registrationFee)}</strong></div>
      <div style={line}><span>{T.regRet}</span><strong style={{ whiteSpace: "nowrap" }}>{fcfa(reenrolFee)}</strong></div>
      <p style={note}>{T.regNote}</p>
      <p style={{ ...note, color: COLORS.ink, fontWeight: 600 }}>{T.keepRate}</p>

      <h3 style={h3}><span style={num}>03</span>{T.s3}</h3>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 560 }}>
          <thead>
            <tr><th style={{ ...th, textAlign: "left" }} /><th colSpan={2} style={{ ...th, textAlign: "center" }}>{T.two}</th><th colSpan={3} style={{ ...th, textAlign: "center" }}>{T.three}</th></tr>
            <tr><th style={{ ...th, textAlign: "left" }}>{T.grade}</th><th style={th}>{T.enr}</th><th style={th}>{T.d2}</th><th style={th}>{T.enr}</th><th style={th}>{T.d2}</th><th style={th}>{T.d3}</th></tr>
          </thead>
          <tbody>
            {grouped.map(([s, list]) => [
              <tr key={s}><td colSpan={6} style={groupRow}>{T.sections[s]}</td></tr>,
              ...list.map((r) => (
                <tr key={r.sort} style={mark(r)}>
                  <td style={tdL}>{label(r)}</td>
                  {[...installments(r.new_rate, 2, registrationFee), ...installments(r.new_rate, 3, registrationFee)].map((v, i) => <td key={i} style={td}>{money(v)}</td>)}
                </tr>
              ))
            ])}
          </tbody>
        </table>
      </div>
      <p style={note}>{T.planNote}</p>

      <h3 style={h3}><span style={num}>04</span>{T.s4}</h3>
      <div style={line}><span>{T.sib2}</span><strong>−5{lang === "fr" ? " " : ""}%</strong></div>
      <div style={line}><span>{T.sib3}</span><strong>−10{lang === "fr" ? " " : ""}%</strong></div>
      <div style={line}><span>{T.full}</span><strong>−5{lang === "fr" ? " " : ""}%</strong></div>
      <p style={note}>{T.discNote}</p>

      <h3 style={h3}><span style={num}>05</span>{T.s5}</h3>
      <p style={{ ...note, marginTop: 0 }}>{T.notIncl}</p>
      <p style={note}>{T.seeAgreement}</p>
    </div>
  );
}

const HB_TXT = {
  en: { label: "Parent and Student Handbook", missing: "The Parent and Student Handbook 2027–2028 will be published here soon. You can sign once it is available." },
  fr: { label: "Guide des parents et des élèves", missing: "Le Guide des parents et des élèves 2027–2028 sera bientôt publié ici. Vous pourrez signer dès qu’il sera disponible." }
};

// The handbook linked in Admissions > Settings, opened from the shared resources.
// Parents see only the file in their language (English when there is no French one).
export function HandbookLink({ lang = "en", resourceId, resources }) {
  const T = HB_TXT[lang === "fr" ? "fr" : "en"];
  const r = resourceId ? (resources || []).find((x) => x.id === resourceId) : null;
  if (!r) return <p style={{ ...note, color: COLORS.warn, background: COLORS.warnBg, padding: "8px 10px", borderRadius: 8 }}>{T.missing}</p>;
  const files = lang === "fr" && (r.filesFr || []).length ? r.filesFr : (r.files || []).length ? r.files : r.filesFr || [];
  return (
    <div style={{ ...card, padding: 12, marginTop: 8 }}>
      <p style={{ margin: "0 0 4px", fontWeight: 600, fontSize: 14 }}>{T.label}</p>
      <p style={{ ...note, margin: "0 0 6px" }}>{r.title}</p>
      {files.length > 0 && <AttachmentField folder="resources" files={files} onChange={() => {}} readOnly />}
      {r.link && <a href={r.link} target="_blank" rel="noopener noreferrer" style={{ fontSize: 14 }}>{r.link}</a>}
    </div>
  );
}

// Sections 02–08 of the agreement, then the acceptance sentence the parent signs.
export function AgreementText({ lang = "en" }) {
  const A = AGREEMENT[lang === "fr" ? "fr" : "en"];
  return (
    <div>
      {A.sections.map((s) => (
        <div key={s.n}>
          <h3 style={h3}><span style={num}>{s.n}</span>{s.h}</h3>
          {(s.options || []).map(([a, b]) => <p key={a} style={{ margin: "4px 0", fontSize: 14 }}><strong>{a}</strong> — {b}</p>)}
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {s.items.map((it, i) => <li key={i} style={{ fontSize: 14, lineHeight: 1.55, marginBottom: 6, color: COLORS.text2 }}>{it}</li>)}
          </ul>
        </div>
      ))}
    </div>
  );
}

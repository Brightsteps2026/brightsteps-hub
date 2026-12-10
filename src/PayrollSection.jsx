import { useEffect, useState } from "react";
import { ChevronLeft, FileText } from "lucide-react";
import { supabase } from "./lib/supabaseClient";
import { formatCurrency } from "./lib/format";
import { showPayslip } from "./lib/payslipPrint";
import { COLORS, card as cardToken, chip, chipOn, primaryBtn, ghostBtn, input, label, pill } from "./ui/tokens";

// Payroll (Myri, 7 Dec 2026). Part of Finance: Ms Myriam and Mr Kouamé only.
// Amounts are computed in the database (supabase/finance-step3-payroll.sql), with the rules
// matched to the school's DAF Expert payslip. Staff screen, English only.

const card = { ...cardToken, marginBottom: 12 };
const h3 = { margin: "0 0 10px", fontSize: 16, fontWeight: 600, color: COLORS.ink };
const small = { fontSize: 13, color: COLORS.muted, margin: 0 };
const row = { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" };
const Pill = ({ tone, children }) => <span style={pill(tone)}>{children}</span>;
const money = (v) => formatCurrency(v);
const num = (v) => Math.round(Number(v) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const digitsOnly = (s) => Number(String(s ?? "").replace(/[^0-9]/g, "")) || 0;
const pad = (x) => String(x).padStart(2, "0");
// Screen language (10 Dec 2026): Mr Kouamé works in French; payslips and statements stay in English.
// Set by PayrollSection on each render; every screen below re-renders with it.
let LANG = "en";
const FR = { "Months": "Mois", "People and pay": "Personnel et salaires", "Salary advances": "Avances sur salaire", "Rates and payslip": "Taux et bulletin", "Being prepared": "En préparation", "Waiting for Ms Myriam": "En attente de Mme Myriam", "Approved, to pay": "Approuvé, à payer", "Paid": "Payé", "Bank transfer": "Virement bancaire", "Mobile money": "Mobile money", "Cash": "Espèces", "Prepare a month": "Préparer un mois", "The Hub copies everyone's pay from \"People and pay\", counts check-ins for the specialists, and suggests deductions for lateness and absences without approved leave.": "Le Hub reprend les salaires de « Personnel et salaires », compte les pointages des intervenants et propose des retenues pour les retards et les absences sans congé approuvé.", "Prepare this month": "Préparer ce mois", "Preparing…": "Préparation…", "No payroll months yet.": "Aucun mois de paie pour l'instant.", "Loading…": "Chargement…", "All months": "Tous les mois", "1 · Prepared by Mr Kouamé": "1 · Préparé par M. Kouamé", "2 · Deductions reviewed": "2 · Retenues vérifiées", "3 · Approved by Ms Myriam": "3 · Approuvé par Mme Myriam", "4 · Paid, payslips sent": "4 · Payé, bulletins envoyés", "Update from People and pay": "Mettre à jour depuis Personnel et salaires", "Send to Ms Myriam": "Envoyer à Mme Myriam", "Approve payroll": "Approuver la paie", "Reopen": "Rouvrir", "Paid on": "Payé le", "Mark as paid": "Marquer comme payé", "Payment date": "Date de paiement", "Change payment date": "Modifier la date de paiement", "Delete": "Supprimer", "Suggested deductions": "Retenues proposées", "From staff check-in. Nothing is deducted until Ms Myriam keeps it. Absences covered by approved leave are already left out.": "D'après le pointage du personnel. Rien n'est retenu tant que Mme Myriam ne l'a pas validé. Les absences couvertes par un congé approuvé sont déjà exclues.", "Keep": "Garder", "Cancel": "Annuler", "Ms Myriam decides": "Mme Myriam décide", "Kept": "Gardée", "Cancelled": "Annulée", "Name": "Nom", "Basis": "Base", "Gross": "Brut", "Other": "Autres", "Net to pay": "Net à payer", "School pays": "Charges école", "Paid by": "Payé par", "Pay missing": "Salaire manquant", "Edit": "Modifier", "Statement": "Relevé", "Payslip": "Bulletin", "Totals": "Totaux", "ITS withheld from employees": "ITS retenu aux employés", "Employer salary tax (IS 1.2%)": "Impôt patronal (IS 1,2 %)", "CNPS pension (6.3% + 7.7%)": "CNPS retraite (6,3 % + 7,7 %)", "CNPS family benefits + maternity (5.75%)": "CNPS prestations familiales + maternité (5,75 %)", "CNPS work accidents (3%)": "CNPS accidents du travail (3 %)", "FDFP (0.4% + 0.6%)": "FDFP (0,4 % + 0,6 %)", "CMU (500 + 500)": "CMU (500 + 500)", "Employees only. Specialists' statements have nothing withheld.": "Employés seulement. Rien n'est retenu sur les relevés des intervenants.", "Net to pay, by method": "Net à payer, par mode de paiement", "Cost to the school (gross + charges)": "Coût pour l'école (brut + charges)", "Earning (taxed)": "Gain (imposable)", "Earning (not taxed)": "Gain (non imposable)", "Deduction from pay": "Retenue sur salaire", "School charge (not from pay)": "Charge de l'école (non retenue)", "Add a line": "Ajouter une ligne", "Remove": "Retirer", "Basic salary paid": "Salaire de base versé", "Additional salary paid": "Sursalaire versé", "Transport allowance paid": "Indemnité de transport versée", "Other allowance paid": "Autre indemnité versée", "Taxable pay": "Salaire imposable", "Gross pay": "Salaire brut", "Salary tax (ITS)": "ITS", "Tax reduction for family parts": "Réduction d'impôt (parts)", "CNPS pension, employee": "CNPS retraite, salarié", "CMU, employee": "CMU, salarié", "CNPS pension, school": "CNPS retraite, école", "Family benefits, school": "Prestations familiales, école", "Work accidents, school": "Accidents du travail, école", "Employer salary tax": "Impôt patronal (IS)", "FDFP apprenticeship tax": "FDFP taxe d'apprentissage", "FDFP training tax": "FDFP formation continue", "CMU, school": "CMU, école", "Sessions this month": "Séances ce mois", "Days paid (out of 30)": "Jours payés (sur 30)", "Advance recovered (FCFA)": "Avance récupérée (FCFA)", "Other deduction (FCFA)": "Autre retenue (FCFA)", "Other deduction, reason (in English, shown on the payslip)": "Autre retenue, motif (en anglais, figure sur le bulletin)", "Extra lines for this month only": "Lignes en plus, pour ce mois seulement", "For example a bonus, a one-off allowance or a deduction. They appear on this month's payslip.": "Par exemple une prime, une indemnité ponctuelle ou une retenue. Elles figurent sur le bulletin de ce mois.", "Hide": "Masquer", "Change a calculated amount": "Modifier un montant calculé", "Leave a box empty to keep the Hub's calculation. A number you type replaces it for this month only.": "Laissez une case vide pour garder le calcul du Hub. Un montant saisi le remplace pour ce mois seulement.", "Automatic": "Automatique", "Days paid: 30 for a full month. A person who started during the month gets the days from their start date. Absences Ms Myriam keeps are taken off separately.": "Jours payés : 30 pour un mois complet. Une personne arrivée en cours de mois est payée à partir de sa date d'arrivée. Les absences validées par Mme Myriam sont retirées à part.", "Save": "Enregistrer", "Everyone paid by the school. Staff without a Hub account (driver, cook, cleaners, guard) can be added by name.": "Toutes les personnes payées par l'école. Le personnel sans compte Hub (chauffeur, cuisinier, agents d'entretien, gardien) peut être ajouté par son nom.", "Add a person": "Ajouter une personne", "Statement (service provider)": "Relevé (prestataire)", "Hub account": "Compte Hub", "No Hub account": "Pas de compte Hub", "Pay to fill in": "Salaire à saisir", "Not paid now": "Pas payé actuellement", "Enter the name.": "Saisissez le nom.", "Full name": "Nom complet", "Paid with": "Document de paie", "Payslip (employee)": "Bulletin (employé)", "Statement (part-time specialist)": "Relevé (intervenant à temps partiel)", "Service (e.g. Music)": "Matière (ex. Musique)", "Position": "Poste", "Employee no.": "Matricule", "Category (e.g. Agents de maîtrise 8 A)": "Catégorie (ex. Agents de maîtrise 8 A)", "701 Category salary (FCFA / month)": "701 Salaire catégoriel (FCFA / mois)", "702 Additional salary (FCFA / month)": "702 Sursalaire (FCFA / mois)", "Transport allowance (FCFA / month, not taxed)": "Indemnité de transport (FCFA / mois, non imposable)", "Other allowance (FCFA / month, taxed)": "Autre indemnité (FCFA / mois, imposable)", "Other allowance, name (in English, shown on the payslip)": "Autre indemnité, nom (en anglais, figure sur le bulletin)", "Rate per session (FCFA)": "Tarif par séance (FCFA)", "CNPS no.": "N° CNPS", "Family parts for ITS (1 to 5)": "Parts fiscales ITS (1 à 5)", "Contract start": "Début du contrat", "Paid from": "Payé depuis", "Choose…": "Choisir…", "Bank account or phone number (for Mr Kouamé)": "Compte bancaire ou numéro de téléphone (pour M. Kouamé)", "Other lines every month": "Autres lignes, chaque mois", "For example a housing allowance, a loan repayment or a union fee. Added to each new month; press Update on a month already started.": "Par exemple une indemnité de logement, un remboursement de prêt ou une cotisation syndicale. Ajoutées à chaque nouveau mois ; appuyez sur Mettre à jour pour un mois déjà commencé.", "Paid this month (untick for someone who has left)": "Payé ce mois (décocher pour une personne partie)", "Choose the person and enter the amount.": "Choisissez la personne et saisissez le montant.", "Record an advance": "Enregistrer une avance", "Person": "Personne", "Date": "Date", "Amount (FCFA)": "Montant (FCFA)", "Note": "Note", "Save advance": "Enregistrer l'avance", "To recover it, enter the amount in \"Advance recovered\" on the person's line when preparing a month.": "Pour la récupérer, saisissez le montant dans « Avance récupérée » sur la ligne de la personne en préparant un mois.", "Still to recover": "Reste à récupérer", "Nothing outstanding.": "Rien à récupérer.", "All advances": "Toutes les avances", "Former staff": "Ancien personnel", "Saved. Months being prepared use the new rates after you press Update on them. Approved months do not change.": "Enregistré. Les mois en préparation prennent les nouveaux taux après Mettre à jour. Les mois approuvés ne changent pas.", "What the payslip shows": "Ce que montre le bulletin", "Earnings, deductions and net pay (at the bottom) are always shown.": "Les gains, les retenues et le net à payer (en bas) figurent toujours.", "How each amount is worked out (rates and bases)": "Le détail du calcul de chaque montant (taux et bases)", "What the school pays on top of the salary (CNPS, taxes)": "Ce que l'école paie en plus du salaire (CNPS, taxes)", "Totals since January (year to date)": "Cumuls depuis janvier", "Signature lines": "Lignes de signature", "Note at the bottom of every payslip (optional)": "Note en bas de chaque bulletin (facultatif, en anglais)", "Rates": "Taux", "Mr Kouamé can change any rate. Check a payslip after a change.": "M. Kouamé peut modifier tous les taux. Vérifiez un bulletin après une modification.", "CNPS pension ceiling": "Plafond CNPS retraite", "Family benefits + maternity, school": "Prestations familiales + maternité, école", "Ceiling for family benefits and work accidents": "Plafond prestations familiales et accidents du travail", "Employer salary tax (IS)": "Impôt patronal (IS)", "FDFP continuing training": "FDFP formation continue", "ITS tax reduction per half part": "Réduction ITS par demi-part", "Days in a full month": "Jours dans un mois complet", "Hours in a month (lateness)": "Heures dans un mois (retards)", "days": "jours", "hours": "heures", "ITS scale (per month, on taxable pay)": "Barème ITS (par mois, sur le salaire imposable)", "From 0": "De 0", "and above": "et plus", "Add a band": "Ajouter une tranche", "Leave \"Up to\" empty on the last band.": "Laissez « Jusqu'à » vide pour la dernière tranche.", "Undo changes": "Annuler les modifications", "Common lines": "Libellés courants", "Name on the payslip (English)": "Libellé sur le bulletin (anglais)", "Type": "Type" };
const t = (en) => (LANG === "fr" && FR[en] ? FR[en] : en);
const tx = (en, fr) => (LANG === "fr" ? fr : en);
const loc = () => (LANG === "fr" ? "fr-FR" : "en-GB");
const monthLabel = (period) => new Date(String(period).slice(0, 10) + "T12:00:00").toLocaleDateString(loc(), { month: "long", year: "numeric" });
const fmtDate = (s) => (s ? new Date(String(s).slice(0, 10) + "T12:00:00").toLocaleDateString(loc(), { day: "numeric", month: "short", year: "numeric" }) : "");
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

const RUN_STATUS = {
  draft: { label: "Being prepared", tone: "neutral" },
  review: { label: "Waiting for Ms Myriam", tone: "warn" },
  approved: { label: "Approved, to pay", tone: "info" },
  paid: { label: "Paid", tone: "ok" }
};
const METHOD = { bank: "Bank transfer", mobile_money: "Mobile money", cash: "Cash" };
const th = { textAlign: "left", padding: "8px 8px", fontSize: 12, color: COLORS.muted, fontWeight: 600, whiteSpace: "nowrap" };
const td = { padding: "8px 8px", borderTop: `1px solid ${COLORS.line}`, fontSize: 13.5, whiteSpace: "nowrap" };
const tdn = { ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" };
const otherDed = (l) => Number(l.total_deductions) - Number(l.its) - Number(l.cnps_emp) - Number(l.cmu_emp);

// Extra lines Mr Kouamé adds himself (10 Dec 2026): earnings, deductions or school charges.
const EXTRA_TYPES = [
  ["earning_taxed", "Earning (taxed)"], ["earning_untaxed", "Earning (not taxed)"],
  ["deduction", "Deduction from pay"], ["school", "School charge (not from pay)"]
];
function ExtrasEditor({ value, onChange, title, hint }) {
  const list = Array.isArray(value) ? value : [];
  const set = (i, k, v) => onChange(list.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <div style={{ marginTop: 14 }}>
      <p style={{ ...small, fontWeight: 600, color: COLORS.ink }}>{t(title)}</p>
      {hint && <p style={{ ...small, marginTop: 2 }}>{t(hint)}</p>}
      <p style={{ ...small, marginTop: 2 }}>{tx("The name is printed on the payslip, in English.", "Le libellé est imprimé sur le bulletin, en anglais : choisissez un libellé courant ou écrivez-le en anglais.")}</p>
      {list.map((x, i) => (
        <div key={i} style={{ ...row, marginTop: 6 }}>
          <select aria-label={t("Common lines")} style={{ ...input, width: 190, minHeight: 36 }} value="" onChange={(e) => { const c = COMMON_LINES.find((c) => c.en === e.target.value); if (c) onChange(list.map((y, j) => (j === i ? { ...y, label: c.en, type: c.type } : y))); }}>
            <option value="">{t("Common lines")}…</option>
            {COMMON_LINES.map((c) => <option key={c.en} value={c.en}>{LANG === "fr" ? `${c.fr} (${c.en})` : c.en}</option>)}
          </select>
          <input aria-label={t("Name on the payslip (English)")} title={t("Name on the payslip (English)")} style={{ ...input, flex: "1 1 160px", minHeight: 36 }} value={x.label || ""} maxLength={60} placeholder={t("Name on the payslip (English)")} onChange={(e) => set(i, "label", e.target.value)} />
          <select aria-label="Type" style={{ ...input, width: 200, minHeight: 36 }} value={x.type || "earning_taxed"} onChange={(e) => set(i, "type", e.target.value)}>
            {EXTRA_TYPES.map(([v, lb]) => <option key={v} value={v}>{t(lb)}</option>)}
          </select>
          <input aria-label="Amount (FCFA)" inputMode="numeric" style={{ ...input, width: 120, minHeight: 36 }} value={x.amount ?? ""} placeholder="FCFA" onChange={(e) => set(i, "amount", e.target.value)} />
          <button style={{ ...ghostBtn, color: COLORS.bad, minHeight: 36 }} onClick={() => onChange(list.filter((_, j) => j !== i))}>{t("Remove")}</button>
        </div>
      ))}
      <button style={{ ...ghostBtn, marginTop: 8 }} onClick={() => onChange([...list, { label: "", type: "earning_taxed", amount: "" }])}>{t("Add a line")}</button>
    </div>
  );
}
// Common lines: Mr Kouamé picks in French, the payslip shows the English name.
const COMMON_LINES = [
  { fr: "Prime", en: "Bonus", type: "earning_taxed" },
  { fr: "Prime de rendement", en: "Performance bonus", type: "earning_taxed" },
  { fr: "Heures supplémentaires", en: "Overtime", type: "earning_taxed" },
  { fr: "Indemnité de logement", en: "Housing allowance", type: "earning_taxed" },
  { fr: "Indemnité de responsabilité", en: "Responsibility allowance", type: "earning_taxed" },
  { fr: "Prime de fin d'année", en: "End-of-year bonus", type: "earning_taxed" },
  { fr: "Remboursement de frais", en: "Expense refund", type: "earning_untaxed" },
  { fr: "Remboursement de prêt", en: "Loan repayment", type: "deduction" },
  { fr: "Cotisation syndicale", en: "Union fee", type: "deduction" },
  { fr: "Retenue pour absence", en: "Absence deduction", type: "deduction" },
  { fr: "Mutuelle / assurance santé", en: "Health insurance", type: "deduction" }
];
const cleanExtras = (list) => (list || []).filter((x) => (x.label || "").trim() && digitsOnly(x.amount))
  .map((x) => ({ label: x.label.trim(), type: x.type || "earning_taxed", amount: digitsOnly(x.amount) }));

// Amounts the database calculates, which Mr Kouamé can replace by hand for one month.
const OVERRIDABLE = [
  ["cat_paid", "Basic salary paid"], ["add_paid", "Additional salary paid"], ["transport_paid", "Transport allowance paid"], ["other_paid", "Other allowance paid"],
  ["taxable", "Taxable pay"], ["gross", "Gross pay"], ["its_gross", "Salary tax (ITS)"], ["tax_credit", "Tax reduction for family parts"],
  ["cnps_emp", "CNPS pension, employee"], ["cmu_emp", "CMU, employee"],
  ["er_cnps", "CNPS pension, school"], ["er_pf", "Family benefits, school"], ["er_at", "Work accidents, school"],
  ["er_is", "Employer salary tax"], ["er_ta", "FDFP apprenticeship tax"], ["er_tfc", "FDFP training tax"], ["er_cmu", "CMU, school"]
];

export default function PayrollSection({ approver, accounts }) {
  const [view, setView] = useState("months");
  const [openRun, setOpenRun] = useState(null);
  const [lang, setLangState] = useState(() => {
    try { const v = localStorage.getItem("bs-payroll-lang"); if (v === "fr" || v === "en") return v; } catch { /* no storage */ }
    return approver ? "en" : "fr";
  });
  const setLang = (v) => { setLangState(v); try { localStorage.setItem("bs-payroll-lang", v); } catch { /* no storage */ } };
  LANG = lang;
  const langSwitch = (
    <div style={{ ...row, marginBottom: 10 }} role="group" aria-label="Language / Langue">
      <button style={lang === "fr" ? chipOn : chip} onClick={() => setLang("fr")}>Français</button>
      <button style={lang === "en" ? chipOn : chip} onClick={() => setLang("en")}>English</button>
      <span style={small}>{tx("Payslips are always sent to staff in English.", "Les bulletins sont toujours envoyés au personnel en anglais.")}</span>
    </div>
  );
  if (openRun) return <>{langSwitch}<RunView runId={openRun} approver={approver} onBack={() => setOpenRun(null)} /></>;
  return (
    <>
      {langSwitch}
      <div style={{ ...row, marginBottom: 12 }}>
        {[["months", "Months"], ["people", "People and pay"], ["advances", "Salary advances"], ["rates", "Rates and payslip"]].map(([id, label]) => (
          <button key={id} style={view === id ? chipOn : chip} onClick={() => setView(id)}>{t(label)}</button>
        ))}
      </div>
      {view === "months" && <Months onOpen={setOpenRun} />}
      {view === "people" && <People accounts={accounts} />}
      {view === "advances" && <Advances accounts={accounts} />}
      {view === "rates" && <Rates />}
    </>
  );
}

// ---------------------------------------------------------------- Months

function Months({ onOpen }) {
  const [runs, setRuns] = useState([]);
  const [totals, setTotals] = useState({});
  const [month, setMonth] = useState(() => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const [r, l] = await Promise.all([
      supabase.from("payroll_runs").select("*").order("period", { ascending: false }),
      supabase.from("payroll_lines").select("run_id, gross, net, er_total")
    ]);
    if (r.error || l.error) setError((r.error || l.error).message);
    setRuns(r.data || []);
    const t = {};
    (l.data || []).forEach((x) => {
      t[x.run_id] = t[x.run_id] || { gross: 0, net: 0, er: 0, people: 0 };
      t[x.run_id].gross += Number(x.gross); t[x.run_id].net += Number(x.net); t[x.run_id].er += Number(x.er_total); t[x.run_id].people += 1;
    });
    setTotals(t);
  }
  useEffect(() => { load(); }, []);

  async function create() {
    setError(""); setBusy(true);
    const { data, error } = await supabase.rpc("payroll_create_run", { p_period: `${month}-01` });
    setBusy(false);
    if (error) return setError(error.message);
    onOpen(data);
  }

  return (
    <>
      <section style={card}>
        <h3 style={h3}>{t("Prepare a month")}</h3>
        <p style={small}>{t("The Hub copies everyone's pay from \"People and pay\", counts check-ins for the specialists, and suggests deductions for lateness and absences without approved leave.")}</p>
        <div style={{ ...row, marginTop: 10 }}>
          <input type="month" aria-label="Month to prepare" style={{ ...input, maxWidth: 200 }} value={month} onChange={(e) => setMonth(e.target.value)} />
          <button style={primaryBtn} disabled={busy} onClick={create}>{busy ? t("Preparing…") : t("Prepare this month")}</button>
        </div>
        {error && <p style={{ ...small, color: COLORS.bad, marginTop: 8 }}>{error}</p>}
      </section>
      {runs.length === 0 && <p style={{ ...card, ...small }}>{t("No payroll months yet.")}</p>}
      {runs.map((r) => {
        const t2 = totals[r.id] || { gross: 0, net: 0, er: 0, people: 0 };
        const st = RUN_STATUS[r.status];
        return (
          <button key={r.id} onClick={() => onOpen(r.id)} style={{ ...card, width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit", display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <span>
              <strong style={{ fontSize: 16, color: COLORS.ink }}>{monthLabel(r.period)}</strong>
              <span style={{ ...small, display: "block", marginTop: 3 }}>{tx(`${t2.people} people · net to pay ${money(t2.net)} · cost to the school ${money(t2.gross + t2.er)}`, `${t2.people} personnes · net à payer ${money(t2.net)} · coût pour l'école ${money(t2.gross + t2.er)}`)}{r.pay_date ? ` · ${t("Paid").toLowerCase()} ${fmtDate(r.pay_date)}` : ""}</span>
            </span>
            <Pill tone={st.tone}>{t(st.label)}</Pill>
          </button>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------- One month

function RunView({ runId, approver, onBack }) {
  const [run, setRun] = useState(null);
  const [lines, setLines] = useState([]);
  const [sugs, setSugs] = useState([]);
  const [editLine, setEditLine] = useState(null);
  const [payDate, setPayDate] = useState(todayStr());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const [r, l, s] = await Promise.all([
      supabase.from("payroll_runs").select("*").eq("id", runId).single(),
      supabase.from("payroll_lines").select("*").eq("run_id", runId).order("kind").order("full_name"),
      supabase.from("payroll_suggestions").select("*").eq("run_id", runId).order("kind").order("work_date")
    ]);
    if (r.error || l.error || s.error) setError((r.error || l.error || s.error).message);
    setRun(r.data); setLines(l.data || []); setSugs(s.data || []);
    if (r.data?.pay_date) setPayDate(r.data.pay_date);
  }
  useEffect(() => { load(); }, [runId]);
  if (!run) return <p style={small}>{t("Loading…")}</p>;

  const editable = ["draft", "review"].includes(run.status);
  const st = RUN_STATUS[run.status];
  const open = sugs.filter((x) => x.status === "suggested");
  const nameOf = Object.fromEntries(lines.map((l) => [l.id, l.full_name]));
  const sum = (k, f = () => true) => lines.filter(f).reduce((a, l) => a + Number(l[k] || 0), 0);
  const emp = (l) => l.kind === "employee";

  async function act(action) {
    setError(""); setBusy(true);
    const { error } = await supabase.rpc("payroll_set_status", { p_run: runId, p_action: action, p_pay_date: action === "paid" || action === "paydate" ? payDate : null });
    setBusy(false);
    if (error) return setError(error.message);
    load();
  }
  async function refresh() {
    setBusy(true);
    const { error } = await supabase.rpc("payroll_refresh_run", { p_run: runId });
    setBusy(false);
    if (error) return setError(error.message);
    load();
  }
  async function removeRun() {
    if (!window.confirm(tx(`Delete the ${monthLabel(run.period)} payroll being prepared?`, `Supprimer la paie de ${monthLabel(run.period)} en préparation ?`))) return;
    const { error } = await supabase.from("payroll_runs").delete().eq("id", runId);
    if (error) return setError(error.message);
    onBack();
  }
  async function decide(sg, keep) {
    let amount = null;
    if (keep && sg.kind === "late") {
      const v = window.prompt(tx(`Deduction for ${nameOf[sg.line_id]} (FCFA)`, `Retenue pour ${nameOf[sg.line_id]} (FCFA)`), String(sg.amount));
      if (v === null) return;
      amount = digitsOnly(v);
    }
    const { error } = await supabase.rpc("payroll_decide_suggestion", { p_id: sg.id, p_keep: keep, p_amount: amount });
    if (error) return alert(error.message);
    load();
  }
  async function openSlip(l) {
    const [{ data }, { data: opts }] = await Promise.all([supabase.rpc("payroll_ytd", { p_line: l.id }), supabase.rpc("payroll_slip_options")]);
    showPayslip(l, run, (data || [])[0], opts || undefined);
  }

  if (editLine) return <LineForm line={editLine} onDone={() => { setEditLine(null); load(); }} />;

  return (
    <>
      <button style={{ ...ghostBtn, marginBottom: 12 }} onClick={onBack}><ChevronLeft size={14} /> All months</button>
      <section style={card}>
        <div style={{ ...row, justifyContent: "space-between" }}>
          <h3 style={{ ...h3, margin: 0, fontSize: 18 }}>{tx(`${monthLabel(run.period)} payroll`, `Paie de ${monthLabel(run.period)}`)}</h3>
          <Pill tone={st.tone}>{t(st.label)}</Pill>
        </div>
        <ol style={{ listStyle: "none", padding: 0, margin: "12px 0 0", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 6 }}>
          {[["draft", "1 · Prepared by Mr Kouamé"], ["review", "2 · Deductions reviewed"], ["approved", "3 · Approved by Ms Myriam"], ["paid", "4 · Paid, payslips sent"]].map(([k, t], i) => {
            const order = ["draft", "review", "approved", "paid"];
            const done = order.indexOf(run.status) > i || run.status === "paid";
            const now = run.status === k && run.status !== "paid";
            return <li key={k} style={{ padding: "8px 10px", borderRadius: 8, fontSize: 12.5, fontWeight: 600, background: done ? COLORS.okBg : now ? COLORS.warnBg : COLORS.neutralBg, color: done ? COLORS.ok : now ? COLORS.warn : COLORS.muted }}>{t}</li>;
          })}
        </ol>
        <div style={{ ...row, marginTop: 12 }}>
          {editable && <button style={ghostBtn} disabled={busy} onClick={refresh}>{t("Update from People and pay")}</button>}
          {run.status === "draft" && !approver && <button style={primaryBtn} disabled={busy} onClick={() => act("send")}>{t("Send to Ms Myriam")}</button>}
          {approver && editable && <button style={primaryBtn} disabled={busy || open.length > 0} onClick={() => act("approve")}>{open.length ? tx(`Decide ${open.length} deduction${open.length > 1 ? "s" : ""} first`, `${open.length} retenue(s) à décider d'abord`) : t("Approve payroll")}</button>}
          {approver && run.status === "approved" && <button style={ghostBtn} disabled={busy} onClick={() => act("reopen")}>{t("Reopen")}</button>}
          {run.status === "approved" && (
            <>
              <label style={{ ...small, display: "flex", alignItems: "center", gap: 6 }}>{t("Paid on")} <input type="date" style={{ ...input, maxWidth: 170 }} value={payDate} onChange={(e) => setPayDate(e.target.value)} /></label>
              <button style={primaryBtn} disabled={busy} onClick={() => { if (window.confirm(tx("Mark as paid? Each person will receive their payslip or statement on the Hub.", "Marquer comme payé ? Chaque personne recevra son bulletin ou son relevé sur le Hub."))) act("paid"); }}>{t("Mark as paid")}</button>
            </>
          )}
          {run.status === "paid" && (
            <>
              <label style={{ ...small, display: "flex", alignItems: "center", gap: 6 }}>{t("Payment date")} <input type="date" style={{ ...input, maxWidth: 170 }} value={payDate} onChange={(e) => setPayDate(e.target.value)} /></label>
              <button style={ghostBtn} disabled={busy || payDate === run.pay_date} onClick={() => act("paydate")}>{t("Change payment date")}</button>
            </>
          )}
          {run.status === "draft" && <button style={{ ...ghostBtn, color: COLORS.bad }} onClick={removeRun}>{t("Delete")}</button>}
        </div>
        {error && <p style={{ ...small, color: COLORS.bad, marginTop: 8 }}>{error}</p>}
      </section>

      {sugs.length > 0 && (
        <section style={card}>
          <h3 style={h3}>{t("Suggested deductions")}</h3>
          <p style={{ ...small, marginBottom: 8 }}>{t("From staff check-in. Nothing is deducted until Ms Myriam keeps it. Absences covered by approved leave are already left out.")}</p>
          {sugs.map((sg) => (
            <div key={sg.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "10px 0", borderTop: `1px solid ${COLORS.line}` }}>
              <span style={{ minWidth: 0, flex: "1 1 280px" }}>
                <strong>{nameOf[sg.line_id]}</strong> · {sg.kind === "late" ? tx(`late ${sg.minutes} minutes in total`, `en retard ${sg.minutes} minutes au total`) : tx(`absent ${fmtDate(sg.work_date)}`, `absent(e) le ${fmtDate(sg.work_date)}`)}
                <span style={{ ...small, display: "block" }}>{sg.detail}</span>
              </span>
              <span style={row}>
                <strong style={{ color: COLORS.bad }}>{sg.kind === "late" ? `−${money(sg.amount)}` : tx("−1 day's pay", "−1 jour de salaire")}</strong>
                {sg.status === "suggested" && approver && editable && (
                  <>
                    <button style={primaryBtn} onClick={() => decide(sg, true)}>{t("Keep")}</button>
                    <button style={ghostBtn} onClick={() => decide(sg, false)}>{t("Cancel")}</button>
                  </>
                )}
                {sg.status === "suggested" && !approver && <Pill tone="warn">{t("Ms Myriam decides")}</Pill>}
                {sg.status === "kept" && <Pill tone="bad">{t("Kept")}</Pill>}
                {sg.status === "cancelled" && <Pill tone="neutral">{t("Cancelled")}</Pill>}
                {sg.status !== "suggested" && approver && editable && <button style={{ ...ghostBtn, minHeight: 32, padding: "4px 10px" }} onClick={() => decide(sg, sg.status !== "kept")}>{sg.status === "kept" ? t("Cancel") : t("Keep")}</button>}
              </span>
            </div>
          ))}
        </section>
      )}

      <section style={{ ...card, padding: 0, overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr>
            <th style={th}>{t("Name")}</th><th style={th}>{t("Basis")}</th><th style={{ ...th, textAlign: "right" }}>{t("Gross")}</th><th style={{ ...th, textAlign: "right" }}>ITS</th>
            <th style={{ ...th, textAlign: "right" }}>CNPS</th><th style={{ ...th, textAlign: "right" }}>CMU</th><th style={{ ...th, textAlign: "right" }}>{t("Other")}</th>
            <th style={{ ...th, textAlign: "right" }}>{t("Net to pay")}</th><th style={{ ...th, textAlign: "right" }}>{t("School pays")}</th><th style={th}>{t("Paid by")}</th><th style={th}></th>
          </tr></thead>
          <tbody>
            {lines.map((l) => {
              const missing = l.kind === "employee" ? !(l.category_salary || l.additional_salary) : !(l.session_rate && l.sessions);
              return (
                <tr key={l.id}>
                  <td style={td}><strong>{l.full_name}</strong><span style={{ ...small, display: "block" }}>{l.kind === "provider" ? `${l.position || tx("Specialist", "Intervenant")} · ${tx("statement", "relevé")}` : l.position || tx("Employee", "Employé")}</span></td>
                  <td style={td}>{l.kind === "provider"
                    ? <>{l.sessions} × {num(l.session_rate)}<span style={{ ...small, display: "block" }}>{l.checkin_days} {tx(`check-in day${l.checkin_days === 1 ? "" : "s"}`, "jour(s) de pointage")}</span></>
                    : <>{Number(l.days_worked) - Number(l.absence_days)} {t("days")}{Number(l.absence_days) ? <span style={{ ...small, display: "block", color: COLORS.bad }}>−{Number(l.absence_days)} {tx("absent", "absence(s)")}</span> : null}</>}</td>
                  <td style={tdn}>{num(l.gross)}</td>
                  <td style={tdn}>{num(l.its)}</td>
                  <td style={tdn}>{num(l.cnps_emp)}</td>
                  <td style={tdn}>{num(l.cmu_emp)}</td>
                  <td style={tdn}>{num(otherDed(l))}</td>
                  <td style={{ ...tdn, fontWeight: 700 }}>{num(l.net)}</td>
                  <td style={tdn}>{num(l.er_total)}</td>
                  <td style={td}>{t(METHOD[l.pay_method])}</td>
                  <td style={td}><span style={row}>
                    {missing && <Pill tone="warn">{t("Pay missing")}</Pill>}
                    {editable && <button style={{ ...ghostBtn, minHeight: 32, padding: "4px 10px" }} onClick={() => setEditLine(l)}>{t("Edit")}</button>}
                    <button style={{ ...ghostBtn, minHeight: 32, padding: "4px 10px" }} onClick={() => openSlip(l)}><FileText size={13} /> {l.kind === "provider" ? t("Statement") : t("Payslip")}</button>
                  </span></td>
                </tr>
              );
            })}
            <tr>
              <td style={{ ...td, fontWeight: 700 }}>{t("Totals")}</td><td style={td}></td>
              <td style={{ ...tdn, fontWeight: 700 }}>{num(sum("gross"))}</td><td style={{ ...tdn, fontWeight: 700 }}>{num(sum("its"))}</td>
              <td style={{ ...tdn, fontWeight: 700 }}>{num(sum("cnps_emp"))}</td><td style={{ ...tdn, fontWeight: 700 }}>{num(sum("cmu_emp"))}</td>
              <td style={{ ...tdn, fontWeight: 700 }}>{num(lines.reduce((t, l) => t + otherDed(l), 0))}</td>
              <td style={{ ...tdn, fontWeight: 700 }}>{num(sum("net"))}</td><td style={{ ...tdn, fontWeight: 700 }}>{num(sum("er_total"))}</td><td style={td}></td><td style={td}></td>
            </tr>
          </tbody>
        </table>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12 }}>
        <section style={cardToken}>
          <h3 style={h3}>{tx(`To declare for ${monthLabel(run.period)}`, `À déclarer pour ${monthLabel(run.period)}`)}</h3>
          {[["ITS withheld from employees", sum("its")], ["Employer salary tax (IS 1.2%)", sum("er_is")],
            ["CNPS pension (6.3% + 7.7%)", sum("cnps_emp") + sum("er_cnps")], ["CNPS family benefits + maternity (5.75%)", sum("er_pf")],
            ["CNPS work accidents (3%)", sum("er_at")], ["FDFP (0.4% + 0.6%)", sum("er_ta") + sum("er_tfc")], ["CMU (500 + 500)", sum("cmu_emp") + sum("er_cmu")]].map(([lb, v]) => (
            <div key={lb} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "6px 0", borderTop: `1px solid ${COLORS.line}`, fontSize: 14 }}><span>{t(lb)}</span><strong style={{ fontVariantNumeric: "tabular-nums" }}>{money(v)}</strong></div>
          ))}
          <p style={{ ...small, marginTop: 8 }}>{t("Employees only. Specialists' statements have nothing withheld.")}</p>
        </section>
        <section style={cardToken}>
          <h3 style={h3}>{t("Net to pay, by method")}</h3>
          {Object.entries(METHOD).map(([k, lb]) => (
            <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "6px 0", borderTop: `1px solid ${COLORS.line}`, fontSize: 14 }}><span>{t(lb)}</span><strong style={{ fontVariantNumeric: "tabular-nums" }}>{money(sum("net", (l) => l.pay_method === k))}</strong></div>
          ))}
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "6px 0", borderTop: `1px solid ${COLORS.line}`, fontSize: 14 }}><span>{t("Cost to the school (gross + charges)")}</span><strong>{money(sum("gross") + sum("er_total"))}</strong></div>
          <p style={{ ...small, marginTop: 8 }}>{lines.filter(emp).length} {tx("payslips", "bulletins")} · {lines.filter((l) => !emp(l)).length} {tx("statements", "relevés")}</p>
        </section>
      </div>
    </>
  );
}

function LineForm({ line, onDone }) {
  const isProvider = line.kind === "provider";
  const [f, setF] = useState({
    days_worked: String(line.days_worked), sessions: String(line.sessions),
    advance_recovered: String(line.advance_recovered || ""), other_deduction: String(line.other_deduction || ""),
    other_deduction_label: line.other_deduction_label || ""
  });
  const [extras, setExtras] = useState(line.extras || []);
  const [ov, setOv] = useState(Object.fromEntries(Object.entries(line.overrides || {}).map(([k, v]) => [k, String(v)])));
  const [showOv, setShowOv] = useState(Object.keys(line.overrides || {}).length > 0);
  const [error, setError] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save() {
    const body = {
      advance_recovered: digitsOnly(f.advance_recovered), other_deduction: digitsOnly(f.other_deduction),
      other_deduction_label: f.other_deduction_label.trim() || null,
      extras: cleanExtras(extras),
      overrides: Object.fromEntries(Object.entries(ov).filter(([, v]) => String(v).trim() !== "").map(([k, v]) => [k, digitsOnly(v)]))
    };
    if (isProvider) body.sessions = digitsOnly(f.sessions);
    else body.days_worked = Math.min(31, Number(String(f.days_worked).replace(",", ".")) || 0);
    const { error } = await supabase.from("payroll_lines").update(body).eq("id", line.id);
    if (error) return setError(error.message);
    onDone();
  }
  return (
    <section style={card}>
      <h3 style={h3}>{line.full_name}</h3>
      <p style={small}>{isProvider ? tx(`Sessions at ${money(line.session_rate)}. ${line.checkin_days} check-in day(s) this month.`, `Séances à ${money(line.session_rate)}. ${line.checkin_days} jour(s) de pointage ce mois.`) : tx("Salary, transport and allowances come from People and pay. Change them there, then press Update.", "Le salaire, le transport et les indemnités viennent de Personnel et salaires. Modifiez-les là, puis appuyez sur Mettre à jour.")}</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0 16px" }}>
        {isProvider
          ? <div><label style={label} htmlFor="pl-sess">{t("Sessions this month")}</label><input id="pl-sess" inputMode="numeric" style={input} value={f.sessions} onChange={set("sessions")} /></div>
          : <div><label style={label} htmlFor="pl-days">{t("Days paid (out of 30)")}</label><input id="pl-days" inputMode="decimal" style={input} value={f.days_worked} onChange={set("days_worked")} /></div>}
        <div><label style={label} htmlFor="pl-adv">{t("Advance recovered (FCFA)")}</label><input id="pl-adv" inputMode="numeric" style={input} value={f.advance_recovered} onChange={set("advance_recovered")} /></div>
        <div><label style={label} htmlFor="pl-oth">{t("Other deduction (FCFA)")}</label><input id="pl-oth" inputMode="numeric" style={input} value={f.other_deduction} onChange={set("other_deduction")} /></div>
        <div><label style={label} htmlFor="pl-othl">{t("Other deduction, reason (in English, shown on the payslip)")}</label><input id="pl-othl" style={input} value={f.other_deduction_label} maxLength={80} onChange={set("other_deduction_label")} /></div>
      </div>
      {(line.person_extras || []).length > 0 && <p style={{ ...small, marginTop: 12 }}>{tx("Regular lines from People and pay:", "Lignes régulières de Personnel et salaires :")} {(line.person_extras || []).map((x) => `${x.label} ${num(x.amount)}`).join(" · ")}</p>}
      <ExtrasEditor value={extras} onChange={setExtras} title="Extra lines for this month only" hint="For example a bonus, a one-off allowance or a deduction. They appear on this month's payslip." />
      {!isProvider && (
        <div style={{ marginTop: 14 }}>
          <button style={ghostBtn} onClick={() => setShowOv(!showOv)}>{showOv ? t("Hide") : t("Change a calculated amount")}</button>
          {showOv && (
            <>
              <p style={{ ...small, marginTop: 6 }}>{t("Leave a box empty to keep the Hub's calculation. A number you type replaces it for this month only.")}</p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0 16px" }}>
                {OVERRIDABLE.map(([k, lb]) => (
                  <div key={k}><label style={label} htmlFor={`ov-${k}`}>{t(lb)} <span style={{ fontWeight: 400 }}>({tx("now", "actuellement")} {num(line[k])})</span></label>
                    <input id={`ov-${k}`} inputMode="numeric" style={input} value={ov[k] ?? ""} placeholder={t("Automatic")} onChange={(e) => setOv({ ...ov, [k]: e.target.value })} /></div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      {!isProvider && <p style={{ ...small, marginTop: 8 }}>{t("Days paid: 30 for a full month. A person who started during the month gets the days from their start date. Absences Ms Myriam keeps are taken off separately.")}</p>}
      {error && <p style={{ ...small, color: COLORS.bad, marginTop: 8 }}>{error}</p>}
      <div style={{ ...row, marginTop: 12 }}><button style={primaryBtn} onClick={save}>{t("Save")}</button><button style={ghostBtn} onClick={onDone}>{t("Cancel")}</button></div>
    </section>
  );
}

// ---------------------------------------------------------------- People

const EMPTY_PERSON = { full_name: "", kind: "employee", employee_no: "", position: "", category_label: "", category_salary: "", additional_salary: "", transport: "30000", other_allowance: "", other_allowance_label: "", session_rate: "", cnps_no: "", family_parts: "1", contract_start: "", pay_method: "bank", pay_account_id: "", pay_details: "", active: true };

function People({ accounts }) {
  const [people, setPeople] = useState([]);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState("");
  async function load() {
    const { data, error } = await supabase.from("payroll_people").select("*").order("active", { ascending: false }).order("kind").order("full_name");
    if (error) setError(error.message);
    setPeople(data || []);
  }
  useEffect(() => { load(); }, []);
  if (edit) return <PersonForm person={edit} accounts={accounts} onDone={() => { setEdit(null); load(); }} />;
  return (
    <>
      <div style={{ ...row, justifyContent: "space-between", marginBottom: 12 }}>
        <p style={small}>{t("Everyone paid by the school. Staff without a Hub account (driver, cook, cleaners, guard) can be added by name.")}</p>
        <button style={primaryBtn} onClick={() => setEdit(EMPTY_PERSON)}>{t("Add a person")}</button>
      </div>
      {error && <p style={{ ...card, color: COLORS.bad }}>{error}</p>}
      {people.map((p) => {
        const missing = p.kind === "employee" ? !(p.category_salary || p.additional_salary) : !p.session_rate;
        return (
          <button key={p.id} onClick={() => setEdit(p)} style={{ ...card, width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit", display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", opacity: p.active ? 1 : 0.6 }}>
            <span>
              <strong style={{ fontSize: 15, color: COLORS.ink }}>{p.full_name}</strong>
              <span style={{ ...small, display: "block", marginTop: 2 }}>{[p.position, p.kind === "provider" ? t("Statement (service provider)") : t("Payslip"), p.profile_id ? t("Hub account") : t("No Hub account")].filter(Boolean).join(" · ")}</span>
            </span>
            <span style={row}>
              {missing && <Pill tone="warn">{t("Pay to fill in")}</Pill>}
              {!p.active && <Pill tone="neutral">{t("Not paid now")}</Pill>}
              <strong style={{ fontVariantNumeric: "tabular-nums" }}>{p.kind === "provider" ? `${money(p.session_rate)} / ${tx("session", "séance")}` : money(Number(p.category_salary) + Number(p.additional_salary))}</strong>
            </span>
          </button>
        );
      })}
    </>
  );
}

function PersonForm({ person, accounts, onDone }) {
  const s = (v) => (v === null || v === undefined ? "" : String(v));
  const [f, setF] = useState(Object.fromEntries(Object.entries({ ...EMPTY_PERSON, ...person }).map(([k, v]) => [k, typeof v === "boolean" ? v : s(v)])));
  const [extras, setExtras] = useState(person.extras || []);
  const [error, setError] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const isProvider = f.kind === "provider";
  async function save() {
    setError("");
    if (!f.full_name.trim()) return setError(t("Enter the name."));
    const body = {
      full_name: f.full_name.trim(), kind: f.kind, employee_no: f.employee_no.trim() || null, position: f.position.trim() || null,
      category_label: f.category_label.trim() || null, category_salary: digitsOnly(f.category_salary), additional_salary: digitsOnly(f.additional_salary),
      transport: digitsOnly(f.transport), other_allowance: digitsOnly(f.other_allowance), other_allowance_label: f.other_allowance_label.trim() || null,
      session_rate: digitsOnly(f.session_rate), cnps_no: f.cnps_no.trim() || null,
      family_parts: Math.min(5, Math.max(1, Number(String(f.family_parts).replace(",", ".")) || 1)),
      contract_start: f.contract_start || null, pay_method: f.pay_method, pay_account_id: f.pay_account_id || null,
      pay_details: f.pay_details.trim() || null, active: !!f.active, extras: cleanExtras(extras), updated_at: new Date().toISOString()
    };
    const res = person.id ? await supabase.from("payroll_people").update(body).eq("id", person.id) : await supabase.from("payroll_people").insert(body);
    if (res.error) return setError(res.error.message);
    onDone();
  }
  const field = (k, lb, props = {}) => (<div><label style={label} htmlFor={`pp-${k}`}>{t(lb)}</label><input id={`pp-${k}`} style={input} value={f[k]} onChange={set(k)} {...props} /></div>);
  return (
    <section style={card}>
      <h3 style={h3}>{person.id ? person.full_name : t("Add a person")}</h3>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "0 16px" }}>
        {field("full_name", "Full name")}
        <div><label style={label} htmlFor="pp-kind">{t("Paid with")}</label>
          <select id="pp-kind" style={input} value={f.kind} onChange={set("kind")}>
            <option value="employee">{t("Payslip (employee)")}</option><option value="provider">{t("Statement (part-time specialist)")}</option>
          </select></div>
        {field("position", isProvider ? t("Service (e.g. Music)") : t("Position"))}
        {!isProvider && field("employee_no", "Employee no.")}
        {!isProvider && field("category_label", "Category (e.g. Agents de maîtrise 8 A)")}
        {!isProvider && field("category_salary", "701 Category salary (FCFA / month)", { inputMode: "numeric" })}
        {!isProvider && field("additional_salary", "702 Additional salary (FCFA / month)", { inputMode: "numeric" })}
        {!isProvider && field("transport", "Transport allowance (FCFA / month, not taxed)", { inputMode: "numeric" })}
        {!isProvider && field("other_allowance", "Other allowance (FCFA / month, taxed)", { inputMode: "numeric" })}
        {!isProvider && field("other_allowance_label", "Other allowance, name (in English, shown on the payslip)")}
        {isProvider && field("session_rate", "Rate per session (FCFA)", { inputMode: "numeric" })}
        {!isProvider && field("cnps_no", "CNPS no.")}
        {!isProvider && field("family_parts", "Family parts for ITS (1 to 5)", { inputMode: "decimal" })}
        {field("contract_start", "Contract start", { type: "date" })}
        <div><label style={label} htmlFor="pp-method">{t("Paid by")}</label>
          <select id="pp-method" style={input} value={f.pay_method} onChange={set("pay_method")}>
            <option value="bank">{t("Bank transfer")}</option><option value="mobile_money">{t("Mobile money")}</option><option value="cash">{t("Cash")}</option>
          </select></div>
        <div><label style={label} htmlFor="pp-acc">{t("Paid from")}</label>
          <select id="pp-acc" style={input} value={f.pay_account_id} onChange={set("pay_account_id")}>
            <option value="">{t("Choose…")}</option>
            {accounts.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select></div>
        {field("pay_details", "Bank account or phone number (for Mr Kouamé)")}
      </div>
      <ExtrasEditor value={extras} onChange={setExtras} title="Other lines every month" hint="For example a housing allowance, a loan repayment or a union fee. Added to each new month; press Update on a month already started." />
      <label style={{ ...small, display: "flex", gap: 8, alignItems: "center", marginTop: 12 }}>
        <input type="checkbox" checked={!!f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Paid this month (untick for someone who has left)
      </label>
      {error && <p style={{ ...small, color: COLORS.bad, marginTop: 8 }}>{error}</p>}
      <div style={{ ...row, marginTop: 12 }}><button style={primaryBtn} onClick={save}>{t("Save")}</button><button style={ghostBtn} onClick={onDone}>{t("Cancel")}</button></div>
    </section>
  );
}

// ---------------------------------------------------------------- Advances

function Advances({ accounts }) {
  const [people, setPeople] = useState([]);
  const [list, setList] = useState([]);
  const [bal, setBal] = useState({});
  const [f, setF] = useState({ person_id: "", given_on: todayStr(), amount: "", account_id: "", note: "" });
  const [error, setError] = useState("");
  async function load() {
    const [p, a, b] = await Promise.all([
      supabase.from("payroll_people").select("id, full_name").eq("active", true).order("full_name"),
      supabase.from("payroll_advances").select("*").order("given_on", { ascending: false }),
      supabase.rpc("payroll_advance_balances")
    ]);
    if (p.error || a.error || b.error) setError((p.error || a.error || b.error).message);
    setPeople(p.data || []); setList(a.data || []);
    setBal(Object.fromEntries((b.data || []).map((x) => [x.person_id, x])));
  }
  useEffect(() => { load(); }, []);
  const nameOf = Object.fromEntries(people.map((p) => [p.id, p.full_name]));
  async function add() {
    setError("");
    if (!f.person_id || !digitsOnly(f.amount)) return setError(t("Choose the person and enter the amount."));
    const { error } = await supabase.from("payroll_advances").insert({ person_id: f.person_id, given_on: f.given_on, amount: digitsOnly(f.amount), account_id: f.account_id || null, note: f.note.trim() || null });
    if (error) return setError(error.message);
    setF({ ...f, amount: "", note: "" }); load();
  }
  const outstanding = Object.values(bal).filter((b) => Number(b.outstanding) > 0);
  return (
    <>
      <section style={card}>
        <h3 style={h3}>{t("Record an advance")}</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "0 12px" }}>
          <div><label style={label} htmlFor="ad-p">{t("Person")}</label><select id="ad-p" style={input} value={f.person_id} onChange={(e) => setF({ ...f, person_id: e.target.value })}><option value="">{t("Choose…")}</option>{people.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></div>
          <div><label style={label} htmlFor="ad-d">{t("Date")}</label><input id="ad-d" type="date" style={input} value={f.given_on} onChange={(e) => setF({ ...f, given_on: e.target.value })} /></div>
          <div><label style={label} htmlFor="ad-a">{t("Amount (FCFA)")}</label><input id="ad-a" inputMode="numeric" style={input} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>
          <div><label style={label} htmlFor="ad-acc">{t("Paid from")}</label><select id="ad-acc" style={input} value={f.account_id} onChange={(e) => setF({ ...f, account_id: e.target.value })}><option value="">{t("Choose…")}</option>{accounts.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
          <div><label style={label} htmlFor="ad-n">{t("Note")}</label><input id="ad-n" style={input} value={f.note} maxLength={300} onChange={(e) => setF({ ...f, note: e.target.value })} /></div>
        </div>
        {error && <p style={{ ...small, color: COLORS.bad, marginTop: 8 }}>{error}</p>}
        <button style={{ ...primaryBtn, marginTop: 12 }} onClick={add}>{t("Save advance")}</button>
        <p style={{ ...small, marginTop: 8 }}>{t("To recover it, enter the amount in \"Advance recovered\" on the person's line when preparing a month.")}</p>
      </section>
      <section style={card}>
        <h3 style={h3}>{t("Still to recover")}</h3>
        {outstanding.length === 0 && <p style={small}>{t("Nothing outstanding.")}</p>}
        {outstanding.map((b) => (
          <div key={b.person_id} style={{ display: "flex", justifyContent: "space-between", padding: "7px 0", borderTop: `1px solid ${COLORS.line}`, fontSize: 14 }}>
            <span>{nameOf[b.person_id] || t("Former staff")} <span style={small}>{tx(`given ${money(b.given)} · recovered ${money(b.recovered)}`, `donné ${money(b.given)} · récupéré ${money(b.recovered)}`)}</span></span><strong>{money(b.outstanding)}</strong>
          </div>
        ))}
      </section>
      <section style={card}>
        <h3 style={h3}>{t("All advances")}</h3>
        {list.map((a) => (
          <div key={a.id} style={{ display: "flex", justifyContent: "space-between", padding: "7px 0", borderTop: `1px solid ${COLORS.line}`, fontSize: 14 }}>
            <span>{fmtDate(a.given_on)} · {nameOf[a.person_id] || t("Former staff")}{a.note ? <span style={{ ...small, display: "block" }}>{a.note}</span> : null}</span><strong>{money(a.amount)}</strong>
          </div>
        ))}
      </section>
    </>
  );
}

// ---------------------------------------------------------------- Rates

function Rates() {
  const [s, setS] = useState(null);
  const [f, setF] = useState(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const load = () => supabase.from("payroll_settings").select("*").eq("id", 1).single().then(({ data, error }) => {
    if (error) setError(error.message);
    setS(data);
    if (data) setF({ ...Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === "number" ? String(v) : v])), its_brackets: (data.its_brackets || []).map(([hi, r]) => ({ hi: hi == null ? "" : String(hi), rate: String(r) })) });
  });
  useEffect(() => { load(); }, []);
  if (!s || !f) return <p style={small}>{error || "Loading…"}</p>;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const dec = (v) => Number(String(v).replace(",", ".")) || 0;
  async function save() {
    setError(""); setMsg("");
    const br = f.its_brackets.filter((b) => b.rate !== "");
    const body = {
      cnps_emp_rate: dec(f.cnps_emp_rate), cnps_er_rate: dec(f.cnps_er_rate), cnps_ceiling: digitsOnly(f.cnps_ceiling),
      pf_rate: dec(f.pf_rate), at_rate: dec(f.at_rate), small_ceiling: digitsOnly(f.small_ceiling), is_er_rate: dec(f.is_er_rate),
      fdfp_ta_rate: dec(f.fdfp_ta_rate), fdfp_tfc_rate: dec(f.fdfp_tfc_rate), cmu_emp: digitsOnly(f.cmu_emp), cmu_er: digitsOnly(f.cmu_er),
      ricf_half_part: digitsOnly(f.ricf_half_part), days_basis: dec(f.days_basis) || 30, hours_basis: dec(f.hours_basis) || 173.33,
      its_brackets: br.map((b, i) => [i === br.length - 1 && b.hi === "" ? null : digitsOnly(b.hi), dec(b.rate)]),
      slip_show_how: !!f.slip_show_how, slip_show_school: !!f.slip_show_school, slip_show_ytd: !!f.slip_show_ytd,
      slip_show_signatures: !!f.slip_show_signatures, slip_note: (f.slip_note || "").trim() || null, updated_at: new Date().toISOString()
    };
    const { error } = await supabase.from("payroll_settings").update(body).eq("id", 1);
    if (error) return setError(error.message);
    setMsg(t("Saved. Months being prepared use the new rates after you press Update on them. Approved months do not change."));
    load();
  }
  const fld = (k, lb, unit) => (
    <div><label style={label} htmlFor={`rt-${k}`}>{t(lb)}</label>
      <div style={row}><input id={`rt-${k}`} inputMode="decimal" style={{ ...input, flex: 1 }} value={f[k] ?? ""} onChange={set(k)} /><span style={small}>{t(unit)}</span></div></div>
  );
  const tick = (k, lb) => (
    <label style={{ ...row, fontSize: 14, padding: "6px 0" }}><input type="checkbox" checked={!!f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} /> {t(lb)}</label>
  );
  const setBr = (i, k, v) => setF({ ...f, its_brackets: f.its_brackets.map((b, j) => (j === i ? { ...b, [k]: v } : b)) });
  return (
    <>
      <section style={card}>
        <h3 style={h3}>{t("What the payslip shows")}</h3>
        <p style={{ ...small, marginBottom: 6 }}>{t("Earnings, deductions and net pay (at the bottom) are always shown.")}</p>
        {tick("slip_show_how", "How each amount is worked out (rates and bases)")}
        {tick("slip_show_school", "What the school pays on top of the salary (CNPS, taxes)")}
        {tick("slip_show_ytd", "Totals since January (year to date)")}
        {tick("slip_show_signatures", "Signature lines")}
        <label style={label} htmlFor="rt-note">{t("Note at the bottom of every payslip (optional)")}</label>
        <input id="rt-note" style={input} value={f.slip_note || ""} maxLength={200} onChange={set("slip_note")} />
      </section>
      <section style={card}>
        <h3 style={h3}>{t("Rates")}</h3>
        <p style={{ ...small, marginBottom: 8 }}>{t("Mr Kouamé can change any rate. Check a payslip after a change.")}</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "0 16px" }}>
          {fld("cnps_emp_rate", "CNPS pension, employee", "%")}
          {fld("cnps_er_rate", "CNPS pension, school", "%")}
          {fld("cnps_ceiling", "CNPS pension ceiling", "FCFA")}
          {fld("pf_rate", "Family benefits + maternity, school", "%")}
          {fld("at_rate", "Work accidents, school", "%")}
          {fld("small_ceiling", "Ceiling for family benefits and work accidents", "FCFA")}
          {fld("is_er_rate", "Employer salary tax (IS)", "%")}
          {fld("fdfp_ta_rate", "FDFP apprenticeship tax", "%")}
          {fld("fdfp_tfc_rate", "FDFP continuing training", "%")}
          {fld("cmu_emp", "CMU, employee", "FCFA")}
          {fld("cmu_er", "CMU, school", "FCFA")}
          {fld("ricf_half_part", "ITS tax reduction per half part", "FCFA")}
          {fld("days_basis", "Days in a full month", "days")}
          {fld("hours_basis", "Hours in a month (lateness)", "hours")}
        </div>
        <p style={{ ...small, fontWeight: 600, color: COLORS.ink, marginTop: 14 }}>{t("ITS scale (per month, on taxable pay)")}</p>
        {f.its_brackets.map((b, i) => (
          <div key={i} style={{ ...row, marginTop: 6 }}>
            <span style={{ ...small, width: 90 }}>{i === 0 ? t("From 0") : tx(`From ${num(digitsOnly(f.its_brackets[i - 1].hi) + 1)}`, `De ${num(digitsOnly(f.its_brackets[i - 1].hi) + 1)}`)}</span>
            <input aria-label={tx("Up to (FCFA)", "Jusqu'à (FCFA)")} inputMode="numeric" style={{ ...input, width: 140, minHeight: 36 }} value={b.hi} placeholder={t("and above")} onChange={(e) => setBr(i, "hi", e.target.value)} />
            <input aria-label="Rate (%)" inputMode="decimal" style={{ ...input, width: 80, minHeight: 36 }} value={b.rate} onChange={(e) => setBr(i, "rate", e.target.value)} /><span style={small}>%</span>
            <button style={{ ...ghostBtn, color: COLORS.bad, minHeight: 36 }} onClick={() => setF({ ...f, its_brackets: f.its_brackets.filter((_, j) => j !== i) })}>{t("Remove")}</button>
          </div>
        ))}
        <button style={{ ...ghostBtn, marginTop: 8 }} onClick={() => setF({ ...f, its_brackets: [...f.its_brackets, { hi: "", rate: "" }] })}>{t("Add a band")}</button>
        <p style={{ ...small, marginTop: 4 }}>{t("Leave \"Up to\" empty on the last band.")}</p>
      </section>
      {error && <p style={{ ...small, color: COLORS.bad, marginBottom: 8 }}>{error}</p>}
      {msg && <p style={{ ...small, marginBottom: 8 }}>{msg}</p>}
      <div style={row}><button style={primaryBtn} onClick={save}>{t("Save")}</button><button style={ghostBtn} onClick={() => { setMsg(""); load(); }}>{t("Undo changes")}</button></div>
    </>
  );
}

// ---------------------------------------------------------------- My payslips (every staff member)

export function MyPayslips({ profile }) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    if (!profile?.id) return;
    supabase.from("payroll_lines").select("*, payroll_runs!inner(id, period, pay_date, status)").eq("profile_id", profile.id).eq("payroll_runs.status", "paid")
      .then(({ data }) => setItems((data || []).sort((a, b) => String(b.payroll_runs.period).localeCompare(String(a.payroll_runs.period)))));
  }, [profile?.id]);
  async function open(l) {
    const [{ data }, { data: opts }] = await Promise.all([supabase.rpc("payroll_ytd", { p_line: l.id }), supabase.rpc("payroll_slip_options")]);
    supabase.rpc("payroll_mark_viewed", { p_line: l.id });
    showPayslip(l, l.payroll_runs, (data || [])[0], opts || undefined);
  }
  return (
    <div style={{ padding: "16px 16px 90px", maxWidth: 820, margin: "0 auto" }}>
      <p className="bsf-eyebrow">HR</p>
      <h2 style={{ margin: "0 0 4px", fontSize: 20, fontWeight: 700, color: COLORS.ink }}>My payslips</h2>
      <p style={{ ...small, marginBottom: 12 }}>Only you can see your payslips. Print them or save them as PDF.</p>
      {items === null && <p style={small}>Loading…</p>}
      {items && items.length === 0 && <p style={{ ...card, ...small }}>No payslip yet.</p>}
      {(items || []).map((l) => (
        <button key={l.id} onClick={() => open(l)} style={{ ...card, width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit", display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
          <span>
            <strong style={{ fontSize: 15, color: COLORS.ink }}>{monthLabel(l.payroll_runs.period)}</strong>
            <span style={{ ...small, display: "block", marginTop: 2 }}>{l.kind === "provider" ? "Statement of sessions" : "Payslip"} · paid {fmtDate(l.payroll_runs.pay_date)}</span>
          </span>
          <strong style={{ fontVariantNumeric: "tabular-nums" }}>{money(l.net)}</strong>
        </button>
      ))}
    </div>
  );
}



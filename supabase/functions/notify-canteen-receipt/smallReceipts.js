// Canteen and school bus receipts: half a page (Myri, 23 Dec 2026).
// Turns a payment row into what the shared receipt design (receiptHtml.js) needs.
// No imports: the receipt emails use a copy of this file.
const EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const METHOD_FR = { Cash: "Espèces", Cheque: "Chèque", "Bank transfer": "Virement bancaire", "Direct deposit": "Versement bancaire" };
const ZONES = { bassam: "Grand-Bassam", modeste: "Modeste", rosier: "Rosier", yaou: "Yaou" };
const PASS = { day: ["one day", "une journée"], week: ["one week", "une semaine"], month: ["one month", "un mois"], term: ["one term", "un trimestre"], year: ["full year", "année entière"] };
const both = (m) => (m ? (METHOD_FR[m] ? `${m} / ${METHOD_FR[m]}` : m) : "");
const parts = (iso) => String(iso).slice(0, 10).split("-").map(Number);
const dmy = (iso) => { const [y, m, d] = parts(iso); return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`; };
const today = () => new Date().toISOString();

export function canteenReceipt(p, student) {
  const [y, m] = parts(p.start_date);
  const w = PASS[p.pass_type] || [p.pass_type, p.pass_type];
  const month = p.pass_type === "month";
  return {
    half: true, title: "Canteen receipt", titleFr: "Reçu de cantine",
    no: `BIS-C-${String(p.receipt_no ?? 0).padStart(4, "0")}`, date: p.paid_at || today(),
    student: student?.full_name || "", grade: student?.grade || "", method: both(p.method),
    period: p.start_date === p.end_date ? dmy(p.start_date) : `${dmy(p.start_date)} – ${dmy(p.end_date)}`,
    items: [{ en: `Canteen, ${month ? `${EN[m - 1]} ${y}` : w[0]}`, fr: `Cantine, ${month ? `${FR[m - 1]} ${y}` : w[1]}`, amount: p.amount }],
    total: p.amount
  };
}

export function busReceipt(p, student) {
  const [y, m] = parts(p.month);
  return {
    half: true, title: "School bus receipt", titleFr: "Reçu de transport scolaire",
    no: `BIS-T-${String(p.receipt_no ?? 0).padStart(4, "0")}`, date: p.paid_at || today(),
    student: student?.full_name || "", grade: student?.grade || "", method: both(p.method),
    area: ZONES[p.zone] || p.zone,
    items: [{ en: `School bus, ${EN[m - 1]} ${y}`, fr: `Transport scolaire, ${FR[m - 1]} ${y}`, amount: p.amount }],
    total: p.amount
  };
}

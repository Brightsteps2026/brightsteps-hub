// Printable payslip (employees) and statement of sessions (part-time specialists).
// Layout approved by Myri on 7 Dec 2026 (the "Payslip template" design): school logo,
// employer and employee boxes, one table in the DAF Expert order with the school's share,
// net pay, year to date, leave and signatures. Staff documents are English only.
import { schoolLogoNow } from "./schoolLogo";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const n = (v) => (v || v === 0 ? Math.round(Number(v)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",") : "");
const nz = (v) => (Number(v) ? n(v) : "");
const day = (s) => (s ? new Date(String(s).slice(0, 10) + "T12:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");
const monthName = (period) => new Date(String(period).slice(0, 10) + "T12:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" });
const METHOD = { bank: "Bank transfer", mobile_money: "Mobile money", cash: "Cash" };

const EMPLOYER = {
  name: "BrightSteps International School",
  address: "Mockeyville, Grand-Bassam, Côte d'Ivoire",
  phone: "07 87 01 02 70",
  ncc: "2404952J",
  cnps: "488583"
};

// Amount in words (English), for the "Amount in words" line.
function words(num) {
  num = Math.round(Number(num) || 0);
  if (num === 0) return "zero";
  const ones = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  const under1000 = (x) => {
    const h = Math.floor(x / 100), r = x % 100;
    const parts = [];
    if (h) parts.push(ones[h] + " hundred");
    if (r) parts.push(r < 20 ? ones[r] : tens[Math.floor(r / 10)] + (r % 10 ? "-" + ones[r % 10] : ""));
    return parts.join(" and ");
  };
  const out = [];
  [[1e9, "billion"], [1e6, "million"], [1e3, "thousand"]].forEach(([v, w]) => {
    if (num >= v) { out.push(under1000(Math.floor(num / v)) + " " + w); num %= v; }
  });
  if (num) out.push(under1000(num));
  return out.join(" ");
}

const STYLE = `
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Inter, "Work Sans", Arial, sans-serif; color: #1B2A4A; font-size: 11.5px; }
  .page { max-width: 186mm; margin: 0 auto; display: flex; flex-direction: column; gap: 10px; }
  .k { color: #5A6275; }
  .head { display: flex; justify-content: space-between; align-items: center; padding-bottom: 10px; border-bottom: 2px solid #801524; }
  .head img { height: 74px; width: auto; }
  h1 { margin: 0; font-size: 24px; letter-spacing: .14em; color: #801524; text-align: right; }
  .meta { text-align: right; margin: 2px 0 0; }
  .boxes { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .box { border: 1px solid #DDE1E8; border-radius: 6px; overflow: hidden; }
  .box h2 { margin: 0; padding: 5px 10px; background: #F1F3F7; font-size: 10px; letter-spacing: .08em; color: #801524; }
  .box .in { padding: 7px 10px; display: grid; grid-template-columns: 110px 1fr; gap: 2px 8px; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #1B2A4A; color: #fff; font-weight: 600; padding: 5px 6px; text-align: left; font-size: 10px; }
  th.s { background: #801524; }
  td { padding: 4px 6px; border-bottom: 1px solid #E4E6EC; }
  .r { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .tot td { font-weight: 700; background: #F1F3F7; }
  .net { display: grid; grid-template-columns: 1fr 250px; gap: 10px; }
  .netbox { background: #801524; color: #fff; border-radius: 6px; padding: 10px 14px; }
  .netbox p { margin: 0; }
  .netbox .v { font-size: 22px; font-weight: 700; text-align: right; }
  .pay { border: 1px solid #DDE1E8; border-radius: 6px; padding: 8px 10px; display: flex; flex-direction: column; gap: 5px; justify-content: center; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .sig { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .sig div { border: 1px solid #DDE1E8; border-radius: 6px; padding: 6px 8px; height: 62px; font-size: 10px; }
  .foot { display: flex; justify-content: space-between; gap: 10px; border-top: 1px solid #DDE1E8; padding-top: 6px; font-size: 9.5px; }
  @media print { .page { max-width: none; } }
`;

function header(title, line, run) {
  return `
  <div class="head">
    <img src="${esc(schoolLogoNow())}" alt="BrightSteps International School">
    <div>
      <h1>${title}</h1>
      <p class="meta k">No. <b style="color:#1B2A4A">${esc(line.slip_no || "")}</b></p>
      <p class="meta k">Pay period <b style="color:#1B2A4A">${esc(monthName(run.period))}</b></p>
      <p class="meta k">Payment date <b style="color:#1B2A4A">${esc(day(run.pay_date))}</b></p>
    </div>
  </div>`;
}

function employerBox() {
  return `
  <div class="box"><h2>EMPLOYER</h2><div style="padding:7px 10px;display:flex;flex-direction:column;gap:2px">
    <b style="font-size:12.5px">${EMPLOYER.name}</b>
    <span>${EMPLOYER.address}</span>
    <span>Tel. ${EMPLOYER.phone}</span>
    <span><span class="k">NCC</span> ${EMPLOYER.ncc} &nbsp; <span class="k">CNPS employer no.</span> ${EMPLOYER.cnps}</span>
  </div></div>`;
}

export function payslipHtml(line, run, ytd) {
  const y = ytd || {};
  const isProvider = line.kind === "provider";
  if (isProvider) return statementHtml(line, run);
  const days = Number(line.days_worked) - Number(line.absence_days || 0);
  const row = (code, label, base, d, rate, ded, earn, srate, spay) =>
    `<tr><td>${code}</td><td>${label}</td><td class="r">${base}</td><td class="r">${d}</td><td class="r">${rate}</td><td class="r">${ded}</td><td class="r">${earn}</td><td class="r">${srate}</td><td class="r">${spay}</td></tr>`;
  const smallBase = Math.min(Number(line.taxable), 75000);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Payslip ${esc(line.slip_no || "")} ${esc(line.full_name)}</title><style>${STYLE}</style></head><body><div class="page">
  ${header("PAYSLIP", line, run)}
  <div class="boxes">
    ${employerBox()}
    <div class="box"><h2>EMPLOYEE</h2><div class="in">
      <span class="k">Name</span><b>${esc(line.full_name)}</b>
      <span class="k">Employee no.</span><span>${esc(line.employee_no || "")}</span>
      <span class="k">Position</span><span>${esc(line.position || "")}</span>
      <span class="k">Category</span><span>${esc(line.category_label || "")}</span>
      <span class="k">CNPS no.</span><span>${esc(line.cnps_no || "")}</span>
      <span class="k">Contract start</span><span>${esc(day(line.contract_start))}</span>
      <span class="k">Family parts · days</span><span>${esc(line.family_parts)} · ${esc(days)}</span>
    </div></div>
  </div>
  <table>
    <thead><tr><th>Code</th><th>Item</th><th class="r">Base</th><th class="r">Days</th><th class="r">Rate</th><th class="r">Deduction</th><th class="r">Earning</th><th class="r s">School rate</th><th class="r s">School pays</th></tr></thead>
    <tbody>
      ${row("701", "Category salary", n(line.category_salary), days, "", "", n(line.cat_paid), "", "")}
      ${row("702", "Additional salary (sursalaire)", n(line.additional_salary), days, "", "", n(line.add_paid), "", "")}
      ${Number(line.transport) ? row("", 'Transport allowance <span class="k">(not taxed)</span>', n(line.transport), days, "", "", n(line.transport_paid), "", "") : ""}
      ${Number(line.other_allowance) ? row("", esc(line.other_allowance_label || "Other allowance"), n(line.other_allowance), days, "", "", n(line.other_paid), "", "") : ""}
      ${Number(line.late_deduction) ? row("", "Lateness deduction", "", "", "", n(line.late_deduction), "", "", "") : ""}
      <tr class="tot"><td></td><td>Gross pay</td><td></td><td></td><td></td><td></td><td class="r">${n(line.gross)}</td><td></td><td></td></tr>
      ${row("", '<span class="k">Taxable pay · social security pay</span>', n(line.taxable), "", "", "", "", "", "")}
      ${row("600", "ITS (salary tax)", n(line.taxable), "", "Scale", n(line.its_gross), "", "1.2%", n(line.er_is))}
      ${Number(line.tax_credit) ? row("601", "Tax credit (family parts)", "", "", "", "−" + n(line.tax_credit), "", "", "") : ""}
      ${row("603", "CNPS pension", n(Math.min(Number(line.taxable), 3375000)), "", "6.3%", n(line.cnps_emp), "", "7.7%", n(line.er_cnps))}
      ${row("604", "CNPS family benefits + maternity", n(smallBase), "", "", "", "", "5.75%", n(line.er_pf))}
      ${row("605", "CNPS work accidents", n(smallBase), "", "", "", "", "3%", n(line.er_at))}
      ${row("606", "FDFP apprenticeship tax", n(line.taxable), "", "", "", "", "0.4%", n(line.er_ta))}
      ${row("607", "FDFP continuing training", n(line.taxable), "", "", "", "", "0.6%", n(line.er_tfc))}
      ${row("608", "CMU health cover", "", "", "", n(line.cmu_emp), "", "", n(line.er_cmu))}
      ${Number(line.advance_recovered) ? row("", "Salary advance recovered", "", "", "", n(line.advance_recovered), "", "", "") : ""}
      ${Number(line.other_deduction) ? row("", esc(line.other_deduction_label || "Other deduction"), "", "", "", n(line.other_deduction), "", "", "") : ""}
      <tr class="tot"><td></td><td>Totals</td><td></td><td></td><td></td><td class="r">${n(line.total_deductions)}</td><td class="r">${n(line.gross)}</td><td></td><td class="r">${n(line.er_total)}</td></tr>
    </tbody>
  </table>
  <div class="net">
    <div class="pay">
      <span><span class="k">Paid by</span> ${esc(METHOD[line.pay_method] || "")}</span>
      <span><span class="k">Amount in words</span> ${esc(words(line.net))} CFA francs</span>
    </div>
    <div class="netbox"><p style="font-size:10.5px;letter-spacing:.1em;font-weight:600">NET PAY</p><p class="v">${n(line.net)} FCFA</p></div>
  </div>
  <table>
    <thead><tr><th colspan="7">Year to date</th></tr></thead>
    <tbody>
      <tr class="k" style="font-size:10px"><td>Gross pay</td><td>Taxable pay</td><td>ITS</td><td>CNPS pension</td><td>CMU</td><td>School charges</td><td>Net paid</td></tr>
      <tr><td class="r">${n(y.gross)}</td><td class="r">${n(y.taxable)}</td><td class="r">${n(y.its)}</td><td class="r">${n(y.cnps_emp)}</td><td class="r">${n(y.cmu_emp)}</td><td class="r">${n(y.er_total)}</td><td class="r">${n(y.net)}</td></tr>
    </tbody>
  </table>
  <div class="sig"><div class="k">Signature and stamp, school</div><div class="k">Employee signature</div></div>
  <div class="foot k"><span>Confidential. Keep this payslip without time limit.</span><span>Amounts in FCFA · CNPS ceiling 3,375,000 · Family benefits and work accidents on 75,000</span></div>
  </div></body></html>`;
}

export function statementHtml(line, run) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Statement ${esc(line.slip_no || "")} ${esc(line.full_name)}</title><style>${STYLE}</style></head><body><div class="page">
  ${header("STATEMENT", line, run)}
  <div class="boxes">
    ${employerBox()}
    <div class="box"><h2>SERVICE PROVIDER</h2><div class="in">
      <span class="k">Name</span><b>${esc(line.full_name)}</b>
      <span class="k">Service</span><span>${esc(line.position || "")}</span>
    </div></div>
  </div>
  <table>
    <thead><tr><th>Item</th><th class="r">Sessions</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead>
    <tbody>
      <tr><td>Sessions in ${esc(monthName(run.period))}</td><td class="r">${esc(line.sessions)}</td><td class="r">${n(line.session_rate)}</td><td class="r">${n(line.gross)}</td></tr>
      ${Number(line.advance_recovered) ? `<tr><td>Advance recovered</td><td></td><td></td><td class="r">−${n(line.advance_recovered)}</td></tr>` : ""}
      ${Number(line.other_deduction) ? `<tr><td>${esc(line.other_deduction_label || "Other deduction")}</td><td></td><td></td><td class="r">−${n(line.other_deduction)}</td></tr>` : ""}
    </tbody>
  </table>
  <div class="net">
    <div class="pay">
      <span><span class="k">Paid by</span> ${esc(METHOD[line.pay_method] || "")}</span>
      <span><span class="k">Amount in words</span> ${esc(words(line.net))} CFA francs</span>
    </div>
    <div class="netbox"><p style="font-size:10.5px;letter-spacing:.1em;font-weight:600">AMOUNT PAID</p><p class="v">${n(line.net)} FCFA</p></div>
  </div>
  <p class="k" style="margin:0">Sessions are counted from Hub check-in and approved with the month's payroll. Paid as a service provider: nothing is withheld by the school.</p>
  <div class="sig"><div class="k">For the school</div><div class="k">Received by</div></div>
  <div class="foot k"><span>Confidential.</span><span>Amounts in FCFA</span></div>
  </div></body></html>`;
}

// Opens the document in a window over the page, with Print and Close.
export function showPayslip(line, run, ytd) {
  const html = payslipHtml(line, run, ytd);
  const overlay = document.createElement("div");
  Object.assign(overlay.style, { position: "fixed", inset: "0", zIndex: "9999", background: "rgba(36,16,18,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" });
  const box = document.createElement("div");
  Object.assign(box.style, { background: "#fff", borderRadius: "14px", width: "100%", maxWidth: "860px", height: "92vh", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 10px 40px rgba(0,0,0,0.25)" });
  const frame = document.createElement("iframe");
  frame.title = line.kind === "provider" ? "Statement" : "Payslip";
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
  bar.append(closeBtn, printBtn);
  box.append(frame, bar);
  overlay.append(box);
  document.body.append(overlay);
  const fd = frame.contentDocument;
  fd.open(); fd.write(html); fd.close();
  const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  closeBtn.addEventListener("click", close);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  document.addEventListener("keydown", onKey);
  printBtn.addEventListener("click", () => { frame.contentWindow.focus(); frame.contentWindow.print(); });
}

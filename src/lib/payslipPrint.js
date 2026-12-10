// Printable payslip (employees) and statement of sessions (part-time specialists).
// Layout: 10 Dec 2026, Myri asked for little colour and a self-explanatory, professional payslip.
// Black and grey with one maroon line; three parts: what you earn, what is taken from your pay,
// what the school pays on top. DAF Expert codes kept in small print. Staff documents are English only.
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
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Inter, "Work Sans", Arial, sans-serif; color: #1E1B1C; font-size: 11.5px; line-height: 1.4; }
  .page { max-width: 182mm; margin: 0 auto; display: flex; flex-direction: column; gap: 9px; }
  .k { color: #6B6366; }
  .head { display: flex; justify-content: space-between; align-items: flex-end; padding-bottom: 10px; border-bottom: 2px solid #5C1220; }
  .head img { height: 56px; width: auto; }
  h1 { margin: 0 0 4px; font-size: 22px; letter-spacing: .18em; font-weight: 700; text-align: right; }
  .meta { text-align: right; margin: 0; font-size: 11px; }
  .boxes { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .box { border: 1px solid #DDD6D8; border-radius: 6px; padding: 7px 12px; }
  .box h2, .sec { margin: 0 0 6px; font-size: 9.5px; letter-spacing: .12em; font-weight: 700; color: #6B6366; text-transform: uppercase; }
  .box .in { display: grid; grid-template-columns: 112px 1fr; gap: 2px 8px; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 3px 0; border-bottom: 1px solid #EEE9EA; vertical-align: baseline; }
  td.n { width: 120px; text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  td.c { width: 150px; color: #6B6366; font-size: 10.5px; }
  .note { color: #6B6366; font-size: 10px; }
  .sub td { font-weight: 700; border-bottom: 1.5px solid #1E1B1C; }
  .sum { display: grid; grid-template-columns: 1fr 260px; gap: 12px; align-items: stretch; }
  .calc { border: 1px solid #DDD6D8; border-radius: 6px; padding: 8px 12px; }
  .calc div { display: flex; justify-content: space-between; padding: 3px 0; font-variant-numeric: tabular-nums; }
  .calc .net { border-top: 1.5px solid #1E1B1C; margin-top: 4px; padding-top: 6px; font-weight: 700; font-size: 13px; }
  .netbox { border: 1.5px solid #1E1B1C; border-radius: 6px; padding: 10px 14px; display: flex; flex-direction: column; justify-content: center; }
  .netbox .l { font-size: 9.5px; letter-spacing: .14em; font-weight: 700; color: #5C1220; }
  .netbox .v { font-size: 24px; font-weight: 700; text-align: right; font-variant-numeric: tabular-nums; }
  .school td { color: #3E3A3B; }
  .ytd td { text-align: right; font-variant-numeric: tabular-nums; border-bottom: 0; }
  .ytd tr:first-child td { color: #6B6366; font-size: 9.5px; border-bottom: 1px solid #EEE9EA; }
  .sig { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .sig div { border-top: 1px solid #1E1B1C; padding-top: 4px; font-size: 10px; color: #6B6366; margin-top: 34px; }
  .foot { display: flex; justify-content: space-between; gap: 10px; border-top: 1px solid #DDD6D8; padding-top: 6px; font-size: 9.5px; color: #6B6366; }
  @media print { .page { max-width: none; } }
`;

function header(title, line, run) {
  return `
  <div class="head">
    <img src="${esc(schoolLogoNow())}" alt="BrightSteps International School">
    <div>
      <h1>${title}</h1>
      <p class="meta"><span class="k">Month</span> <b>${esc(monthName(run.period))}</b></p>
      <p class="meta"><span class="k">Paid on</span> ${esc(day(run.pay_date)) || "—"} &nbsp; <span class="k">No.</span> ${esc(line.slip_no || "—")}</p>
    </div>
  </div>`;
}

function employerBox() {
  return `
  <div class="box"><h2>Employer</h2>
    <b>${EMPLOYER.name}</b><br>
    ${EMPLOYER.address}<br>
    Tel. ${EMPLOYER.phone}<br>
    <span class="k">NCC</span> ${EMPLOYER.ncc} &nbsp; <span class="k">CNPS employer no.</span> ${EMPLOYER.cnps}
  </div>`;
}

// One line of a table: label (+ small note), how it is worked out, amount.
const tr = (label, how, amount, note) =>
  `<tr><td>${label}${note ? ` <span class="note">${note}</span>` : ""}</td><td class="c">${how || ""}</td><td class="n">${amount}</td></tr>`;

export function payslipHtml(line, run, ytd) {
  const y = ytd || {};
  if (line.kind === "provider") return statementHtml(line, run);
  const days = Number(line.days_worked) - Number(line.absence_days || 0);
  const smallBase = Math.min(Number(line.taxable), 75000);
  const pensionBase = Math.min(Number(line.taxable), 3375000);
  const minus = (v) => "−" + n(v);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Payslip ${esc(line.slip_no || "")} ${esc(line.full_name)}</title><style>${STYLE}</style></head><body><div class="page">
  ${header("PAYSLIP", line, run)}
  <div class="boxes">
    ${employerBox()}
    <div class="box"><h2>Employee</h2><div class="in">
      <span class="k">Name</span><b>${esc(line.full_name)}</b>
      <span class="k">Position</span><span>${esc(line.position || "")}</span>
      <span class="k">Employee no.</span><span>${esc(line.employee_no || "—")}</span>
      <span class="k">Category</span><span>${esc(line.category_label || "—")}</span>
      <span class="k">CNPS no.</span><span>${esc(line.cnps_no || "—")}</span>
      <span class="k">Started</span><span>${esc(day(line.contract_start)) || "—"}</span>
      <span class="k">Days paid</span><span>${esc(days)} &nbsp;<span class="k">Family parts</span> ${esc(line.family_parts)}</span>
    </div></div>
  </div>

  <div>
    <p class="sec">1 · What you earn this month</p>
    <table>
      ${tr("Basic salary", "Category salary (code 701)", n(line.cat_paid))}
      ${tr("Additional salary", "Sursalaire (code 702)", n(line.add_paid))}
      ${Number(line.transport) ? tr("Transport allowance", "Not taxed", n(line.transport_paid)) : ""}
      ${Number(line.other_allowance) ? tr(esc(line.other_allowance_label || "Other allowance"), "", n(line.other_paid)) : ""}
      ${Number(line.late_deduction) ? tr("Less: lateness", "From Hub check-in", minus(line.late_deduction)) : ""}
      <tr class="sub"><td>Gross pay</td><td></td><td class="n">${n(line.gross)}</td></tr>
    </table>
    <p class="note" style="margin:4px 0 0">Taxable pay (gross pay without the transport allowance): ${n(line.taxable)}</p>
  </div>

  <div>
    <p class="sec">2 · Taken from your pay</p>
    <table>
      ${tr("Salary tax (ITS)", "Official scale, on taxable pay", n(line.its_gross))}
      ${Number(line.tax_credit) ? tr("Tax reduction for family parts", "", minus(line.tax_credit)) : ""}
      ${tr("CNPS retirement pension", `6.3% of ${n(pensionBase)}`, n(line.cnps_emp))}
      ${tr("CMU health cover", "Fixed amount", n(line.cmu_emp))}
      ${Number(line.advance_recovered) ? tr("Salary advance paid back", "", n(line.advance_recovered)) : ""}
      ${Number(line.other_deduction) ? tr(esc(line.other_deduction_label || "Other deduction"), "", n(line.other_deduction)) : ""}
      <tr class="sub"><td>Total taken from your pay</td><td></td><td class="n">${n(line.total_deductions)}</td></tr>
    </table>
  </div>

  <div class="sum">
    <div class="calc">
      <div><span>Gross pay</span><span>${n(line.gross)}</span></div>
      <div><span>Taken from your pay</span><span>${minus(line.total_deductions)}</span></div>
      <div class="k" style="font-size:10px;display:block;margin-top:4px">In words: ${esc(words(line.net))} CFA francs · Paid by ${esc((METHOD[line.pay_method] || "—").toLowerCase())}</div>
    </div>
    <div class="netbox"><span class="l">NET PAY</span><span class="v">${n(line.net)} FCFA</span></div>
  </div>

  <div class="school">
    <p class="sec">3 · Paid by the school on top of your salary <span style="text-transform:none;letter-spacing:0;font-weight:400">(not taken from your pay)</span></p>
    <table>
      ${tr("CNPS retirement pension", `7.7% of ${n(pensionBase)}`, n(line.er_cnps))}
      ${tr("CNPS family benefits and maternity", `5.75% of ${n(smallBase)}`, n(line.er_pf))}
      ${tr("CNPS work accident insurance", `3% of ${n(smallBase)}`, n(line.er_at))}
      ${tr("Employer salary tax", `1.2% of ${n(line.taxable)}`, n(line.er_is))}
      ${tr("FDFP training taxes", `1% of ${n(line.taxable)}`, n(Number(line.er_ta) + Number(line.er_tfc)))}
      ${tr("CMU health cover", "Fixed amount", n(line.er_cmu))}
      <tr class="sub"><td>Total paid by the school</td><td></td><td class="n">${n(line.er_total)}</td></tr>
    </table>
  </div>

  <div>
    <p class="sec">Since January (year to date)</p>
    <table class="ytd">
      <tr><td style="text-align:left">Gross pay</td><td>Taxable pay</td><td>Salary tax</td><td>CNPS pension</td><td>CMU</td><td>Net pay</td></tr>
      <tr><td style="text-align:left">${n(y.gross)}</td><td>${n(y.taxable)}</td><td>${n(y.its)}</td><td>${n(y.cnps_emp)}</td><td>${n(y.cmu_emp)}</td><td>${n(y.net)}</td></tr>
    </table>
  </div>

  <div class="sig"><div>For the school: signature and stamp</div><div>Employee signature</div></div>
  <div class="foot"><span>Confidential. Keep this payslip with no time limit.</span><span>All amounts in FCFA</span></div>
  </div></body></html>`;
}

export function statementHtml(line, run) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Statement ${esc(line.slip_no || "")} ${esc(line.full_name)}</title><style>${STYLE}</style></head><body><div class="page">
  ${header("STATEMENT", line, run)}
  <div class="boxes">
    ${employerBox()}
    <div class="box"><h2>Service provider</h2><div class="in">
      <span class="k">Name</span><b>${esc(line.full_name)}</b>
      <span class="k">Service</span><span>${esc(line.position || "")}</span>
    </div></div>
  </div>
  <div>
    <p class="sec">Sessions this month</p>
    <table>
      ${tr(`Sessions in ${esc(monthName(run.period))}`, `${esc(line.sessions)} × ${n(line.session_rate)}`, n(line.gross))}
      ${Number(line.advance_recovered) ? tr("Advance paid back", "", "−" + n(line.advance_recovered)) : ""}
      ${Number(line.other_deduction) ? tr(esc(line.other_deduction_label || "Other deduction"), "", "−" + n(line.other_deduction)) : ""}
    </table>
  </div>
  <div class="sum">
    <div class="calc">
      <div class="k" style="display:block;font-size:10px">In words: ${esc(words(line.net))} CFA francs · Paid by ${esc((METHOD[line.pay_method] || "—").toLowerCase())}</div>
      <div class="k" style="display:block;font-size:10px;margin-top:6px">Sessions are counted from Hub check-in and approved with the month's payroll. Paid as a service provider: nothing is withheld by the school.</div>
    </div>
    <div class="netbox"><span class="l">AMOUNT PAID</span><span class="v">${n(line.net)} FCFA</span></div>
  </div>
  <div class="sig"><div>For the school</div><div>Received by</div></div>
  <div class="foot"><span>Confidential.</span><span>All amounts in FCFA</span></div>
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

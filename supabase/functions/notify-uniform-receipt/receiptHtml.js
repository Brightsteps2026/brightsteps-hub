// The school's receipt, with the logo (Myri, 23 Dec 2026). The same page is emailed to parents,
// shown on the Hub and printed. English first, French beside it.
// Imports only amountWords.js: the receipt emails use a copy of this file.
import { wordsEn, wordsFr } from "./amountWords.js";

const MAROON = "#5C1220", GOLD = "#E0A526", INK = "#241012", MUTED = "#6B5E60", LINE = "#EAD7DA", SOFT = "#FBF6F2";
const SERIF = "Georgia,'Times New Roman',serif", SANS = "Helvetica,Arial,sans-serif";
const LOGO = "https://hub.bischoolci.org/receipt-logo.png";
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const money = (n) => Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "&nbsp;FCFA";
export function dateBoth(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return `${MONTHS_EN[m - 1]} ${d}, ${y} / ${d} ${MONTHS_FR[m - 1]} ${y}`;
}

// r.half: half a page (canteen, bus), so two fit on a sheet; otherwise a full page (uniforms).
// r = { half?, title, titleFr, no, date, from?, student, grade, method, period?, area?, items: [{ en, fr, size?, qty?, amount }], total, cancelled }
export function receiptHtml(r) {
  const h = !!r.half, cols = h ? 3 : 2;
  const cell = (en, fr, v) => v ? `<td width="${Math.floor(100 / cols)}%" valign="top" style="padding:${h ? "7px 8px 7px 0" : "11px 8px 11px 0"};border-bottom:1px solid ${LINE}"><div style="font:11px ${SANS};color:${MUTED}">${en} / ${fr}</div><div style="font:bold ${h ? 13 : 14}px/1.4 ${SANS};color:${INK}">${esc(v)}</div></td>` : "";
  const cells = [cell("Receipt No.", "Reçu n°", r.no), cell("Date paid", "Payé le", h ? String(r.date).slice(0, 10).split("-").reverse().join("/") : dateBoth(r.date)), cell("Student", "Élève", r.student), cell("Grade", "Classe", r.grade), cell("Period", "Période", r.period), cell("Area", "Zone", r.area), cell("Received from", "Reçu de", r.from), cell(h ? "Paid by" : "Payment method", h ? "Payé par" : "Mode de paiement", r.method)].filter(Boolean);
  let info = "";
  for (let i = 0; i < cells.length; i += cols) {
    const row = cells.slice(i, i + cols);
    while (row.length < cols) row.push(`<td style="border-bottom:1px solid ${LINE}"></td>`);
    info += `<tr>${row.join("")}</tr>`;
  }
  const sized = r.items.some((i) => i.size);
  const th = (t, al) => `<th align="${al}" style="padding:${h ? 6 : 9}px 8px;font:bold 11px ${SANS};color:#ffffff;background:${MAROON}">${t}</th>`;
  const td = (t, al) => `<td align="${al}" valign="top" style="padding:${h ? 7 : 12}px 8px;border-bottom:1px solid ${LINE};font:14px/1.35 ${SANS};color:${INK}">${t}</td>`;
  const rows = r.items.map((i) => `<tr>${td(`<strong>${esc(i.en)}</strong><br><span style="font-size:12px;color:${MUTED}">${esc(i.fr)}</span>`, "left")}${sized ? td(esc(i.size), "center") + td(esc(i.qty), "center") : ""}${td(money(i.amount), "right")}</tr>`).join("");
  const mark = r.cancelled ? ["CANCELLED / ANNULÉ", "#B23A3A"] : ["PAID / PAYÉ", MAROON];
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(r.no)}</title><style>@page{size:A4;margin:8mm}@media print{body>table>tbody>tr>td{padding:0!important}body{background:#fff!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head>
<body style="margin:0;background:#F3EEEA"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:20px 8px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#ffffff;text-align:left">
<tr><td style="padding:${h ? "14px 24px 11px" : "24px 24px 18px"};border-bottom:${h ? 3 : 4}px solid ${GOLD}"><img src="${LOGO}" width="${h ? 200 : 250}" alt="BrightSteps International School" style="display:block;width:${h ? 200 : 250}px;max-width:100%;height:auto"></td></tr>
<tr><td style="padding:${h ? "14px 24px 14px" : "24px 24px 28px"}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td valign="top"><div style="font:${h ? 20 : 24}px/1.25 ${SERIF};color:${MAROON}">${esc(r.title)}</div><div style="font:${h ? 13 : 15}px/1.5 ${SERIF};color:${MUTED}">${esc(r.titleFr)}</div></td><td align="right" valign="top"><span style="display:inline-block;border:1px solid ${mark[1]};color:${mark[1]};border-radius:6px;padding:6px 10px;font:bold 12px ${SANS};white-space:nowrap">${mark[0]}</span></td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:${h ? "6px 0 12px" : "14px 0 22px"}">${info}</table>
<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>${th("Description", "left")}${sized ? th("Size / Taille", "center") + th("Qty / Qté", "center") : ""}${th("Amount / Montant", "right")}</tr>${rows}
<tr><td colspan="${sized ? 3 : 1}" style="padding:${h ? 8 : 14}px 8px;background:${SOFT};font:bold 14px ${SANS};color:${INK}">Total received / Total reçu</td><td align="right" style="padding:${h ? 8 : 14}px 8px;background:${SOFT};font:bold 17px ${SANS};color:${MAROON};white-space:nowrap">${money(r.total)}</td></tr></table>
<p style="margin:${h ? "8px 8px 10px" : "12px 8px 22px"};font:12px/1.6 ${SANS};color:${MUTED}">${wordsEn(r.total)} CFA francs.${h ? " / " : "<br>"}${wordsFr(r.total)} francs CFA.</p>
<p style="margin:0;font:${h ? "12px/1.5" : "14px/1.6"} ${SANS};color:${INK}">Thank you for your payment. Please keep this receipt.<br><span style="color:${MUTED}">Nous vous remercions de votre paiement. Veuillez conserver ce reçu.</span></p>
<p style="margin:${h ? 8 : 16}px 0 0;font:${h ? 15 : 17}px ${SERIF};color:${MAROON}">The Finance Office <span style="font-size:14px;color:${MUTED}">/ Le Service financier</span></p>
</td></tr>
<tr><td align="center" style="background:${SOFT};padding:${h ? 8 : 16}px;font:${h ? 11 : 12}px/1.7 ${SANS};color:${MUTED}">Mockeyville, Grand-Bassam, Côte d'Ivoire · 07 10 11 01 33${h ? " · " : "<br>"}finance@bischoolci.org · hub.bischoolci.org</td></tr>
</table></td></tr></table></body></html>`;
}

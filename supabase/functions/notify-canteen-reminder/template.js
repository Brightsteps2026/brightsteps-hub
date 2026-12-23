// The canteen reminder email (design approved by Myri, 23 Dec 2026). English first, then French.
// One email per parent, with all their children. Tested in tests/canteenReminder.test.js.
export const MONTH_PRICE = 50000; // same as PRICES.month in src/CanteenTab.jsx
const PAY_TO = "+225 07 10 11 01 33", FINANCE = "finance@bischoolci.org", HUB = "https://hub.bischoolci.org";
const LOGO = "https://hub.bischoolci.org/receipt-logo.png";
const M = "#5C1220", G = "#E0A526", INK = "#241012", MU = "#6B5E60", LN = "#EAD7DA", SOFT = "#FBF6F2", SERIF = "Georgia,'Times New Roman',serif", S = "Helvetica,Arial,sans-serif";
const EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const DAY_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAY_FR = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const money = (n, fr) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, fr ? "&nbsp;" : ",") + "&nbsp;FCFA";
const parts = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number); return { y, m: m - 1, d, w: new Date(Date.UTC(y, m - 1, d)).getUTCDay() }; };
const de = (month) => (/^[ao]/.test(month) ? "d'" : "de ") + month; // d'avril, de janvier

const p = (h, x = "") => `<p style="margin:0 0 16px;font-family:${S};font-size:15px;line-height:1.65;color:${INK};${x}">${h}</p>`;
const h2 = (t) => `<h2 style="margin:0 0 18px;font-family:${SERIF};font-size:24px;line-height:1.3;font-weight:normal;color:${M}">${t}</h2>`;
const h3 = (t) => `<h3 style="margin:26px 0 10px;font-family:${S};font-size:15px;font-weight:bold;color:${M}">${t}</h3>`;
const row = (a, b, o = {}) => {
  const line = o.top ? `border-top:${o.bold ? 2 : 1}px solid ${o.bold ? G : LN};` : "";
  return `<tr><td style="padding:11px 0;${line}font-family:${S};font-size:14px;color:${o.bold ? INK : MU};${o.bold ? "font-weight:bold;" : ""}">${a}</td><td align="right" style="padding:11px 0;${line}font-family:${S};font-size:${o.bold ? 17 : 14}px;color:${o.bold ? M : INK};font-weight:bold">${b}</td></tr>`;
};
const box = (r) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;background:${SOFT};border-radius:6px"><tr><td style="padding:10px 22px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${r}</table></td></tr></table>`;
const payTo = (k) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px"><tr><td valign="top" style="padding:7px 12px 7px 0;font-family:${S};font-size:14px;color:${MU};width:36%">${k}</td><td valign="top" style="padding:7px 0;font-family:${S};font-size:14px;line-height:1.5;color:${INK}">${PAY_TO}</td></tr></table>`;
const btn = (t) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td style="background:${M};border-radius:8px"><a href="${HUB}" style="display:inline-block;padding:13px 26px;font-family:${S};font-size:14px;font-weight:bold;color:#ffffff;text-decoration:none">${t}</a></td></tr></table>`;
const sign = (a, b) => `<p style="margin:24px 0 0;font-family:${S};font-size:15px;color:${INK}">${a}</p><p style="margin:4px 0 0;font-family:${SERIF};font-size:17px;color:${M}">${b}</p><p style="margin:2px 0 0;font-family:${S};font-size:13px;color:${MU}">BrightSteps International School</p>`;
const mail = `<a href="mailto:${FINANCE}" style="color:${M}">${FINANCE}</a>`;

function shell(en, fr) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#F3EEEA"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3EEEA"><tr><td align="center" style="padding:24px 10px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:10px;overflow:hidden;text-align:left">
<tr><td align="center" style="padding:26px 24px 22px"><img src="${LOGO}" width="270" alt="BrightSteps International School" style="display:block;width:270px;max-width:100%;height:auto"></td></tr><tr><td style="background:${G};height:4px;font-size:0;line-height:4px">&nbsp;</td></tr>
<tr><td style="padding:32px 32px 30px">${en}</td></tr><tr><td align="center" style="background:${M};padding:14px;font-family:${SERIF};font-size:17px;color:#ffffff">Version française</td></tr><tr><td style="padding:32px 32px 34px">${fr}</td></tr>
<tr><td align="center" style="background:${SOFT};padding:22px 24px;font-family:${S};font-size:12px;line-height:1.7;color:${MU}"><strong style="color:${M}">BrightSteps International School</strong><br>Grand-Bassam, Côte d'Ivoire<br><a href="https://bischoolci.org" style="color:${M}">bischoolci.org</a></td></tr></table></td></tr></table></body></html>`;
}

// r = { stage: "first" | "second", for_month, due_on, resumes_on?, kids: [{ name, grade }] }
// resumes_on: set only for a month that starts after a break (canteen_reminder_dates).
export function reminderEmail(r) {
  const second = r.stage === "second", m = parts(r.for_month), due = parts(r.due_on), many = r.kids.length > 1;
  const back = r.resumes_on ? parts(r.resumes_on) : null, total = MONTH_PRICE * r.kids.length;
  const mEn = EN[m.m], mFr = FR[m.m];
  const dueEn = `<strong>${DAY_EN[due.w]}, ${EN[due.m]}&nbsp;${due.d},&nbsp;${due.y}</strong>`;
  const dueFr = `<strong>${DAY_FR[due.w]} ${due.d}&nbsp;${FR[due.m]}&nbsp;${due.y}</strong>`;
  const list = (fr) => box(r.kids.map((k, i) => row(`<strong style="color:${INK}">${esc(k.name)}</strong><br><span style="font-size:13px">${esc(k.grade)}</span>`, money(MONTH_PRICE, fr), { top: i > 0 })).join("")
    + row(fr ? "Montant total" : "Total due", money(total, fr), { top: 1, bold: 1 })
    + row(fr ? "Date limite" : "Due by", fr ? `${due.d}&nbsp;${FR[due.m]}&nbsp;${due.y}` : `${EN[due.m]}&nbsp;${due.d},&nbsp;${due.y}`, { top: 1 }));
  const en = h2(second ? `${mEn} canteen payment: second notice` : `${mEn} canteen payment`) + p("Dear Parents,")
    + p(second ? `According to our records, the canteen payment for ${mEn} ${m.y} has not yet been received. We kindly ask you to complete it by ${dueEn}.`
      : `${back ? "We hope you are enjoying the holiday break with your family. " : ""}The canteen payment for ${mEn} ${m.y} is due by ${dueEn}.`)
    + list(false)
    + p(back ? `School resumes on ${DAY_EN[back.w]}, ${EN[back.m]} ${back.d}. Payment is required before that date so that lunch is ready for ${many ? "your children" : "your child"} from the first day.`
      : `Payment is required by this date so that lunch continues to be prepared for ${many ? "your children" : "your child"}.`)
    + h3("How to pay") + payTo("Orange Money or Wave")
    + p(`Please send your proof of payment to ${mail}. Your receipt will then appear on the Hub.`) + btn("Open the BrightSteps Hub")
    + p("If you have already paid, please accept our thanks and disregard this notice.", `font-size:14px;color:${MU}`) + sign("Kind regards,", "The Finance Office");
  const fr = h2(second ? `Cantine ${de(mFr)} : deuxième avis` : `Paiement de la cantine ${de(mFr)}`) + p("Chers parents,")
    + p(second ? `Sauf erreur de notre part, le paiement de la cantine ${de(mFr)} ${m.y} ne nous est pas encore parvenu. Nous vous prions de bien vouloir le régler au plus tard le ${dueFr}.`
      : `${back ? "Nous espérons que vous passez d'agréables congés en famille. " : ""}Le paiement de la cantine ${de(mFr)} ${m.y} est attendu au plus tard le ${dueFr}.`)
    + list(true)
    + p(back ? `Les cours reprennent le ${DAY_FR[back.w]} ${back.d} ${FR[back.m]}. Le paiement est requis avant cette date afin que le déjeuner de ${many ? "vos enfants" : "votre enfant"} soit prévu dès le premier jour.`
      : `Le paiement est requis à cette date afin que le déjeuner de ${many ? "vos enfants" : "votre enfant"} continue d'être préparé.`)
    + h3("Comment payer") + payTo("Orange Money ou Wave")
    + p(`Merci d'envoyer votre preuve de paiement à ${mail}. Votre reçu sera ensuite disponible sur le Hub.`) + btn("Ouvrir le BrightSteps Hub")
    + p("Si vous avez déjà effectué ce paiement, nous vous en remercions et vous prions de ne pas tenir compte de cet avis.", `font-size:14px;color:${MU}`) + sign("Cordialement,", "Le Service financier");
  return {
    subject: second ? `${mEn} canteen payment: second notice / Cantine ${de(mFr)} : deuxième avis` : `${mEn} canteen payment / Paiement de la cantine ${de(mFr)}`,
    html: shell(en, fr)
  };
}

// The Director's list of children still not paid.
export function officeEmail(r) {
  return { subject: `${r.title} / ${r.title_fr}`, html: shell(h2(esc(r.title)) + p(esc(r.body)) + btn("Open the BrightSteps Hub"), h2(esc(r.title_fr)) + p(esc(r.body_fr))) };
}

// Database rows (one per parent and child) -> one email per parent.
export function buildEmails(rows) {
  const by = new Map();
  for (const r of rows) {
    const to = String(r.email || "").trim();
    if (!to) continue;
    const key = to.toLowerCase();
    if (r.stage === "list") { by.set(key, { to, ...officeEmail(r) }); continue; }
    if (!by.has(key)) by.set(key, { to, r: { ...r, kids: [] } });
    by.get(key).r.kids.push({ name: r.student_name, grade: r.grade });
  }
  return [...by.values()].map((x) => (x.r ? { to: x.to, ...reminderEmail(x.r) } : x));
}

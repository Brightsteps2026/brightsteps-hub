// The canteen reminder email (design approved by Myri, 23 Dec 2026). Short: English and French together, amounts shown once (Myri, 23 Dec 2026).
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
const money = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "&nbsp;FCFA";
const parts = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number); return { y, m: m - 1, d, w: new Date(Date.UTC(y, m - 1, d)).getUTCDay() }; };
const de = (month) => (/^[ao]/.test(month) ? "d'" : "de ") + month; // d'avril, de janvier

// English line, French line right under it in grey.
const both = (en, fr) => `<p style="margin:0 0 16px;font-family:${S};font-size:15px;line-height:1.55;color:${INK}">${en}${fr ? `<br><span style="color:${MU}">${fr}</span>` : ""}</p>`;
const title = (en, fr) => `<h2 style="margin:0 0 18px;font-family:${SERIF};font-size:23px;line-height:1.3;font-weight:normal;color:${M}">${en}<br><span style="font-size:16px;color:${MU}">${fr}</span></h2>`;
const row = (a, b, o = {}) => {
  const line = o.top ? `border-top:${o.bold ? 2 : 1}px solid ${o.bold ? G : LN};` : "";
  return `<tr><td style="padding:9px 8px 9px 0;${line}font-family:${S};font-size:14px;line-height:1.4;color:${o.bold ? INK : MU};${o.bold ? "font-weight:bold;" : ""}">${a}</td><td align="right" style="padding:9px 0;${line}font-family:${S};font-size:${o.bold ? 17 : 14}px;line-height:1.4;color:${o.bold ? M : INK};font-weight:bold">${b}</td></tr>`;
};
const box = (r) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 18px;background:${SOFT};border-radius:6px"><tr><td style="padding:8px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${r}</table></td></tr></table>`;
const btn = `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 18px"><tr><td style="background:${M};border-radius:8px"><a href="${HUB}" style="display:inline-block;padding:12px 22px;font-family:${S};font-size:14px;font-weight:bold;color:#ffffff;text-decoration:none">Open the Hub / Ouvrir le Hub</a></td></tr></table>`;
const sign = `<p style="margin:0;font-family:${SERIF};font-size:16px;color:${M}">The Finance Office <span style="font-size:14px;color:${MU}">/ Le Service financier</span></p>`;
const mail = `<a href="mailto:${FINANCE}" style="color:${M}">${FINANCE}</a>`;

function shell(body) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#F3EEEA"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3EEEA"><tr><td align="center" style="padding:20px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:10px;overflow:hidden;text-align:left">
<tr><td style="padding:20px 26px 16px;border-bottom:4px solid ${G}"><img src="${LOGO}" width="230" alt="BrightSteps International School" style="display:block;width:230px;max-width:100%;height:auto"></td></tr>
<tr><td style="padding:24px 26px 26px">${body}</td></tr>
<tr><td align="center" style="background:${SOFT};padding:14px 20px;font-family:${S};font-size:12px;line-height:1.6;color:${MU}">BrightSteps International School · Grand-Bassam, Côte d'Ivoire</td></tr></table></td></tr></table></body></html>`;
}

// r = { stage: "first" | "second", for_month, due_on, resumes_on?, kids: [{ name, grade }] }
// resumes_on: set only for a month that starts after a break (canteen_reminder_dates).
export function reminderEmail(r) {
  const second = r.stage === "second", m = parts(r.for_month), due = parts(r.due_on), many = r.kids.length > 1;
  const back = r.resumes_on ? parts(r.resumes_on) : null;
  const mEn = EN[m.m], mFr = FR[m.m], kidEn = many ? "your children" : "your child", kidFr = many ? "vos enfants" : "votre enfant";
  const dueEn = `<strong>${DAY_EN[due.w]}, ${EN[due.m]}&nbsp;${due.d}</strong>`, dueFr = `<strong>${DAY_FR[due.w]} ${due.d}&nbsp;${FR[due.m]}</strong>`;
  const whyEn = back ? `, so that lunch is ready for ${kidEn} when school resumes on ${DAY_EN[back.w]}, ${EN[back.m]}&nbsp;${back.d}.` : `, so that lunch is ready for ${kidEn}.`;
  const whyFr = back ? `, afin que le déjeuner de ${kidFr} soit prêt à la reprise des cours, le ${DAY_FR[back.w]} ${back.d}&nbsp;${FR[back.m]}.` : `, afin que le déjeuner de ${kidFr} soit prêt.`;
  const tEn = `${mEn} canteen payment${second ? ": friendly reminder" : ""}`, tFr = second ? `Cantine ${de(mFr)} : rappel` : `Paiement de la cantine ${de(mFr)}`;
  const body = title(tEn, tFr) + both("Dear Parents,", "Chers parents,")
    + (second
      ? both(`This is a friendly reminder that the canteen fee for ${mEn} is still to be paid. We would be grateful if you could complete the payment by ${dueEn}${whyEn}`, `Nous nous permettons de vous rappeler que les frais de cantine ${de(mFr)} restent à régler. Nous vous remercions de bien vouloir effectuer le paiement au plus tard le ${dueFr}${whyFr}`)
      : both(`The canteen payment for ${mEn} is due by ${dueEn}${whyEn}`, `Le paiement de la cantine ${de(mFr)} est attendu au plus tard le ${dueFr}${whyFr}`))
    + box(r.kids.map((k, i) => row(`<strong style="color:${INK}">${esc(k.name)}</strong> <span style="white-space:nowrap">${esc(k.grade)}</span>`, money(MONTH_PRICE), { top: i > 0 })).join("")
      + row("Total due / Montant total", money(MONTH_PRICE * r.kids.length), { top: 1, bold: 1 })
      + row("Orange Money / Wave", PAY_TO.replace(/ /g, "&nbsp;"), { top: 1 }))
    + both(`Please send your proof of payment to ${mail}. If you have already paid, thank you, and please disregard this message.`, "Merci d'envoyer votre preuve de paiement à cette adresse. Si vous avez déjà payé, merci de ne pas tenir compte de ce message.")
    + btn + sign;
  return { subject: `${tEn} / ${tFr}`, html: shell(body) };
}

// The Director's list of children still not paid.
export function officeEmail(r) {
  return { subject: `${r.title} / ${r.title_fr}`, html: shell(title(esc(r.title), esc(r.title_fr)) + both(esc(r.body), "") + btn) };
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

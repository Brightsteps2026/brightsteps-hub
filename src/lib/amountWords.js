// Amounts written out in English and French, for receipts. No imports: the receipt emails use this file too.
// ---------- amount in words ----------
const EN_ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
function en999(n) {
  const h = Math.floor(n / 100), r = n % 100;
  const parts = [];
  if (h) parts.push(`${EN_ONES[h]} hundred`);
  if (r) parts.push(r < 20 ? EN_ONES[r] : EN_TENS[Math.floor(r / 10)] + (r % 10 ? "-" + EN_ONES[r % 10] : ""));
  return parts.join(" ");
}
export function wordsEn(n) {
  n = Math.round(n);
  if (n === 0) return "zero";
  const m = Math.floor(n / 1e6), t = Math.floor((n % 1e6) / 1000), u = n % 1000;
  const out = [];
  if (m) out.push(`${en999(m)} million`);
  if (t) out.push(`${en999(t)} thousand`);
  if (u) out.push(en999(u));
  const s = out.join(" ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
const FR_ONES = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"];
function fr99(n) {
  if (n <= 16) return FR_ONES[n];
  if (n < 20) return "dix-" + FR_ONES[n - 10];
  const t = Math.floor(n / 10), u = n % 10;
  if (t === 7 || t === 9) {
    const base = t === 7 ? "soixante" : "quatre-vingt";
    const rest = 10 + u;
    return base + (t === 7 && u === 1 ? "-et-" : "-") + fr99(rest);
  }
  const TENS = { 2: "vingt", 3: "trente", 4: "quarante", 5: "cinquante", 6: "soixante", 8: "quatre-vingt" };
  if (u === 0) return t === 8 ? "quatre-vingts" : TENS[t];
  if (u === 1 && t !== 8) return TENS[t] + "-et-un";
  return TENS[t] + "-" + FR_ONES[u];
}
function fr999(n, last) {
  const h = Math.floor(n / 100), r = n % 100;
  const parts = [];
  if (h) parts.push(h === 1 ? "cent" : FR_ONES[h] + (r === 0 && last ? " cents" : " cent"));
  if (r) parts.push(fr99(r));
  return parts.join(" ");
}
export function wordsFr(n) {
  n = Math.round(n);
  if (n === 0) return "zéro";
  const m = Math.floor(n / 1e6), t = Math.floor((n % 1e6) / 1000), u = n % 1000;
  const out = [];
  if (m) out.push(m === 1 ? "un million" : `${fr999(m, true)} millions`);
  if (t) out.push(t === 1 ? "mille" : `${fr999(t, false)} mille`);
  if (u) out.push(fr999(u, true));
  const s = out.join(" ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

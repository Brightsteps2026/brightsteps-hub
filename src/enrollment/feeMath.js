// Fee arithmetic for the 2027–2028 Fee Schedule (approved forms canvas, Dec 2026).
// Pure functions so the tests can check them against every figure on the printed schedule.

// Two installments: tuition split in half.
// Three installments: the first two rounded to the nearest 1 000 FCFA, the last takes the rest.
// New families add the registration fee to the first payment; returning families paid
// the re-enrollment fee separately by 5 March, so nothing is added.
export function installments(tuition, count, firstExtra = 0) {
  const t = Number(tuition) || 0;
  if (count === 1) return [t + firstExtra];
  if (count === 2) {
    const half = Math.round(t / 2);
    return [half + firstExtra, t - half];
  }
  const part = Math.round(t / 3 / 1000) * 1000;
  return [part + firstExtra, part, t - 2 * part];
}

// Payment in full at enrollment: 5% off tuition.
export function fullPayment(tuition, firstExtra = 0) {
  return Math.round((Number(tuition) || 0) * 0.95) + firstExtra;
}

// "1 350 000" (no currency) for tables; "1 350 000 FCFA" for sentences.
export function money(n) {
  return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}
export function fcfa(n) {
  return `${money(n)} FCFA`;
}

// What a returning family pays for the option they picked on the re-enrollment form.
export function returningPlan(rate, option) {
  if (!rate) return [];
  if (option === "full") return [fullPayment(rate)];
  return installments(rate, option === "3" ? 3 : 2);
}

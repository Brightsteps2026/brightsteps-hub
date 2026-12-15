import { describe, it, expect } from "vitest";
import { installments, fullPayment, returningPlan } from "../src/enrollment/feeMath";

// Every row of the approved Fee Schedule 2027–2028, page 2 (new families, registration fee included).
const NEW = [
  // tuition, 2 installments, 3 installments
  [1400000, [850000, 700000], [617000, 467000, 466000]],
  [1500000, [900000, 750000], [650000, 500000, 500000]],
  [1600000, [950000, 800000], [683000, 533000, 534000]],
  [1700000, [1000000, 850000], [717000, 567000, 566000]],
  [1800000, [1050000, 900000], [750000, 600000, 600000]],
  [1925000, [1112500, 962500], [792000, 642000, 641000]],
  [2025000, [1162500, 1012500], [825000, 675000, 675000]],
  [2075000, [1187500, 1037500], [842000, 692000, 691000]],
  [2275000, [1287500, 1137500], [908000, 758000, 759000]],
  [2325000, [1312500, 1162500], [925000, 775000, 775000]]
];

describe("Fee Schedule 2027–2028", () => {
  it("matches every installment on the printed schedule", () => {
    for (const [t, two, three] of NEW) {
      expect(installments(t, 2, 150000)).toEqual(two);
      expect(installments(t, 3, 150000)).toEqual(three);
    }
  });
  it("installments always add up to tuition (+ fee)", () => {
    for (const [t] of NEW) {
      expect(installments(t, 3).reduce((a, b) => a + b, 0)).toBe(t);
      expect(installments(t, 2).reduce((a, b) => a + b, 0)).toBe(t);
    }
  });
  it("gives 5% off for payment in full", () => {
    expect(fullPayment(2250000)).toBe(2137500);
  });
  it("returning families: no fee added to the first payment", () => {
    expect(returningPlan(1350000, "2")).toEqual([675000, 675000]);
    expect(returningPlan(1350000, "3")).toEqual([450000, 450000, 450000]);
    expect(returningPlan(1850000, "3")).toEqual([617000, 617000, 616000]);
    expect(returningPlan(null, "3")).toEqual([]);
  });
});

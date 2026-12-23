import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { saleTotal, lineReady, uniformReceipt } from "../src/lib/uniforms";
import { receiptHtml } from "../src/lib/receiptHtml";
import { canteenReceipt, busReceipt } from "../src/lib/smallReceipts";
const sale = { receipt_no: 7, paid_on: "2027-01-05", method: "Cash", payer_name: "Mrs <b>Kouassi</b>", total: 52000,
  items: [{ item: "polo", color: "white", size: "8", qty: 2, price: 10000 }, { item: "polo", color: "maroon", size: "S", qty: 2, price: 10000 }, { item: "jersey", size: "8", qty: 1, price: 12000 }] };
describe("uniform receipts", () => {
  it("adds up and checks each line", () => {
    expect(saleTotal(sale.items)).toBe(52000);
    expect(lineReady(sale.items[0])).toBe(true);
    expect(lineReady({ item: "polo", color: "", size: "8", qty: 1 })).toBe(false);
    expect(lineReady({ item: "jersey", size: "18", qty: 1 })).toBe(false);
    expect(lineReady({ item: "jersey", size: "8", qty: 0 })).toBe(false);
  });
  it("shows the logo, number, sizes and total, and escapes names", () => {
    const h = receiptHtml(uniformReceipt(sale, { full_name: "Ama Kouassi", grade: "Grade 2" }));
    for (const t of ["receipt-logo.png", "BIS-U-0007", "Small adult", "52,000&nbsp;FCFA", "Fifty-two thousand", "Cinquante-deux mille", "January 5, 2027", "PAID"]) expect(h).toContain(t);
    expect(h).not.toContain("<b>Kouassi");
    expect(h).not.toContain("undefined");
  });
  it("canteen and bus receipts name the right month, also without a payment method", () => {
    const kid = { full_name: "Ama Kouassi", grade: "Grade 2" };
    const c = receiptHtml(canteenReceipt({ receipt_no: 9, pass_type: "month", start_date: "2027-01-11", end_date: "2027-01-31", amount: 50000, paid_at: "2027-01-05T10:00:00Z", method: "Wave" }, kid));
    for (const t of ["BIS-C-0009", "Canteen, January 2027", "Cantine, janvier 2027", "11/01/2027 – 31/01/2027", "50,000&nbsp;FCFA", "Wave"]) expect(c).toContain(t);
    const b = receiptHtml(busReceipt({ receipt_no: 3, month: "2027-02-01", zone: "yaou", amount: 65000, paid_at: "2027-02-01T10:00:00Z", method: null }, kid));
    for (const t of ["BIS-T-0003", "School bus, February 2027", "Yaou", "Sixty-five thousand"]) expect(b).toContain(t);
    expect(c + b).not.toMatch(/undefined|null|NaN/);
  });
  it("the emails use the same files as the Hub", () => {
    const same = { uniform: ["amountWords.js", "receiptHtml.js", "uniforms.js"], canteen: ["amountWords.js", "receiptHtml.js", "smallReceipts.js"], bus: ["amountWords.js", "receiptHtml.js", "smallReceipts.js"] };
    for (const [d, files] of Object.entries(same)) for (const f of files)
      expect(fs.readFileSync(`supabase/functions/notify-${d}-receipt/${f}`, "utf8")).toBe(fs.readFileSync(`src/lib/${f}`, "utf8"));
  });
});

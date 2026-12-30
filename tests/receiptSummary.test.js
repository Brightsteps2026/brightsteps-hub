import { it, expect } from "vitest";
import { receiptSummary } from "../src/FeesTab";
const short = (d) => d;

it("a receipt just sent is shown as sent, and an older payment without one is named", () => {
  const s = receiptSummary([
    { payment_date: "2026-10-14", receipt_status: "receipt_pending", total: 902475 },
    { payment_date: "2026-12-30", receipt_status: "issued", receipt_emailed_at: "2026-12-30T12:44:55Z", total: 902475 }
  ], short);
  expect(s.last).toBe("Receipt sent · 2026-12-30");
  expect(s.missing).toEqual(["No receipt yet for the 2026-10-14 payment"]);
});
it("issued but not emailed says issued; nothing to say without payments", () => {
  expect(receiptSummary([{ payment_date: "2026-12-01", receipt_status: "issued" }], short)).toEqual({ last: "Receipt issued", missing: [] });
  expect(receiptSummary(undefined, short)).toEqual({ last: "", missing: [] });
});

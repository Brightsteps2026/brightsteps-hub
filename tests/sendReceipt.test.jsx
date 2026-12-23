// After a payment: the receipt opens, one click on "Send to parents" sends it.
import { describe, it, expect, vi, afterEach } from "vitest";
import { createRoot } from "react-dom/client";
import { act } from "react";
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let guardians = [{ parent_id: "p1" }];
vi.mock("../src/lib/supabaseClient", () => ({ supabase: { from: (t) => {
  const rows = { students: [{ id: "s1", legacy_id: "old1" }], student_guardians: guardians, profiles: [{ id: "p1", full_name: "Mrs. Kouassi", email: "a@x.ci", student_ids: [] }, { id: "p2", full_name: "Other Parent", email: "b@x.ci", student_ids: ["old9"] }] }[t];
  const q = { select: () => q, in: () => q, eq: () => q, then: (ok) => Promise.resolve({ data: rows, error: null }).then(ok) };
  return q;
} } }));
import ReceiptWindow from "../src/ReceiptWindow";
let root, host;
afterEach(() => { act(() => root.unmount()); host.remove(); guardians = [{ parent_id: "p1" }]; });
const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 10)); });
async function open(run, extra = {}) {
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  const onClose = vi.fn();
  await act(async () => { root.render(<ReceiptWindow fresh onClose={onClose} send={{ studentIds: ["s1"], run, ...extra }}>x</ReceiptWindow>); });
  await wait();
  return { onClose, btn: (t) => [...host.querySelectorAll("button")].find((b) => b.textContent === t) };
}
describe("send a receipt", () => {
  it("names the child's own parent, sends once and says so", async () => {
    const run = vi.fn(async () => ({ sent: 1 }));
    const w = await open(run);
    expect(host.textContent).toContain("It will go to Mrs. Kouassi.");
    expect(host.textContent).not.toContain("Other Parent");
    expect(run).not.toHaveBeenCalled();
    await act(async () => w.btn("Send to parents").click()); await wait();
    expect(run).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain("Receipt sent to Mrs. Kouassi.");
    expect(w.btn("Send to parents")).toBeFalsy();
    await act(async () => w.btn("Done").click());
    expect(w.onClose).toHaveBeenCalledWith(true);
  });
  it("says when it failed, and keeps the button", async () => {
    const w = await open(async () => ({ error: "No connection" }));
    await act(async () => w.btn("Send to parents").click()); await wait();
    expect(host.textContent).toContain("Not sent: No connection");
    expect(w.btn("Send to parents")).toBeTruthy();
  });
  it("says when it was sent before", async () => {
    const w = await open(async () => ({ sent: 1 }), { sentAt: "2026-12-20T10:00:00Z" });
    expect(host.textContent).toContain("Already sent on December 20, 2026");
    expect(w.btn("Send again")).toBeTruthy();
  });
  it("offers printing only when no parent is linked", async () => {
    guardians = [];
    const w = await open(async () => ({ sent: 0 }));
    expect(host.textContent).toContain("No parent account");
    expect(w.btn("Send to parents")).toBeFalsy();
    expect(w.btn("Print")).toBeTruthy();
  });
});

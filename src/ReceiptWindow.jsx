// A receipt shown inside the Hub: send it to the parents (office only), print it, or close.
// The same window opens after every recorded payment: canteen, bus, uniforms and tuition
// (Myri, 23 Dec 2026: "when I finish recording, I just click send").
// While a receipt is open, printing the page prints only the receipt (works on phones too,
// where printing a frame does not).
import { useEffect, useState } from "react";
import { copyBlocked } from "./lib/copyGuard";
import { createRoot } from "react-dom/client";
import { supabase } from "./lib/supabaseClient";
import { receiptHtml } from "./lib/receiptHtml";
import { COLORS, primaryBtn, ghostBtn } from "./ui/tokens";

// The parents who will receive it: the same people the receipt emails go to.
async function parentsOf(studentIds) {
  const [st, links, prof] = await Promise.all([
    supabase.from("students").select("id, legacy_id").in("id", studentIds),
    supabase.from("student_guardians").select("parent_id").in("student_id", studentIds),
    supabase.from("profiles").select("id, full_name, email, student_ids").eq("role", "parent")
  ]);
  if (st.error || links.error || prof.error) return null;
  const linked = new Set((links.data || []).map((l) => l.parent_id));
  const old = new Set((st.data || []).map((s) => s.legacy_id).filter(Boolean).map(String));
  return (prof.data || []).filter((p) => linked.has(p.id) || (Array.isArray(p.student_ids) && p.student_ids.some((x) => old.has(String(x)))));
}

// send = { studentIds, sentAt, run: async () => ({ sent, error }) }; children replace the receipt preview (tuition).
export default function ReceiptWindow({ receipt, children, send, fresh = false, onPrint, onClose }) {
  const [parents, setParents] = useState(undefined); // undefined: loading, null: could not load
  const [state, setState] = useState({ busy: false, sent: 0, error: "" });
  const close = () => { if (!state.busy) onClose(state.sent > 0); };
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  const ids = send ? send.studentIds.join() : "";
  useEffect(() => {
    let live = true;
    if (ids) parentsOf(ids.split(",")).then((p) => { if (live) setParents(p); }, () => { if (live) setParents(null); });
    return () => { live = false; };
  }, [ids]);

  // On the Hub, use its own copy of the logo.
  const html = receipt ? receiptHtml(receipt).replace("https://hub.bischoolci.org/receipt-logo.png", `${window.location.origin}/receipt-logo.png`) : "";
  useEffect(() => {
    if (!html) return undefined;
    const sheet = document.createElement("div");
    sheet.id = "receipt-print";
    // Kept apart from the Hub's own styles.
    const doc = new DOMParser().parseFromString(html, "text/html");
    sheet.attachShadow({ mode: "open" }).innerHTML = `<style>*{-webkit-print-color-adjust:exact;print-color-adjust:exact}div>table>tbody>tr>td{padding:0!important}</style><div>${doc.body.innerHTML}</div>`;
    const css = document.createElement("style");
    css.textContent = "#receipt-print{display:none}@media print{@page{size:A4;margin:8mm}html,body{background:#fff!important;height:auto!important;overflow:visible!important}body>*:not(#receipt-print){display:none!important}#receipt-print{display:block!important}}";
    document.head.append(css);
    document.body.append(sheet);
    return () => { css.remove(); sheet.remove(); };
  }, [html]);

  async function doSend() {
    setState({ busy: true, sent: 0, error: "" });
    let r;
    try { r = await send.run(); } catch (e) { r = { error: e.message }; }
    setState({ busy: false, sent: r?.sent || 0, error: r?.error ? `Not sent: ${r.error}` : r?.sent ? "" : "Not sent: these parents have no email address on the Hub." });
  }

  const names = (parents || []).map((p) => p.full_name || p.email).filter(Boolean).join(", ");
  const nobody = Array.isArray(parents) && parents.length === 0;
  const before = send?.sentAt ? new Date(send.sentAt).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" }) : "";
  const line = !send ? null
    : state.error ? [COLORS.badBg, COLORS.bad, state.error]
    : state.sent ? [COLORS.okBg, COLORS.ok, `Receipt sent${names ? ` to ${names}` : ""}.`]
    : state.busy ? [COLORS.infoBg, COLORS.info, "Sending the receipt…"]
    : nobody ? [COLORS.warnBg, COLORS.warn, `${fresh ? "Payment saved. " : ""}No parent account is linked to this student, so the receipt can't be emailed. You can print it.`]
    : before ? [COLORS.okBg, COLORS.ok, `Already sent on ${before}${names ? ` to ${names}` : ""}.`]
    : [COLORS.infoBg, COLORS.info, `${fresh ? "Payment saved. " : ""}The receipt has not been sent yet.${names ? ` It will go to ${names}.` : ""}`];

  return (
    <div role="dialog" aria-modal="true" aria-label={receipt?.title || "Receipt"} onClick={fresh ? undefined : close} style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(36,16,18,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 14, width: "100%", maxWidth: receipt ? 680 : 480, ...(receipt ? { height: "92vh" } : { maxHeight: "92vh" }), display: "flex", flexDirection: "column", overflow: "hidden" }}>
        {receipt ? <iframe title={receipt.no} srcDoc={html} style={{ border: 0, width: "100%", flex: 1 }} /> : <div style={{ padding: 18, overflowY: "auto" }}>{children}</div>}
        <div style={{ padding: "12px 16px", borderTop: "1px solid #E8E4E6" }}>
          {line && <p role="status" style={{ margin: "0 0 10px", padding: "9px 12px", borderRadius: 10, fontSize: 14, background: line[0], color: line[1] }}>{line[2]}</p>}
          {send && !nobody && !state.sent && (
            <button style={{ ...primaryBtn, width: "100%", minHeight: 48, fontSize: 16, marginBottom: 8, opacity: state.busy ? 0.6 : 1 }} disabled={state.busy} onClick={doSend}>
              {state.busy ? "Sending…" : before ? "Send again" : "Send to parents"}
            </button>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button style={{ ...ghostBtn, flex: 1 }} disabled={state.busy} onClick={close}>{send ? (state.sent ? "Done" : "Close") : "Close / Fermer"}</button>
            {!copyBlocked() && <button style={{ ...(send ? ghostBtn : primaryBtn), flex: 1 }} onClick={onPrint || (() => window.print())}>{send ? "Print" : "Print / Imprimer"}</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

// Sends through one of the receipt email functions.
export const sendWith = (fn, id) => async () => {
  const { data, error } = await supabase.functions.invoke(fn, { body: { id, resend: true } });
  if (!error) return data;
  let why = error.message;
  try { why = (await error.context.json()).error || why; } catch { /* keep the general message */ }
  return { error: why };
};

// Opens the window from any button, without the screen having to keep it in its own state.
export function showReceipt(receipt, { send, fresh, onClose } = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  root.render(<ReceiptWindow receipt={receipt} send={send} fresh={fresh} onClose={(sent) => { root.unmount(); host.remove(); onClose?.(sent); }} />);
}

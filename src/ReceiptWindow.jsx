// A receipt shown inside the Hub, with a Print button.
// While it is open, printing the page prints only the receipt (works on phones too, where
// printing a frame does not).
import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import { receiptHtml } from "./lib/receiptHtml";
import { primaryBtn, ghostBtn } from "./ui/tokens";

export default function ReceiptWindow({ receipt, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  // On the Hub, use its own copy of the logo.
  const html = receiptHtml(receipt).replace("https://hub.bischoolci.org/receipt-logo.png", `${window.location.origin}/receipt-logo.png`);
  useEffect(() => {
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
  return (
    <div role="dialog" aria-modal="true" aria-label={receipt.title} onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(36,16,18,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 14, width: "100%", maxWidth: 680, height: "92vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <iframe title={receipt.no} srcDoc={html} style={{ border: 0, width: "100%", flex: 1 }} />
        <div style={{ display: "flex", gap: 8, padding: "12px 16px", borderTop: "1px solid #E8E4E6" }}>
          <button style={{ ...ghostBtn, flex: 1 }} onClick={onClose}>Close / Fermer</button>
          <button style={{ ...primaryBtn, flex: 1 }} onClick={() => window.print()}>Print / Imprimer</button>
        </div>
      </div>
    </div>
  );
}

// Opens the window from any button, without the screen having to keep it in its own state.
export function showReceipt(receipt) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  root.render(<ReceiptWindow receipt={receipt} onClose={() => { root.unmount(); host.remove(); }} />);
}

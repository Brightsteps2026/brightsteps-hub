// A receipt shown inside the Hub, with a Print button.
import { useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { receiptHtml } from "./lib/receiptHtml";
import { primaryBtn, ghostBtn } from "./ui/tokens";

export default function ReceiptWindow({ receipt, onClose }) {
  const frame = useRef(null);
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  // On the Hub, use its own copy of the logo.
  const html = receiptHtml(receipt).replace("https://hub.bischoolci.org/receipt-logo.png", `${window.location.origin}/receipt-logo.png`);
  return (
    <div role="dialog" aria-modal="true" aria-label={receipt.title} onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 9999, background: "rgba(36,16,18,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 14, width: "100%", maxWidth: 680, height: "92vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <iframe ref={frame} title={receipt.no} srcDoc={html} style={{ border: 0, width: "100%", flex: 1 }} />
        <div style={{ display: "flex", gap: 8, padding: "12px 16px", borderTop: "1px solid #E8E4E6" }}>
          <button style={{ ...ghostBtn, flex: 1 }} onClick={onClose}>Close / Fermer</button>
          <button style={{ ...primaryBtn, flex: 1 }} onClick={() => { frame.current.contentWindow.focus(); frame.current.contentWindow.print(); }}>Print / Imprimer</button>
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

import React, { lazy, Suspense } from "react";
import appStyles from "./styles.css?raw";

// Partner screen (15 Dec 2026, Myri): the only screen a "partner" account
// (our bank contact at BNI) sees. It is the office School fees tab, read
// only: every family, balance, payment schedule and receipt, the same view
// the accountant has. No buttons to change anything, and no other part of
// the Hub. The database enforces this (supabase/partner-fee-summary.sql):
// a partner can read the tuition tables and nothing else.

const FeesTab = lazy(() => import("./FeesTab"));

export default function PartnerFees({ onSignOut }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#FBF7F6" }}>
      <style>{appStyles}</style>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "12px 16px", background: "#801524", color: "#fff", fontFamily: "'Work Sans', system-ui, sans-serif" }}>
        <div style={{ fontFamily: "'Fraunces', serif", fontWeight: 700, fontSize: 18 }}>BrightSteps International School</div>
        <button onClick={onSignOut}
          style={{ border: "1px solid rgba(255,255,255,0.6)", background: "transparent", color: "#fff", borderRadius: 8, padding: "6px 12px", cursor: "pointer", fontWeight: 600 }}>
          Sign out
        </button>
      </div>
      <div style={{ maxWidth: 1100, width: "100%", margin: "0 auto", flex: 1 }}>
        <Suspense fallback={<p style={{ padding: 16, color: "#6B5457" }}>Loading…</p>}>
          <FeesTab office readOnly />
        </Suspense>
      </div>
    </div>
  );
}

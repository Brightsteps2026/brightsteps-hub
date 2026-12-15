import React, { useEffect, useState } from "react";
import { supabase } from "./lib/supabaseClient";

// Partner screen (15 Dec 2026, Myri): the only screen a "partner" account
// (our bank contact) sees. School-fee totals in CFA, nothing else: no names,
// no student count. Data comes from partner_fee_summary()
// (supabase/partner-fee-summary.sql), which returns totals only.

const BURGUNDY = "#801524";
const INK = "#2A1A1D";
const MUTED = "#6F5D61";

const TEXT = {
  en: {
    title: "School fees: 2026–2027",
    subtitle: "BrightSteps International School, Grand-Bassam",
    asOf: "Figures as of",
    billed: "Total fees billed",
    collected: "Already collected",
    remaining: "Still to collect from parents",
    overdue: "of which overdue:",
    byMonth: "Still to collect, by due month",
    month: "Month due",
    left: "Still to collect",
    late: "late",
    total: "Total",
    note: "All amounts in CFA francs. Totals only; no family or student details are shown.",
    loading: "Loading…",
    error: "The figures could not be loaded. Please refresh the page.",
    refresh: "Refresh",
    signOut: "Sign out",
  },
  fr: {
    title: "Frais de scolarité : 2026–2027",
    subtitle: "BrightSteps International School, Grand-Bassam",
    asOf: "Chiffres au",
    billed: "Total des frais facturés",
    collected: "Déjà encaissé",
    remaining: "Reste à encaisser auprès des parents",
    overdue: "dont en retard :",
    byMonth: "Reste à encaisser, par mois d'échéance",
    month: "Mois d'échéance",
    left: "Reste à encaisser",
    late: "en retard",
    total: "Total",
    note: "Tous les montants sont en francs CFA. Totaux uniquement ; aucun détail sur les familles ou les élèves n'est affiché.",
    loading: "Chargement…",
    error: "Les chiffres n'ont pas pu être chargés. Veuillez actualiser la page.",
    refresh: "Actualiser",
    signOut: "Se déconnecter",
  },
};

function cfa(n) {
  return `${Math.round(Number(n) || 0).toLocaleString("fr-FR")} FCFA`;
}

function monthName(ym, lang) {
  const [y, m] = ym.split("-").map(Number);
  const s = new Date(y, m - 1, 1).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default function PartnerFees({ onSignOut }) {
  const [lang, setLang] = useState(() => { try { return localStorage.getItem("bs-partner-lang") || "fr"; } catch { return "fr"; } });
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const t = TEXT[lang];

  async function load() {
    setError(false);
    const { data: d, error: e } = await supabase.rpc("partner_fee_summary");
    if (e) { setError(true); return; }
    setData(d);
  }

  useEffect(() => { load(); }, []);

  function switchLang(l) {
    setLang(l);
    try { localStorage.setItem("bs-partner-lang", l); } catch { /* storage can be blocked */ }
  }

  const card = { background: "#fff", border: "1px solid #EADBDE", borderRadius: 14, padding: "16px 18px" };
  const months = data?.by_month || [];
  const sum = (k) => months.reduce((a, r) => a + (Number(r[k]) || 0), 0);

  return (
    <div style={{ minHeight: "100vh", background: "#FBF7F6", fontFamily: "'Work Sans', system-ui, sans-serif", color: INK }}>
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "20px 16px 48px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div>
            <h1 style={{ fontFamily: "'Fraunces', serif", color: BURGUNDY, fontSize: 24, margin: 0 }}>{t.title}</h1>
            <div style={{ color: MUTED, fontSize: 14, marginTop: 4 }}>{t.subtitle}</div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {["fr", "en"].map((l) => (
              <button key={l} onClick={() => switchLang(l)}
                style={{ border: `1px solid ${BURGUNDY}`, background: lang === l ? BURGUNDY : "transparent", color: lang === l ? "#fff" : BURGUNDY, borderRadius: 8, padding: "6px 10px", cursor: "pointer", fontWeight: 600 }}>
                {l.toUpperCase()}
              </button>
            ))}
            <button onClick={onSignOut}
              style={{ border: "1px solid #E2C6CB", background: "transparent", color: BURGUNDY, borderRadius: 8, padding: "6px 12px", cursor: "pointer", fontWeight: 600 }}>
              {t.signOut}
            </button>
          </div>
        </div>

        {error && (
          <div style={{ ...card, marginTop: 20, color: BURGUNDY }}>
            {t.error} <button onClick={load} style={{ marginLeft: 8, color: BURGUNDY, background: "none", border: "none", textDecoration: "underline", cursor: "pointer" }}>{t.refresh}</button>
          </div>
        )}
        {!data && !error && <p style={{ marginTop: 24, color: MUTED }}>{t.loading}</p>}

        {data && (
          <>
            <p style={{ color: MUTED, fontSize: 13.5, marginTop: 16 }}>
              {t.asOf} {new Date(data.as_of).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" })}
            </p>

            <div style={{ ...card, borderColor: BURGUNDY, borderWidth: 2, marginTop: 8 }}>
              <div style={{ fontSize: 14, color: MUTED }}>{t.remaining}</div>
              <div style={{ fontSize: 32, fontWeight: 700, color: BURGUNDY, marginTop: 4 }}>{cfa(data.remaining)}</div>
              {Number(data.overdue) > 0 && (
                <div style={{ fontSize: 14, color: MUTED, marginTop: 4 }}>{t.overdue} {cfa(data.overdue)}</div>
              )}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginTop: 12 }}>
              <div style={card}>
                <div style={{ fontSize: 14, color: MUTED }}>{t.billed}</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>{cfa(data.total_billed)}</div>
              </div>
              <div style={card}>
                <div style={{ fontSize: 14, color: MUTED }}>{t.collected}</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>{cfa(data.collected)}</div>
              </div>
            </div>

            {months.length > 0 && (
              <div style={{ ...card, marginTop: 12, overflowX: "auto" }}>
                <div style={{ fontWeight: 600, marginBottom: 10 }}>{t.byMonth}</div>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                  <thead>
                    <tr style={{ color: MUTED }}>
                      <th style={{ textAlign: "left", padding: "6px 4px", fontWeight: 500 }}>{t.month}</th>
                      <th style={{ textAlign: "right", padding: "6px 4px", fontWeight: 500 }}>{t.left}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {months.filter((r) => Number(r.remaining) > 0).map((r) => (
                      <tr key={r.month} style={{ borderTop: "1px solid #F0E6E8" }}>
                        <td style={{ padding: "8px 4px" }}>{monthName(r.month, lang)}{r.month < String(data.as_of).slice(0, 7) ? ` (${t.late})` : ""}</td>
                        <td style={{ textAlign: "right", padding: "8px 4px", fontWeight: 600, color: BURGUNDY }}>{cfa(r.remaining)}</td>
                      </tr>
                    ))}
                    <tr style={{ borderTop: `2px solid ${BURGUNDY}`, fontWeight: 700 }}>
                      <td style={{ padding: "8px 4px" }}>{t.total}</td>
                      <td style={{ textAlign: "right", padding: "8px 4px", color: BURGUNDY }}>{cfa(sum("remaining"))}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            <p style={{ color: MUTED, fontSize: 12.5, marginTop: 14 }}>{t.note}</p>
          </>
        )}
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import { formatCurrency } from "./lib/format";
import { COLORS, card as cardToken, primaryBtn, ghostBtn, input, label, pill } from "./ui/tokens";

// Salary advance (Myri, 10 Dec 2026). HR > Salary advance, for every staff member on the payroll.
// Rules (supabase/advance-requests.sql): up to 75,000 FCFA and never more than half the net salary,
// one advance a month, the next only once the last is repaid; repaid in full from the next payslip.
// Staff screen, English only.

const card = { ...cardToken, marginBottom: 12 };
const small = { fontSize: 13, color: COLORS.muted, margin: 0 };
const row = { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" };
const money = (v) => formatCurrency(v);
const digitsOnly = (s) => Number(String(s ?? "").replace(/[^0-9]/g, "")) || 0;
const fmtDate = (s) => (s ? new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

export const ADVANCE_STATUS = {
  pending: { label: "Waiting for Ms Myriam", tone: "warn" },
  approved: { label: "Approved, to be paid", tone: "info" },
  paid: { label: "Paid", tone: "ok" },
  refused: { label: "Not approved", tone: "bad" },
  cancelled: { label: "Cancelled", tone: "neutral" }
};
const WHY = {
  no_salary: "Your salary is not set on the Hub yet. Ask Mr Kouamé.",
  this_month: "You have already asked for an advance this month.",
  open: "Your last request is still being handled.",
  outstanding: "Your last advance is not fully repaid yet. It is taken from your next payslip."
};

export default function SalaryAdvance() {
  const [info, setInfo] = useState(null);
  const [list, setList] = useState([]);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function load() {
    const [{ data: i, error: e1 }, { data: l }] = await Promise.all([
      supabase.rpc("advance_request_info"),
      supabase.from("advance_requests").select("*").order("created_at", { ascending: false }).limit(24)
    ]);
    if (e1) setError(e1.message);
    setInfo(i || { on_payroll: false });
    setList(l || []);
  }
  useEffect(() => { load(); }, []);

  async function send() {
    setError("");
    const a = digitsOnly(amount);
    if (!a) return setError("Enter the amount.");
    if (a > info.max) return setError(`The most you can ask for is ${money(info.max)}.`);
    setBusy(true);
    const { error: e } = await supabase.rpc("advance_request_create", { p_amount: a, p_reason: reason });
    setBusy(false);
    if (e) return setError(e.message);
    setAmount(""); setReason(""); setSent(true);
    load();
  }
  async function cancel(r) {
    if (!window.confirm("Cancel this request?")) return;
    const { error: e } = await supabase.rpc("advance_request_cancel", { p_id: r.id });
    if (e) return alert(e.message);
    load();
  }

  return (
    <div style={{ padding: "16px 16px 90px", maxWidth: 640, margin: "0 auto" }}>
      <p className="bsf-eyebrow">HR</p>
      <h2 style={{ margin: "0 0 4px", fontSize: 20, fontWeight: 700, color: COLORS.ink }}>Salary advance</h2>
      <p style={{ ...small, marginBottom: 12 }}>Ms Myriam approves each request and Mr Kouamé pays it. The full amount is taken from your next payslip. Only you, Ms Myriam and Mr Kouamé see your requests.</p>
      {!info && <p style={small}>Loading…</p>}
      {info && !info.on_payroll && <p style={{ ...card, ...small }}>You are not on the school payroll on the Hub yet. Ask Mr Kouamé.</p>}
      {info && info.on_payroll && (
        <section style={card}>
          <div style={{ background: COLORS.neutralBg, borderRadius: 10, padding: "10px 12px", marginBottom: 12 }}>
            <p style={small}>You can ask for up to</p>
            <p style={{ margin: "2px 0", fontSize: 22, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{money(info.can_ask ? info.max : 0)}</p>
            <p style={small}>One advance a month, up to {money(info.cap)} and never more than half of your net salary.</p>
          </div>
          {sent && <p style={{ ...small, color: COLORS.ok, marginBottom: 8 }}>Request sent. You will get a notification when Ms Myriam has decided.</p>}
          {!info.can_ask
            ? <p style={{ ...small, color: COLORS.warn }}>{WHY[info.why] || "You cannot ask for an advance right now."}</p>
            : (
              <>
                <label style={label} htmlFor="adv-amount">Amount (FCFA)</label>
                <input id="adv-amount" inputMode="numeric" style={input} value={amount} placeholder={String(info.max)} onChange={(e) => setAmount(e.target.value)} />
                <label style={{ ...label, marginTop: 10 }} htmlFor="adv-reason">Reason (optional)</label>
                <input id="adv-reason" style={input} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
                {error && <p style={{ ...small, color: COLORS.bad, marginTop: 8 }}>{error}</p>}
                <button style={{ ...primaryBtn, marginTop: 12, width: "100%" }} disabled={busy} onClick={send}>{busy ? "Sending…" : "Send request"}</button>
              </>
            )}
        </section>
      )}
      {list.length > 0 && (
        <section style={card}>
          <h3 style={{ margin: "0 0 8px", fontSize: 16, fontWeight: 600, color: COLORS.ink }}>My requests</h3>
          {list.map((r) => {
            const st = ADVANCE_STATUS[r.status] || ADVANCE_STATUS.pending;
            return (
              <div key={r.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "8px 0", borderTop: `1px solid ${COLORS.line}`, fontSize: 14 }}>
                <span>{fmtDate(r.created_at)} · <strong>{money(r.amount)}</strong>{r.reason ? <span style={{ ...small, display: "block" }}>{r.reason}</span> : null}
                  {r.decision_note ? <span style={{ ...small, display: "block" }}>Ms Myriam: {r.decision_note}</span> : null}</span>
                <span style={row}>
                  <span style={pill(st.tone)}>{st.label}</span>
                  {r.status === "pending" && <button style={{ ...ghostBtn, minHeight: 32, padding: "4px 10px" }} onClick={() => cancel(r)}>Cancel</button>}
                </span>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}

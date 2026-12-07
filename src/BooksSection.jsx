import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { supabase } from "./lib/supabaseClient";
import { formatCurrency } from "./lib/format";
import { COLORS, card as cardToken, chip, chipOn, primaryBtn, ghostBtn, input, label, pill } from "./ui/tokens";

// The books (Myri, 7 Dec 2026). Part of Finance: Ms Myriam and Mr Kouamé only.
// Built by the database (finance_ledger in supabase/finance-step4-books.sql) from expenses,
// School fees receipts, Canteen and bus payments, paid payroll, advances and manual entries.
// Staff screen, English only.

const card = { ...cardToken, marginBottom: 12 };
const h3 = { margin: "0 0 10px", fontSize: 16, fontWeight: 600, color: COLORS.ink };
const small = { fontSize: 13, color: COLORS.muted, margin: 0 };
const row = { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" };
const Pill = ({ tone, children }) => <span style={pill(tone)}>{children}</span>;
const money = (v) => formatCurrency(v);
const num = (v) => (Number(v) ? Math.round(Number(v)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ") : "");
const digitsOnly = (s) => Number(String(s ?? "").replace(/[^0-9]/g, "")) || 0;
const pad = (x) => String(x).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtDate = (s) => (s ? new Date(String(s).slice(0, 10) + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
const monthLabel = (s) => new Date(String(s).slice(0, 10) + "T12:00:00").toLocaleDateString("en-GB", { month: "long", year: "numeric" });
const th = { textAlign: "left", padding: "8px 8px", fontSize: 12, color: COLORS.muted, fontWeight: 600, whiteSpace: "nowrap" };
const td = { padding: "7px 8px", borderTop: `1px solid ${COLORS.line}`, fontSize: 13.5 };
const tdn = { ...td, textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" };
const acctKey = (l) => `${l.account_code || ""}|${l.account_name || ""}`;
const acctLabel = (l) => (l.account_code ? `${l.account_code} ${l.account_name}` : `${l.account_name} (no account no.)`);

function schoolYearStart(d = new Date()) {
  return d.getMonth() >= 8 ? `${d.getFullYear()}-09-01` : `${d.getFullYear() - 1}-09-01`;
}

function downloadCsv(name, rows) {
  const esc = (v) => { const s = String(v ?? ""); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const text = "﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function BooksSection({ approver, accounts }) {
  const [view, setView] = useState("journal");
  const [from, setFrom] = useState(schoolYearStart());
  const [to, setTo] = useState(iso(new Date()));
  const [lines, setLines] = useState(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let live = true;
    setLines(null); setError("");
    supabase.rpc("finance_ledger", { p_from: from, p_to: to }).then(({ data, error }) => {
      if (!live) return;
      if (error) setError(error.message);
      setLines(data || []);
    });
    return () => { live = false; };
  }, [from, to, reload]);

  const views = [["journal", "Journal"], ["ledger", "General ledger"], ["trial", "Trial balance"], ["income", "Income statement"],
    ["reconcile", "Bank reconciliation"], ["close", "Month close"], ["entry", "New entry"], ["chart", "Chart of accounts"]];
  const uncoded = (lines || []).filter((l) => !l.account_code || l.account_code === "471");
  const needsPeriod = !["close", "entry", "chart", "reconcile"].includes(view);

  return (
    <>
      <div style={{ ...row, marginBottom: 12 }}>
        {views.map(([id, t]) => <button key={id} style={view === id ? chipOn : chip} onClick={() => setView(id)}>{t}</button>)}
      </div>
      {needsPeriod && (
        <div style={{ ...row, marginBottom: 12 }}>
          <label style={{ ...small, display: "flex", gap: 6, alignItems: "center" }}>From <input type="date" style={{ ...input, maxWidth: 170 }} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label style={{ ...small, display: "flex", gap: 6, alignItems: "center" }}>To <input type="date" style={{ ...input, maxWidth: 170 }} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
      )}
      {error && <p style={{ ...card, color: COLORS.bad }}>{error}</p>}
      {needsPeriod && uncoded.length > 0 && (
        <p style={{ ...card, background: COLORS.warnBg, borderColor: COLORS.warn, color: COLORS.warn, fontSize: 13.5 }}>
          {uncoded.length} line{uncoded.length > 1 ? "s" : ""} in this period {uncoded.length > 1 ? "have" : "has"} no account number or {uncoded.length > 1 ? "are" : "is"} waiting in 471 (to allocate): fee receipts with a mixed or missing payment method, or categories and money accounts without a number. Fix them in Settings, Money accounts or Chart of accounts.
        </p>
      )}
      {needsPeriod && lines === null && !error && <p style={small}>Loading…</p>}
      {lines && view === "journal" && <Journal lines={lines} from={from} to={to} />}
      {lines && view === "ledger" && <Ledger lines={lines} />}
      {lines && view === "trial" && <Trial lines={lines} from={from} to={to} />}
      {lines && view === "income" && <IncomeStatement lines={lines} from={from} to={to} />}
      {view === "reconcile" && <Reconcile accounts={accounts} />}
      {view === "close" && <MonthClose approver={approver} />}
      {view === "entry" && <NewEntry accounts={accounts} onSaved={() => { setReload((x) => x + 1); setView("journal"); }} />}
      {view === "chart" && <Chart accounts={accounts} />}
    </>
  );
}

// ---------------------------------------------------------------- Journal

function Journal({ lines, from, to }) {
  const [journal, setJournal] = useState("All");
  const journals = ["All", ...Array.from(new Set(lines.map((l) => l.journal)))];
  const shown = lines.filter((l) => journal === "All" || l.journal === journal);
  const last = shown.slice(-400);
  const totals = shown.reduce((a, l) => ({ d: a.d + Number(l.debit), c: a.c + Number(l.credit) }), { d: 0, c: 0 });
  function exportCsv() {
    downloadCsv(`journal_${from}_${to}.csv`, [["Date", "Journal", "Source", "Ref", "Description", "Account", "Account name", "Debit", "Credit"],
      ...shown.map((l) => [l.entry_date, l.journal, l.source, l.ref || "", l.description, l.account_code, l.account_name, l.debit, l.credit])]);
  }
  return (
    <>
      <div style={{ ...row, justifyContent: "space-between", marginBottom: 10 }}>
        <div style={row}>{journals.map((j) => <button key={j} style={journal === j ? chipOn : chip} onClick={() => setJournal(j)}>{j}</button>)}</div>
        <button style={ghostBtn} onClick={exportCsv}><Download size={14} /> Excel (CSV)</button>
      </div>
      <p style={{ ...small, marginBottom: 8 }}>Debits {money(totals.d)} · credits {money(totals.c)} {totals.d === totals.c ? "· balanced" : "· NOT balanced"}{shown.length > last.length ? ` · showing the latest ${last.length} of ${shown.length} lines (the export has all)` : ""}</p>
      <section style={{ ...card, padding: 0, overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>Date</th><th style={th}>Journal</th><th style={th}>Description</th><th style={th}>Account</th><th style={{ ...th, textAlign: "right" }}>Debit</th><th style={{ ...th, textAlign: "right" }}>Credit</th></tr></thead>
          <tbody>
            {last.map((l, i) => (
              <tr key={i}>
                <td style={{ ...td, whiteSpace: "nowrap" }}>{fmtDate(l.entry_date)}</td>
                <td style={{ ...td, whiteSpace: "nowrap" }}>{l.journal}</td>
                <td style={td}>{l.description}<span style={{ ...small, display: "block" }}>{l.source}</span></td>
                <td style={{ ...td, color: l.account_code && l.account_code !== "471" ? COLORS.ink : COLORS.warn }}>{acctLabel(l)}</td>
                <td style={tdn}>{num(l.debit)}</td><td style={tdn}>{num(l.credit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

// ---------------------------------------------------------------- Trial balance and ledger

function useAccounts(lines) {
  return useMemo(() => {
    const map = new Map();
    lines.forEach((l) => {
      const k = acctKey(l);
      const a = map.get(k) || { key: k, code: l.account_code, name: l.account_name, debit: 0, credit: 0 };
      a.debit += Number(l.debit); a.credit += Number(l.credit);
      map.set(k, a);
    });
    return Array.from(map.values()).sort((a, b) => (a.code || "zzz").localeCompare(b.code || "zzz") || a.name.localeCompare(b.name));
  }, [lines]);
}

function Trial({ lines, from, to }) {
  const accts = useAccounts(lines);
  const d = accts.reduce((s, a) => s + a.debit, 0), c = accts.reduce((s, a) => s + a.credit, 0);
  function exportCsv() {
    downloadCsv(`trial_balance_${from}_${to}.csv`, [["Account", "Account name", "Debit", "Credit", "Debit balance", "Credit balance"],
      ...accts.map((a) => [a.code, a.name, a.debit, a.credit, Math.max(0, a.debit - a.credit), Math.max(0, a.credit - a.debit)]),
      ["", "Total", d, c, "", ""]]);
  }
  return (
    <>
      <div style={{ ...row, justifyContent: "space-between", marginBottom: 10 }}>
        <p style={small}>{fmtDate(from)} to {fmtDate(to)} · {d === c ? "balanced" : "NOT balanced"}</p>
        <button style={primaryBtn} onClick={exportCsv}><Download size={14} /> Export for DAF Expert (Excel)</button>
      </div>
      <section style={{ ...card, padding: 0, overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>Account</th><th style={{ ...th, textAlign: "right" }}>Debit</th><th style={{ ...th, textAlign: "right" }}>Credit</th><th style={{ ...th, textAlign: "right" }}>Debit balance</th><th style={{ ...th, textAlign: "right" }}>Credit balance</th></tr></thead>
          <tbody>
            {accts.map((a) => (
              <tr key={a.key}>
                <td style={{ ...td, color: a.code && a.code !== "471" ? COLORS.ink : COLORS.warn }}>{acctLabel({ account_code: a.code, account_name: a.name })}</td>
                <td style={tdn}>{num(a.debit)}</td><td style={tdn}>{num(a.credit)}</td>
                <td style={tdn}>{num(Math.max(0, a.debit - a.credit))}</td><td style={tdn}>{num(Math.max(0, a.credit - a.debit))}</td>
              </tr>
            ))}
            <tr><td style={{ ...td, fontWeight: 700 }}>Total</td><td style={{ ...tdn, fontWeight: 700 }}>{num(d)}</td><td style={{ ...tdn, fontWeight: 700 }}>{num(c)}</td><td style={td}></td><td style={td}></td></tr>
          </tbody>
        </table>
      </section>
      <p style={small}>DAF Expert imports a trial balance from Excel to produce the year-end statements. The file opens in Excel; save it as .xlsx if DAF Expert asks for it.</p>
    </>
  );
}

function Ledger({ lines }) {
  const accts = useAccounts(lines);
  const [key, setKey] = useState("");
  const pick = key || accts[0]?.key || "";
  let bal = 0;
  const rows = lines.filter((l) => acctKey(l) === pick);
  return (
    <>
      <label style={label} htmlFor="gl-acc">Account</label>
      <select id="gl-acc" style={{ ...input, maxWidth: 420, marginBottom: 12 }} value={pick} onChange={(e) => setKey(e.target.value)}>
        {accts.map((a) => <option key={a.key} value={a.key}>{acctLabel({ account_code: a.code, account_name: a.name })}</option>)}
      </select>
      <section style={{ ...card, padding: 0, overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>Date</th><th style={th}>Description</th><th style={{ ...th, textAlign: "right" }}>Debit</th><th style={{ ...th, textAlign: "right" }}>Credit</th><th style={{ ...th, textAlign: "right" }}>Balance</th></tr></thead>
          <tbody>
            {rows.map((l, i) => {
              bal += Number(l.debit) - Number(l.credit);
              return (
                <tr key={i}>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{fmtDate(l.entry_date)}</td>
                  <td style={td}>{l.description}<span style={{ ...small, display: "block" }}>{l.journal} · {l.source}</span></td>
                  <td style={tdn}>{num(l.debit)}</td><td style={tdn}>{num(l.credit)}</td>
                  <td style={{ ...tdn, fontWeight: 600 }}>{bal < 0 ? `${num(-bal)} Cr` : `${num(bal)} Dr`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </>
  );
}

// ---------------------------------------------------------------- Income statement

function IncomeStatement({ lines, from, to }) {
  const accts = useAccounts(lines);
  const income = accts.filter((a) => (a.code || "").startsWith("7"));
  const costs = accts.filter((a) => (a.code || "").startsWith("6"));
  const ti = income.reduce((s, a) => s + a.credit - a.debit, 0);
  const tc = costs.reduce((s, a) => s + a.debit - a.credit, 0);
  const uncodedCosts = lines.filter((l) => l.source === "Expense" && Number(l.debit) > 0 && !l.account_code).reduce((s, l) => s + Number(l.debit), 0);
  const block = (title, list, sign) => (
    <section style={card}>
      <h3 style={h3}>{title}</h3>
      {list.length === 0 && <p style={small}>None in this period.</p>}
      {list.map((a) => (
        <div key={a.key} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "6px 0", borderTop: `1px solid ${COLORS.line}`, fontSize: 14 }}>
          <span>{a.code} {a.name}</span><strong style={{ fontVariantNumeric: "tabular-nums" }}>{money(sign * (a.debit - a.credit))}</strong>
        </div>
      ))}
    </section>
  );
  return (
    <>
      <p style={{ ...small, marginBottom: 10 }}>{fmtDate(from)} to {fmtDate(to)}</p>
      {block("Income (class 7)", income, -1)}
      {block("Costs (class 6)", costs, 1)}
      {uncodedCosts > 0 && <p style={{ ...card, color: COLORS.warn, background: COLORS.warnBg, fontSize: 13.5 }}>{money(uncodedCosts)} of expenses are in categories without an account number and are not counted here yet.</p>}
      <section style={{ ...card, background: ti - tc >= 0 ? COLORS.okBg : COLORS.badBg }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 16, fontWeight: 700, color: ti - tc >= 0 ? COLORS.ok : COLORS.bad }}>
          <span>Result for the period</span><span>{money(ti - tc)}</span>
        </div>
      </section>
    </>
  );
}

// ---------------------------------------------------------------- Bank reconciliation

function Reconcile({ accounts }) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const { data: checks } = await supabase.from("finance_balance_checks").select("*").order("checked_on", { ascending: false });
      const latest = {};
      (checks || []).forEach((c) => { if (!latest[c.account_id]) latest[c.account_id] = c; });
      const out = [];
      for (const a of accounts.filter((x) => x.active)) {
        const c = latest[a.id];
        if (!c) { out.push({ a, c: null }); continue; }
        const { data } = await supabase.rpc("finance_ledger", { p_from: "2000-01-01", p_to: c.checked_on });
        const book = (data || []).filter((l) => l.account_name === a.name && (l.account_code || "") === (a.account_code || ""))
          .reduce((s, l) => s + Number(l.debit) - Number(l.credit), 0);
        out.push({ a, c, book });
      }
      if (live) setRows(out);
    })();
    return () => { live = false; };
  }, [accounts]);
  if (!rows) return <p style={small}>Loading…</p>;
  return (
    <>
      <p style={{ ...small, marginBottom: 10 }}>For each money account: the balance in the books on the day of the last balance check, against the balance on the statement, the app or the cash count. A difference means something is missing from the Hub or was entered twice. The opening balance must be entered once, as a manual entry in the Opening journal.</p>
      {rows.map(({ a, c, book }) => {
        const diff = c ? Number(c.balance) - book : 0;
        return (
          <section key={a.id} style={card}>
            <div style={{ ...row, justifyContent: "space-between" }}>
              <h3 style={{ ...h3, margin: 0 }}>{a.name}</h3>
              {!c ? <Pill tone="neutral">No balance check yet</Pill> : diff === 0 ? <Pill tone="ok">Matched</Pill> : <Pill tone="bad">Difference {money(diff)}</Pill>}
            </div>
            {c && (
              <div style={{ marginTop: 8 }}>
                {[["Checked balance, " + fmtDate(c.checked_on), c.balance], ["Books on the same day", book], ["Difference", diff]].map(([t, v]) => (
                  <div key={t} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0", borderTop: `1px solid ${COLORS.line}`, fontSize: 14 }}><span>{t}</span><strong style={{ fontVariantNumeric: "tabular-nums" }}>{money(v)}</strong></div>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------- Month close

function MonthClose({ approver }) {
  const [months, setMonths] = useState([]);
  const [error, setError] = useState("");
  async function load() {
    const { data, error } = await supabase.from("finance_closed_months").select("*").order("month", { ascending: false });
    if (error) setError(error.message);
    setMonths(data || []);
  }
  useEffect(() => { load(); }, []);
  const now = new Date();
  const choices = Array.from({ length: 6 }, (_, i) => iso(new Date(now.getFullYear(), now.getMonth() - 1 - i, 1)));
  const byMonth = Object.fromEntries(months.map((m) => [m.month, m]));
  async function act(m, close) {
    let reason = null;
    if (!close) { reason = window.prompt(`Why reopen ${monthLabel(m)}?`); if (!reason) return; }
    else if (!window.confirm(`Close ${monthLabel(m)}? Nothing dated in that month can then be added or changed in Finance.`)) return;
    const { error } = await supabase.rpc("finance_close_month", { p_month: m, p_close: close, p_reason: reason });
    if (error) return setError(error.message);
    load();
  }
  return (
    <>
      <section style={card}>
        <h3 style={h3}>Before closing a month</h3>
        <ol style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: COLORS.text2, lineHeight: 1.7 }}>
          <li>Every expense is recorded, with its receipt, and decided.</li>
          <li>The payroll is marked paid.</li>
          <li>Each money account has a balance check at the end of the month, and Bank reconciliation shows "Matched".</li>
          <li>Nothing is waiting in 471 (to allocate).</li>
        </ol>
        <p style={{ ...small, marginTop: 8 }}>School fees, Canteen and bus payments are recorded in their own tabs; closing a month here does not lock those tabs.</p>
      </section>
      {error && <p style={{ ...card, color: COLORS.bad }}>{error}</p>}
      {choices.map((m) => {
        const c = byMonth[m];
        const closed = c && !c.reopened_at;
        return (
          <section key={m} style={{ ...card, display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <span>
              <strong>{monthLabel(m)}</strong>
              <span style={{ ...small, display: "block" }}>{closed ? `Closed ${fmtDate(c.closed_at)}` : c?.reopened_at ? `Reopened ${fmtDate(c.reopened_at)}: ${c.reopen_reason}` : "Open"}</span>
            </span>
            <span style={row}>
              {closed ? <Pill tone="ok">Closed</Pill> : <Pill tone="neutral">Open</Pill>}
              {!closed && <button style={primaryBtn} onClick={() => act(m, true)}>Close month</button>}
              {closed && approver && <button style={ghostBtn} onClick={() => act(m, false)}>Reopen</button>}
            </span>
          </section>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------- New manual entry

function NewEntry({ accounts, onSaved }) {
  const [chart, setChart] = useState([]);
  const [f, setF] = useState({ entry_date: iso(new Date()), journal: "Miscellaneous", description: "" });
  const blank = { target: "", debit: "", credit: "" };
  const [lines, setLines] = useState([blank, blank]);
  const [error, setError] = useState("");
  useEffect(() => { supabase.from("finance_chart").select("*").eq("active", true).order("code").then(({ data }) => setChart(data || [])); }, []);
  const d = lines.reduce((s, l) => s + digitsOnly(l.debit), 0), c = lines.reduce((s, l) => s + digitsOnly(l.credit), 0);
  const setLine = (i, k, v) => setLines(lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  async function save() {
    setError("");
    if (!f.description.trim()) return setError("Write a description.");
    const body = lines.filter((l) => l.target && (digitsOnly(l.debit) || digitsOnly(l.credit))).map((l) => ({
      ...(l.target.startsWith("m:") ? { money_account_id: l.target.slice(2) } : { account_code: l.target.slice(2) }),
      debit: digitsOnly(l.debit), credit: digitsOnly(l.credit)
    }));
    if (body.some((l) => l.debit && l.credit)) return setError("Each line is either a debit or a credit.");
    const { error } = await supabase.rpc("finance_save_entry", { p_date: f.entry_date, p_journal: f.journal, p_description: f.description, p_lines: body });
    if (error) return setError(error.message);
    onSaved();
  }
  return (
    <section style={card}>
      <h3 style={h3}>New manual entry</h3>
      <p style={small}>For opening balances, money moved between accounts (e.g. cash taken to the bank), bank fees, other income and corrections. Debits must equal credits.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0 16px" }}>
        <div><label style={label} htmlFor="je-date">Date</label><input id="je-date" type="date" style={input} value={f.entry_date} onChange={(e) => setF({ ...f, entry_date: e.target.value })} /></div>
        <div><label style={label} htmlFor="je-j">Journal</label>
          <select id="je-j" style={input} value={f.journal} onChange={(e) => setF({ ...f, journal: e.target.value })}>
            {["Opening", "Bank", "Cash", "Mobile money", "Miscellaneous"].map((j) => <option key={j}>{j}</option>)}
          </select></div>
        <div style={{ gridColumn: "1 / -1" }}><label style={label} htmlFor="je-desc">Description</label><input id="je-desc" style={input} maxLength={200} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="e.g. Cash deposited at the bank" /></div>
      </div>
      <div style={{ marginTop: 12 }}>
        {lines.map((l, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(200px, 2fr) minmax(100px, 1fr) minmax(100px, 1fr)", gap: 8, marginBottom: 8 }}>
            <select aria-label={`Account, line ${i + 1}`} style={input} value={l.target} onChange={(e) => setLine(i, "target", e.target.value)}>
              <option value="">Account…</option>
              <optgroup label="Money accounts">{accounts.filter((a) => a.active).map((a) => <option key={a.id} value={`m:${a.id}`}>{a.account_code ? `${a.account_code} ` : ""}{a.name}</option>)}</optgroup>
              <optgroup label="Chart of accounts">{chart.map((x) => <option key={x.code} value={`c:${x.code}`}>{x.code} {x.name}</option>)}</optgroup>
            </select>
            <input aria-label={`Debit, line ${i + 1}`} inputMode="numeric" placeholder="Debit" style={{ ...input, textAlign: "right" }} value={l.debit} onChange={(e) => setLine(i, "debit", e.target.value)} />
            <input aria-label={`Credit, line ${i + 1}`} inputMode="numeric" placeholder="Credit" style={{ ...input, textAlign: "right" }} value={l.credit} onChange={(e) => setLine(i, "credit", e.target.value)} />
          </div>
        ))}
        <button style={ghostBtn} onClick={() => setLines([...lines, blank])}>Add a line</button>
      </div>
      <p style={{ ...small, marginTop: 10, color: d === c && d > 0 ? COLORS.ok : COLORS.warn }}>Debits {money(d)} · credits {money(c)} {d === c && d > 0 ? "· balanced" : "· must be equal"}</p>
      {error && <p style={{ ...small, color: COLORS.bad, marginTop: 8 }}>{error}</p>}
      <button style={{ ...primaryBtn, marginTop: 12 }} disabled={!(d === c && d > 0)} onClick={save}>Save entry</button>
    </section>
  );
}

// ---------------------------------------------------------------- Chart of accounts and posting rules

function Chart({ accounts }) {
  const [chart, setChart] = useState([]);
  const [incomeMap, setIncomeMap] = useState([]);
  const [methodMap, setMethodMap] = useState([]);
  const [methods, setMethods] = useState([]);
  const [nw, setNw] = useState({ code: "", name: "" });
  const [error, setError] = useState("");
  async function load() {
    const [c, i, m, r] = await Promise.all([
      supabase.from("finance_chart").select("*").order("code"),
      supabase.from("finance_income_map").select("*").order("source"),
      supabase.from("finance_method_map").select("*").order("method"),
      supabase.rpc("finance_ledger", { p_from: "2000-01-01", p_to: iso(new Date()) })
    ]);
    if (c.error || i.error || m.error) setError((c.error || i.error || m.error).message);
    setChart(c.data || []); setIncomeMap(i.data || []); setMethodMap(m.data || []);
    // Payment methods seen on School fees receipts that are not mapped yet.
    const seen = new Set((r.data || []).filter((l) => l.account_code === "471" && l.source === "School fees").map((l) => (l.description.split(" · ")[1] || "").trim()).filter(Boolean));
    setMethods(Array.from(seen));
  }
  useEffect(() => { load(); }, []);
  async function addCode() {
    if (!/^[0-9]{2,8}$/.test(nw.code) || !nw.name.trim()) return setError("Enter a number (2 to 8 digits) and a name.");
    const { error } = await supabase.from("finance_chart").insert({ code: nw.code, name: nw.name.trim() });
    if (error) return setError(error.message);
    setNw({ code: "", name: "" }); load();
  }
  async function rename(c) {
    const name = window.prompt(`Name for account ${c.code}`, c.name);
    if (!name) return;
    const { error } = await supabase.from("finance_chart").update({ name: name.trim() }).eq("code", c.code);
    if (error) return alert(error.message);
    load();
  }
  async function setIncome(source, code) {
    const { error } = await supabase.from("finance_income_map").upsert({ source, account_code: code || null });
    if (error) return alert(error.message);
    load();
  }
  async function setMethod(method, account_id) {
    const { error } = await supabase.from("finance_method_map").upsert({ method, account_id: account_id || null });
    if (error) return alert(error.message);
    load();
  }
  const allMethods = Array.from(new Set([...methodMap.map((m) => m.method), ...methods]));
  return (
    <>
      {error && <p style={{ ...card, color: COLORS.bad }}>{error}</p>}
      <section style={card}>
        <h3 style={h3}>Where money in goes</h3>
        <p style={{ ...small, marginBottom: 8 }}>The money account for each payment method on School fees receipts, and for Canteen and bus payments. Methods not listed go to 471 (to allocate).</p>
        {allMethods.map((m) => (
          <div key={m} style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", padding: "6px 0", borderTop: `1px solid ${COLORS.line}`, fontSize: 14 }}>
            <span>{m}</span>
            <select aria-label={`Money account for ${m}`} style={{ ...input, maxWidth: 220 }} value={methodMap.find((x) => x.method === m)?.account_id || ""} onChange={(e) => setMethod(m, e.target.value)}>
              <option value="">471 To allocate</option>
              {accounts.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
        ))}
      </section>
      <section style={card}>
        <h3 style={h3}>Income accounts</h3>
        {incomeMap.map((x) => (
          <div key={x.source} style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", padding: "6px 0", borderTop: `1px solid ${COLORS.line}`, fontSize: 14 }}>
            <span>{x.source}</span>
            <select aria-label={`Account for ${x.source}`} style={{ ...input, maxWidth: 320 }} value={x.account_code || ""} onChange={(e) => setIncome(x.source, e.target.value)}>
              <option value="">No account</option>
              {chart.filter((c) => c.code.startsWith("7")).map((c) => <option key={c.code} value={c.code}>{c.code} {c.name}</option>)}
            </select>
          </div>
        ))}
        <p style={{ ...small, marginTop: 8 }}>Expense categories get their account numbers in Settings; money accounts in Money accounts.</p>
      </section>
      <section style={card}>
        <h3 style={h3}>Chart of accounts (SYSCOHADA)</h3>
        <p style={{ ...small, marginBottom: 8 }}>To be confirmed by Mr Kouamé. Payroll posts to 661, 663, 664, 641, 632, 431, 447, 421 and 422.</p>
        {chart.map((c) => (
          <div key={c.code} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "6px 0", borderTop: `1px solid ${COLORS.line}`, fontSize: 14 }}>
            <span><strong>{c.code}</strong> {c.name}</span>
            <button style={{ ...ghostBtn, minHeight: 32, padding: "4px 10px" }} onClick={() => rename(c)}>Rename</button>
          </div>
        ))}
        <div style={{ display: "grid", gridTemplateColumns: "120px 1fr", gap: 8, marginTop: 10 }}>
          <input aria-label="New account number" inputMode="numeric" style={input} placeholder="Number" value={nw.code} onChange={(e) => setNw({ ...nw, code: e.target.value.trim() })} />
          <input aria-label="New account name" style={input} placeholder="Name" value={nw.name} onChange={(e) => setNw({ ...nw, name: e.target.value })} />
        </div>
        <button style={{ ...ghostBtn, marginTop: 10 }} onClick={addCode}>Add account</button>
      </section>
    </>
  );
}

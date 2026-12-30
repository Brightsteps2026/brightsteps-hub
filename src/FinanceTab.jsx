import { useEffect, useState } from "react";
import { Paperclip, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "./lib/supabaseClient";
import { uploadAttachment, getAttachmentUrl } from "./lib/attachments";
import { formatCurrency } from "./lib/format";
import PayrollSection from "./PayrollSection";
import BooksSection from "./BooksSection";
import { t, tx, loc, setFinanceLang } from "./lib/financeLang";
import { COLORS, card as cardToken, chip, chipOn, primaryBtn, ghostBtn, input, label, pill } from "./ui/tokens";

// Finance (Myri, 7 Dec 2026). Staff screen, English only.
// Seen only by the finance office (supabase/finance-step1.sql): Ms Myriam (approves) and
// Mr Kouamé (records). Step 1: overview, expenses with receipts and approval, money accounts.
// Budget, payroll and the books come in later steps.

const wrap = { padding: "16px 16px 90px", maxWidth: 1040, margin: "0 auto" };
const card = { ...cardToken, marginBottom: 12 };
const heading = { margin: "0 0 4px", fontSize: 20, fontWeight: 700, color: COLORS.ink };
const h3 = { margin: "0 0 10px", fontSize: 16, fontWeight: 600, color: COLORS.ink };
const small = { fontSize: 13, color: COLORS.muted, margin: 0 };
const row = { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" };
const line = { display: "flex", justifyContent: "space-between", gap: 12, padding: "7px 0", borderBottom: `1px solid ${COLORS.line}`, fontSize: 14, fontVariantNumeric: "tabular-nums" };
const Pill = ({ tone, children }) => <span style={pill(tone)}>{children}</span>;

const money = (n) => formatCurrency(n);
const digitsOnly = (s) => Number(String(s || "").replace(/[^0-9]/g, "")) || 0;
const pad = (n) => String(n).padStart(2, "0");
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const monthStart = (key) => `${key}-01`;
const monthEnd = (key) => { const [y, m] = key.split("-").map(Number); return `${key}-${pad(new Date(y, m, 0).getDate())}`; };
const shiftMonth = (key, by) => { const [y, m] = key.split("-").map(Number); return monthKey(new Date(y, m - 1 + by, 1)); };
const monthLabel = (key) => { const [y, m] = key.split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString(loc(), { month: "long", year: "numeric" }); };
const fmtDate = (s) => (s ? new Date(String(s).slice(0, 10) + "T12:00:00").toLocaleDateString(loc(), { day: "numeric", month: "short", year: "numeric" }) : "");

const STATUS = {
  recorded: { label: "Recorded", tone: "ok" },
  pending: { label: "Waiting for Ms Myriam", tone: "warn" },
  approved: { label: "Approved", tone: "ok" },
  rejected: { label: "Not approved", tone: "bad" },
  query: { label: "Question from Ms Myriam", tone: "info" }
};
// Expense types (10 Dec 2026): fixed every month, variable (expected, amount changes), unplanned (emergency).
const TYPES = {
  fixed: { label: "Fixed", tone: "neutral", hint: "Same amount every month (from the fixed costs list)" },
  variable: { label: "Variable", tone: "info", hint: "Expected, but the amount changes (food, fuel, supplies)" },
  unplanned: { label: "Unplanned", tone: "warn", hint: "Not planned: an emergency, a breakdown, an urgent repair" }
};
const counts = (e) => e.status === "recorded" || e.status === "approved"; // money that has gone out
const KIND_LABEL = { bank: "Bank", cash: "Cash", mobile_money: "Mobile money" };

async function openFile(path) {
  try { window.open(await getAttachmentUrl(path), "_blank", "noopener"); }
  catch (e) { alert(tx("Couldn't open the receipt: ", "Impossible d'ouvrir le reçu : ") + e.message); }
}

export default function FinanceTab({ approver, payrollOnly = false }) {
  // Mr Kouamé sees all of Finance again (Myri, 21 Dec 2026): he records, Ms Myriam approves.
  // payrollOnly is now only for finance_office rows marked payroll_only.
  const [section, setSection] = useState(payrollOnly ? "payroll" : "overview");
  // French or English screens (Mr Kouamé: French by default). Remembered on this device.
  const [lang, setLangState] = useState(() => {
    try { const v = localStorage.getItem("bs-finance-lang") || localStorage.getItem("bs-payroll-lang"); if (v === "fr" || v === "en") return v; } catch { /* no storage */ }
    return approver ? "en" : "fr";
  });
  const setLang = (v) => { setLangState(v); try { localStorage.setItem("bs-finance-lang", v); } catch { /* no storage */ } };
  setFinanceLang(lang);
  const [month, setMonth] = useState(monthKey(new Date()));
  const [accounts, setAccounts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [settings, setSettings] = useState({ approval_limit: 100000 });
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  async function loadLists() {
    const [a, c, s] = await Promise.all([
      supabase.from("finance_accounts").select("*").order("sort"),
      supabase.from("finance_categories").select("*").order("sort"),
      supabase.from("finance_settings").select("*").eq("id", 1).maybeSingle()
    ]);
    const err = a.error || c.error || s.error;
    if (err) setError(err.message);
    setAccounts(a.data || []);
    setCategories(c.data || []);
    if (s.data) setSettings(s.data);
    setLoaded(true);
  }
  useEffect(() => { loadLists(); }, []);

  if (!loaded) return <div style={wrap}><p style={small}>{t("Loading…")}</p></div>;
  if (error) return <div style={wrap}><p style={{ ...card, color: COLORS.bad }}>{tx("Couldn't load Finance:", "Impossible de charger Finances :")} {error}</p></div>;

  const sections = payrollOnly ? [["payroll", "Payroll"]] : [["overview", "Overview"], ["expenses", "Expenses"], ["budget", "Budget"], ["payroll", "Payroll"], ["books", "Books"], ["accounts", "Money accounts"], ["settings", "Settings"]];
  return (
    <div style={wrap}>
      <p className="bsf-eyebrow">{t(payrollOnly ? "Payroll" : "Finance")}</p>
      <h2 style={heading}>{t(payrollOnly ? "Payroll" : "Finance")}</h2>
      <div style={{ ...row, justifyContent: "space-between", marginBottom: 12 }}>
        {!payrollOnly && <p style={small}>{t("Only Ms Myriam and Mr Kouamé see this page.")}</p>}
        <div style={row} role="group" aria-label="Language / Langue">
          <button style={lang === "fr" ? chipOn : chip} onClick={() => setLang("fr")}>Français</button>
          <button style={lang === "en" ? chipOn : chip} onClick={() => setLang("en")}>English</button>
        </div>
      </div>
      {section === "payroll" && <p style={{ ...small, marginTop: -6, marginBottom: 12 }}>{t("Payslips are always sent to staff in English.")}</p>}
      <div style={{ ...row, marginBottom: 14, display: payrollOnly ? "none" : undefined }}>
        {sections.map(([id, text]) => (
          <button key={id} style={section === id ? chipOn : chip} onClick={() => setSection(id)}>{t(text)}</button>
        ))}
      </div>
      {(section === "overview" || section === "expenses") && (
        <div style={{ ...row, marginBottom: 12 }}>
          <button style={ghostBtn} aria-label={t("Previous month")} onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={16} /></button>
          <strong style={{ fontSize: 16, minWidth: 150, textAlign: "center" }}>{monthLabel(month)}</strong>
          <button style={ghostBtn} aria-label={t("Next month")} onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={16} /></button>
          {month !== monthKey(new Date()) && <button style={ghostBtn} onClick={() => setMonth(monthKey(new Date()))}>{t("This month")}</button>}
        </div>
      )}
      {section === "overview" && <Overview month={month} accounts={accounts} categories={categories} approver={approver} onGo={setSection} />}
      {section === "expenses" && <Expenses month={month} accounts={accounts} categories={categories} approver={approver} limit={settings.approval_limit} />}
      {section === "budget" && <Budget approver={approver} categories={categories} />}
      {section === "payroll" && <PayrollSection approver={approver} accounts={accounts} />}
      {section === "books" && <BooksSection approver={approver} accounts={accounts} />}
      {section === "accounts" && <Accounts accounts={accounts} onChanged={loadLists} />}
      {section === "settings" && <Settings approver={approver} settings={settings} categories={categories} onChanged={loadLists} />}
    </div>
  );
}

// ---------------------------------------------------------------- Overview

function Overview({ month, accounts, categories, approver, onGo }) {
  const [moneyIn, setMoneyIn] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [checks, setChecks] = useState([]);
  const [sinceExpenses, setSinceExpenses] = useState([]);
  const [open, setOpen] = useState([]);
  const [byType, setByType] = useState({});
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    (async () => {
      const sixAgo = shiftMonth(month, -5);
      const [mi, ex, ch, op] = await Promise.all([
        supabase.rpc("finance_money_in", { p_from: monthStart(sixAgo), p_to: monthEnd(month) }),
        supabase.rpc("finance_money_out", { p_from: monthStart(sixAgo), p_to: monthEnd(month) }),
        supabase.from("finance_balance_checks").select("*").order("checked_on", { ascending: false }).order("created_at", { ascending: false }),
        supabase.from("finance_expenses").select("id, amount, status, description").in("status", ["pending", "query"])
      ]);
      const ty = await supabase.from("finance_expenses").select("amount, status, expense_type").gte("expense_date", monthStart(month)).lte("expense_date", monthEnd(month));
      if (!live) return;
      setByType((ty.data || []).filter(counts).reduce((a, e) => ({ ...a, [e.expense_type]: (a[e.expense_type] || 0) + Number(e.amount) }), {}));
      const err = mi.error || ex.error || ch.error || op.error;
      if (err) setError(err.message);
      setMoneyIn(mi.data || []);
      setExpenses(ex.data || []);
      setChecks(ch.data || []);
      setOpen(op.data || []);
      // Expenses since each account's last balance check.
      const latest = {};
      (ch.data || []).forEach((c) => { if (!latest[c.account_id]) latest[c.account_id] = c; });
      const earliest = Object.values(latest).map((c) => c.checked_on).sort()[0];
      if (earliest) {
        const { data } = await supabase.from("finance_expenses").select("account_id, expense_date, amount, status").gt("expense_date", earliest);
        if (live) setSinceExpenses(data || []);
      }
    })();
    return () => { live = false; };
  }, [month]);

  const catName = Object.fromEntries(categories.map((c) => [c.id, t(c.name)]));
  const inThis = moneyIn.filter((r) => r.month === month);
  const totalIn = inThis.reduce((s, r) => s + Number(r.amount), 0);
  const outThis = expenses.filter((e) => e.month === month);
  const totalOut = outThis.reduce((s, e) => s + Number(e.amount), 0);
  const byCat = {};
  outThis.forEach((e) => { byCat[e.category_id] = (byCat[e.category_id] || 0) + Number(e.amount); });
  const undated = moneyIn.find((r) => r.month === "undated");
  const pending = open.filter((e) => e.status === "pending");
  const queries = open.filter((e) => e.status === "query");

  const latest = {};
  checks.forEach((c) => { if (!latest[c.account_id]) latest[c.account_id] = c; });
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5));

  return (
    <>
      {error && <p style={{ ...card, color: COLORS.bad }}>{error}</p>}
      {approver && pending.length > 0 && (
        <button onClick={() => onGo("expenses")} style={{ ...card, width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit", borderColor: COLORS.warn, background: COLORS.warnBg }}>
          <strong style={{ color: COLORS.warn }}>{tx(`${pending.length} expense${pending.length > 1 ? "s" : ""} waiting for your approval`, `${pending.length} dépense(s) en attente de votre approbation`)}</strong>
          <span style={{ ...small, display: "block", marginTop: 4 }}>{tx(`${money(pending.reduce((s, e) => s + Number(e.amount), 0))} in total. Open Expenses to decide.`, `${money(pending.reduce((s, e) => s + Number(e.amount), 0))} au total. Ouvrez Dépenses pour décider.`)}</span>
        </button>
      )}
      {!approver && queries.length > 0 && (
        <button onClick={() => onGo("expenses")} style={{ ...card, width: "100%", textAlign: "left", cursor: "pointer", fontFamily: "inherit", borderColor: COLORS.info, background: COLORS.infoBg }}>
          <strong style={{ color: COLORS.info }}>{tx(`${queries.length} question${queries.length > 1 ? "s" : ""} from Ms Myriam`, `${queries.length} question(s) de Mme Myriam`)}</strong>
          <span style={{ ...small, display: "block", marginTop: 4 }}>{t("Open Expenses to answer.")}</span>
        </button>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 12 }}>
        <div style={{ ...cardToken }}><p style={small}>{t("Money in")}</p><p style={{ margin: "6px 0 0", fontSize: 22, fontWeight: 700 }}>{money(totalIn)}</p></div>
        <div style={{ ...cardToken }}><p style={small}>{t("Money out")}</p><p style={{ margin: "6px 0 0", fontSize: 22, fontWeight: 700 }}>{money(totalOut)}</p></div>
        <div style={{ ...cardToken, background: totalIn - totalOut >= 0 ? COLORS.okBg : COLORS.badBg }}>
          <p style={small}>{tx(`Result for ${monthLabel(month)}`, `Résultat de ${monthLabel(month)}`)}</p>
          <p style={{ margin: "6px 0 0", fontSize: 22, fontWeight: 700, color: totalIn - totalOut >= 0 ? COLORS.ok : COLORS.bad }}>{totalIn - totalOut >= 0 ? "+" : ""}{money(totalIn - totalOut)}</p>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 12, marginBottom: 12 }}>
        <section style={cardToken}>
          <h3 style={h3}>{t("Money in")}</h3>
          {inThis.length === 0 && <p style={small}>{t("Nothing received this month yet.")}</p>}
          {inThis.map((r) => <div key={r.source} style={line}><span>{t(r.source)}</span><span>{money(r.amount)}</span></div>)}
          <p style={{ ...small, marginTop: 8 }}>{t("From School fees receipts, Canteen and School bus payments on the Hub.")}</p>
          {undated && <p style={{ ...small, marginTop: 8, color: COLORS.warn }}>{tx(`${undated.source} school fees receipt${undated.source === "1" ? "" : "s"} (${money(undated.amount)}) have no payment date, so they are not counted in any month. Add the dates in School fees.`, `${undated.source} reçu(s) de scolarité (${money(undated.amount)}) sans date de paiement : ils ne sont comptés dans aucun mois. Ajoutez les dates dans Frais de scolarité.`)}</p>}
        </section>
        <section style={cardToken}>
          <h3 style={h3}>{t("Money out")}</h3>
          {outThis.length === 0 && <p style={small}>{t("Nothing recorded this month yet.")}</p>}
          {Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([id, amt]) => (
            <div key={id} style={line}><span>{catName[id] || t("Other")}</span><span>{money(amt)}</span></div>
          ))}
          {outThis.length > 0 && (() => {
            const payroll = Math.max(0, totalOut - Object.values(byType).reduce((a, v) => a + v, 0));
            return (
              <div style={{ marginTop: 10, padding: "8px 10px", background: COLORS.neutralBg, borderRadius: 8 }}>
                <p style={{ ...small, fontWeight: 600, color: COLORS.ink, marginBottom: 4 }}>{tx("By type", "Par type")}</p>
                {[["fixed", (byType.fixed || 0) + payroll], ["variable", byType.variable || 0], ["unplanned", byType.unplanned || 0]].map(([k, v]) => (
                  <div key={k} style={{ ...line, borderBottom: 0, padding: "3px 0" }}><span><Pill tone={TYPES[k].tone}>{t(TYPES[k].label)}</Pill></span><span>{money(v)}</span></div>
                ))}
                {payroll > 0 && <p style={{ ...small, marginTop: 4 }}>{tx("Fixed includes salaries paid.", "Les charges fixes incluent les salaires versés.")}</p>}
              </div>
            );
          })()}
          <p style={{ ...small, marginTop: 8 }}>{t("Expenses recorded or approved, and paid payroll (salaries with the school's charges). Waiting and not-approved expenses are left out.")}</p>
        </section>
      </div>

      <section style={card}>
        <h3 style={h3}>{t("Money accounts")}</h3>
        {accounts.filter((a) => a.active).map((a) => {
          const c = latest[a.id];
          const spent = c ? sinceExpenses.filter((e) => e.account_id === a.id && e.expense_date > c.checked_on && counts(e)).reduce((s, e) => s + Number(e.amount), 0) : 0;
          return (
            <div key={a.id} style={line}>
              <span><strong>{t(a.name)}</strong><span style={{ ...small, display: "block" }}>{c ? tx(`Checked ${fmtDate(c.checked_on)}${spent ? ` · ${money(spent)} of expenses paid from it since` : ""}`, `Contrôlé le ${fmtDate(c.checked_on)}${spent ? ` · ${money(spent)} de dépenses payées depuis` : ""}`) : t("No balance check yet")}</span></span>
              <span style={{ fontWeight: 600 }}>{c ? money(c.balance) : "—"}</span>
            </div>
          );
        })}
        <button style={{ ...ghostBtn, marginTop: 10 }} onClick={() => onGo("accounts")}>{t("Record a balance check")}</button>
      </section>

      <section style={card}>
        <h3 style={h3}>{t("Last 6 months")}</h3>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14, fontVariantNumeric: "tabular-nums" }}>
            <thead><tr style={{ color: COLORS.muted, fontSize: 12, textAlign: "right" }}><th style={{ textAlign: "left", padding: 6 }}>{t("Month")}</th><th style={{ padding: 6 }}>{t("In")}</th><th style={{ padding: 6 }}>{t("Out")}</th><th style={{ padding: 6 }}>{t("Result")}</th></tr></thead>
            <tbody>
              {months.map((m) => {
                const i = moneyIn.filter((r) => r.month === m).reduce((s, r) => s + Number(r.amount), 0);
                const o = expenses.filter((e) => e.month === m).reduce((s, e) => s + Number(e.amount), 0);
                return (
                  <tr key={m} style={{ borderTop: `1px solid ${COLORS.line}`, textAlign: "right" }}>
                    <td style={{ textAlign: "left", padding: 6 }}>{monthLabel(m)}</td>
                    <td style={{ padding: 6 }}>{money(i)}</td>
                    <td style={{ padding: 6 }}>{money(o)}</td>
                    <td style={{ padding: 6, fontWeight: 600, color: i - o >= 0 ? COLORS.ok : COLORS.bad }}>{money(i - o)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p style={{ ...small, marginTop: 8 }}>{t("Expenses only count once Mr Kouamé records them here, so months before Finance started show money out as 0.")}</p>
      </section>
    </>
  );
}

// ---------------------------------------------------------------- Expenses

function Expenses({ month, accounts, categories, approver, limit }) {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState([]);
  const [editing, setEditing] = useState(null); // null | "new" | expense
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  async function load() {
    setError("");
    const [a, b] = await Promise.all([
      supabase.from("finance_expenses").select("*").gte("expense_date", monthStart(month)).lte("expense_date", monthEnd(month)).order("expense_date", { ascending: false }).order("created_at", { ascending: false }),
      supabase.from("finance_expenses").select("*").in("status", ["pending", "query"]).order("expense_date")
    ]);
    if (a.error || b.error) setError((a.error || b.error).message);
    setItems(a.data || []);
    setOpen((b.data || []).filter((e) => e.expense_date.slice(0, 7) !== month));
  }
  useEffect(() => { load(); }, [month]);

  const catName = Object.fromEntries(categories.map((c) => [c.id, t(c.name)]));
  const accName = Object.fromEntries(accounts.map((a) => [a.id, t(a.name)]));
  const total = items.filter(counts).reduce((s, e) => s + Number(e.amount), 0);
  const typeTotal = (k) => items.filter((e) => counts(e) && e.expense_type === k).reduce((s, e) => s + Number(e.amount), 0);

  async function decide(e, decision, note) {
    setBusy(e.id);
    const { error } = await supabase.rpc("finance_decide_expense", { p_id: e.id, p_decision: decision, p_note: note || null });
    setBusy("");
    if (error) return alert(error.message);
    load();
  }
  async function answer(e, note) {
    setBusy(e.id);
    const { error } = await supabase.rpc("finance_resubmit_expense", { p_id: e.id, p_note: note });
    setBusy("");
    if (error) return alert(error.message);
    load();
  }
  async function remove(e) {
    if (!window.confirm(tx(`Delete "${e.description}" (${money(e.amount)})? It stays in the Finance history.`, `Supprimer « ${e.description} » (${money(e.amount)}) ? Elle reste dans l'historique de Finances.`))) return;
    const { error } = await supabase.from("finance_expenses").delete().eq("id", e.id);
    if (error) return alert(error.message);
    load();
  }

  if (editing) {
    return <ExpenseForm expense={editing === "new" ? null : editing} accounts={accounts} categories={categories} approver={approver} limit={limit}
      onDone={() => { setEditing(null); load(); }} />;
  }

  const list = (rows) => rows.map((e) => (
    <ExpenseRow key={e.id} e={e} cat={catName[e.category_id]} acc={accName[e.account_id]} approver={approver} busy={busy === e.id}
      onEdit={() => setEditing(e)} onDelete={() => remove(e)} onDecide={(d, n) => decide(e, d, n)} onAnswer={(n) => answer(e, n)} />
  ));

  return (
    <>
      {error && <p style={{ ...card, color: COLORS.bad }}>{error}</p>}
      <div style={{ ...row, justifyContent: "space-between", marginBottom: 12 }}>
        <p style={small}>{tx(`Spent in ${monthLabel(month)}:`, `Dépensé en ${monthLabel(month)} :`)} <strong style={{ color: COLORS.ink }}>{money(total)}</strong> · {tx(`over ${money(limit)} waits for Ms Myriam`, `au-delà de ${money(limit)}, attend Mme Myriam`)}</p>
        <button style={primaryBtn} onClick={() => setEditing("new")}>{t("Record an expense")}</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8, marginBottom: 12 }}>
        {Object.entries(TYPES).map(([k, ty]) => (
          <div key={k} style={{ ...cardToken, padding: "10px 12px" }} title={t(ty.hint)}>
            <Pill tone={ty.tone}>{t(ty.label)}</Pill>
            <p style={{ margin: "6px 0 0", fontSize: 17, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{money(typeTotal(k))}</p>
          </div>
        ))}
      </div>
      <RegularCosts month={month} items={items} accounts={accounts} categories={categories} approver={approver} onChanged={load} onEdit={setEditing} />
      {open.length > 0 && (
        <>
          <p style={{ ...small, fontWeight: 600, margin: "4px 0 8px" }}>{t("Still open from other months")}</p>
          {list(open)}
        </>
      )}
      {items.length === 0 && <p style={{ ...card, ...small }}>{tx(`No expenses recorded for ${monthLabel(month)}.`, `Aucune dépense enregistrée pour ${monthLabel(month)}.`)}</p>}
      {list(items)}
    </>
  );
}

// ---------------------------------------------------------------- Regular costs (10 Dec 2026)
// Fixed every month (set by Ms Myriam, finance_recurring) and the money sent to the chef each week.
// Both are saved as normal expenses, so they appear in the list, the budget and the books.

const dateOnly = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// Mondays of the weeks that start in this month.
function mondaysOf(key) {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y, m - 1, 1, 12);
  while (d.getDay() !== 1) d.setDate(d.getDate() + 1);
  const out = [];
  while (d.getMonth() === m - 1) { out.push(dateOnly(d)); d.setDate(d.getDate() + 7); }
  return out;
}
// The date to record a payment on: today in the current month, otherwise a day inside the shown month.
function payDateFor(key) {
  const today = todayStr();
  if (today.slice(0, 7) === key) return today;
  return today < monthStart(key) ? monthStart(key) : monthEnd(key);
}

// The money sent to the chef is tracked from January 2027 (Ms Myriam, 30 Dec 2026): no weeks to fill in before.
const CHEF_START = "2027-01-01";

function RegularCosts({ month, items, accounts, categories, approver, onChanged, onEdit }) {
  const [fixed, setFixed] = useState([]);
  const [editFixed, setEditFixed] = useState(false);
  const [acc, setAcc] = useState({});
  const [chef, setChef] = useState({});
  const [busy, setBusy] = useState("");
  const activeAccs = accounts.filter((a) => a.active);
  const defaultAcc = activeAccs[0]?.id || "";
  const accName = Object.fromEntries(accounts.map((a) => [a.id, t(a.name)]));
  const catName = Object.fromEntries(categories.map((c) => [c.id, t(c.name)]));
  const canteenCat = categories.find((c) => c.name === "Canteen food");

  async function loadFixed() {
    const { data } = await supabase.from("finance_recurring").select("*").order("sort").order("created_at");
    setFixed(data || []);
  }
  useEffect(() => { loadFixed(); }, []);

  async function markPaid(r) {
    setBusy(r.id);
    const { error } = await supabase.from("finance_expenses").insert({
      expense_date: payDateFor(month), description: `${r.name} – ${monthLabel(month)}`, category_id: r.category_id,
      account_id: acc[r.id] || r.account_id || defaultAcc, amount: r.amount, supplier: r.supplier || null, recurring_id: r.id, expense_type: "fixed"
    });
    setBusy("");
    if (error) return alert(error.message);
    onChanged();
  }

  async function saveChef(week) {
    const amount = digitsOnly(chef[week]?.amount);
    if (!amount) return alert(t("Enter the amount sent to the chef."));
    if (!canteenCat) return alert(tx('The "Canteen food" category is missing in Settings.', "La catégorie « Nourriture cantine » manque dans Paramètres."));
    setBusy(week);
    const label = new Date(week + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
    const { error } = await supabase.from("finance_expenses").insert({
      expense_date: week, week_of: week, description: `Canteen food – week of ${label}`, category_id: canteenCat.id,
      account_id: chef[week]?.account_id || defaultAcc, amount, supplier: "Chef", expense_type: "variable"
    });
    setBusy("");
    if (error) return alert(error.message);
    setChef((c) => ({ ...c, [week]: {} }));
    onChanged();
  }

  const active = fixed.filter((r) => r.active);
  const paidFor = (r) => items.find((e) => e.recurring_id === r.id && e.status !== "rejected");
  const fixedTotal = active.reduce((s, r) => s + Number(r.amount), 0);
  const weeks = mondaysOf(month).filter((w) => w >= CHEF_START);
  const chefRows = items.filter((e) => e.week_of);
  const chefTotal = chefRows.filter(counts).reduce((s, e) => s + Number(e.amount), 0);

  return (
    <>
      <section style={card}>
        <div style={{ ...row, justifyContent: "space-between" }}>
          <h3 style={{ ...h3, margin: 0 }}>{t("Fixed every month")}</h3>
          <span style={small}>{money(fixedTotal)} {tx("a month", "par mois")}</span>
        </div>
        {editFixed
          ? <FixedEditor fixed={fixed} categories={categories} accounts={activeAccs} onDone={() => { setEditFixed(false); loadFixed(); }} />
          : (
            <>
              {active.length === 0 && <p style={{ ...small, marginTop: 8 }}>{t("No fixed costs yet.")}</p>}
              {active.map((r) => {
                const paid = paidFor(r);
                return (
                  <div key={r.id} style={{ ...line, alignItems: "center", flexWrap: "wrap" }}>
                    <span style={{ flex: "1 1 160px" }}><strong style={{ color: COLORS.ink }}>{t(r.name)}</strong><br /><span style={small}>{catName[r.category_id]}</span></span>
                    <strong>{money(r.amount)}</strong>
                    {paid
                      ? <span style={{ ...row, flex: "0 0 auto" }}><Pill tone="ok">{t("Paid")} {fmtDate(paid.expense_date)} · {accName[paid.account_id] || ""}</Pill></span>
                      : (
                        <span style={{ ...row, flex: "0 0 auto" }}>
                          <select aria-label={`Paid from, ${r.name}`} style={{ ...input, width: 150, minHeight: 36 }} value={acc[r.id] || r.account_id || defaultAcc} onChange={(ev) => setAcc({ ...acc, [r.id]: ev.target.value })}>
                            {activeAccs.map((a) => <option key={a.id} value={a.id}>{t(a.name)}</option>)}
                          </select>
                          <button style={primaryBtn} disabled={busy === r.id} onClick={() => markPaid(r)}>{t("Mark as paid")}</button>
                        </span>
                      )}
                  </div>
                );
              })}
              {approver && <button style={{ ...ghostBtn, marginTop: 10 }} onClick={() => setEditFixed(true)}>{t("Change fixed costs")}</button>}
            </>
          )}
      </section>

      <section style={card}>
        <div style={{ ...row, justifyContent: "space-between" }}>
          <h3 style={{ ...h3, margin: 0 }}>{t("Canteen: money sent to the chef")}</h3>
          {weeks.length > 0 && <span style={small}>{monthLabel(month)}: {money(chefTotal)}</span>}
        </div>
        <p style={{ ...small, margin: "4px 0 6px" }}>{weeks.length
          ? t("The amount changes with the menu. Enter what was sent each week.")
          : t("Weekly tracking starts in January 2027.")}</p>
        {weeks.map((w) => {
          const done = chefRows.find((e) => e.week_of === w);
          const wl = new Date(w + "T12:00:00").toLocaleDateString(loc(), { weekday: "short", day: "numeric", month: "short" });
          return (
            <div key={w} style={{ ...line, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ flex: "1 1 120px" }}>{tx("Week of", "Semaine du")} {wl}</span>
              {done
                ? (
                  <span style={{ ...row, flex: "0 0 auto" }}>
                    <strong>{money(done.amount)}</strong>
                    <span style={small}>{accName[done.account_id]}</span>
                    {done.status === "pending" && <Pill tone="warn">{t("Waiting for Ms Myriam")}</Pill>}
                    <button style={ghostBtn} onClick={() => onEdit(done)}>{t("Edit")}</button>
                  </span>
                )
                : (
                  <span style={{ ...row, flex: "0 0 auto" }}>
                    <input aria-label={`Amount, week of ${wl}`} inputMode="numeric" placeholder={t("Amount (FCFA)")} style={{ ...input, width: 140, minHeight: 36 }}
                      value={chef[w]?.amount || ""} onChange={(ev) => setChef({ ...chef, [w]: { ...chef[w], amount: ev.target.value } })} />
                    <select aria-label={`Paid from, week of ${wl}`} style={{ ...input, width: 140, minHeight: 36 }} value={chef[w]?.account_id || defaultAcc}
                      onChange={(ev) => setChef({ ...chef, [w]: { ...chef[w], account_id: ev.target.value } })}>
                      {activeAccs.map((a) => <option key={a.id} value={a.id}>{t(a.name)}</option>)}
                    </select>
                    <button style={primaryBtn} disabled={busy === w} onClick={() => saveChef(w)}>{t("Save")}</button>
                  </span>
                )}
            </div>
          );
        })}
      </section>
    </>
  );
}

function FixedEditor({ fixed, categories, accounts, onDone }) {
  const [rows, setRows] = useState(fixed.map((r) => ({ ...r, amount: String(r.amount) })));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (i, k, v) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const add = () => setRows([...rows, { name: "", category_id: categories.find((c) => c.active)?.id || "", amount: "", account_id: null, active: true, sort: rows.length + 1 }]);
  async function save() {
    setError("");
    for (const r of rows) if (!r.name.trim() || !digitsOnly(r.amount)) return setError(t("Each fixed cost needs a name and an amount."));
    setSaving(true);
    for (const [i, r] of rows.entries()) {
      const body = { name: r.name.trim(), category_id: r.category_id, amount: digitsOnly(r.amount), account_id: r.account_id || null, active: r.active, sort: i + 1, updated_at: new Date().toISOString() };
      const res = r.id ? await supabase.from("finance_recurring").update(body).eq("id", r.id) : await supabase.from("finance_recurring").insert(body);
      if (res.error) { setSaving(false); return setError(res.error.message); }
    }
    setSaving(false);
    onDone();
  }
  return (
    <div style={{ marginTop: 8 }}>
      {rows.map((r, i) => (
        <div key={r.id || `new-${i}`} style={{ ...row, padding: "8px 0", borderBottom: `1px solid ${COLORS.line}` }}>
          <input aria-label={t("Name")} style={{ ...input, flex: "1 1 140px", minHeight: 36 }} value={r.name} onChange={(e) => set(i, "name", e.target.value)} placeholder={tx("e.g. Internet", "ex. Internet")} />
          <input aria-label={t("Amount (FCFA)")} inputMode="numeric" style={{ ...input, width: 120, minHeight: 36 }} value={r.amount} onChange={(e) => set(i, "amount", e.target.value)} placeholder={t("FCFA")} />
          <select aria-label={t("Category")} style={{ ...input, width: 170, minHeight: 36 }} value={r.category_id} onChange={(e) => set(i, "category_id", e.target.value)}>
            {categories.filter((c) => c.active || c.id === r.category_id).map((c) => <option key={c.id} value={c.id}>{t(c.name)}</option>)}
          </select>
          <select aria-label={t("Usually paid from")} style={{ ...input, width: 150, minHeight: 36 }} value={r.account_id || ""} onChange={(e) => set(i, "account_id", e.target.value || null)}>
            <option value="">{t("Paid from: choose each time")}</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{t(a.name)}</option>)}
          </select>
          <label style={{ ...row, fontSize: 13 }}><input type="checkbox" checked={r.active} onChange={(e) => set(i, "active", e.target.checked)} /> {t("In use")}</label>
        </div>
      ))}
      {error && <p style={{ ...small, color: COLORS.bad, marginTop: 8 }}>{error}</p>}
      <div style={{ ...row, marginTop: 10 }}>
        <button style={ghostBtn} onClick={add}>{t("Add a fixed cost")}</button>
        <button style={primaryBtn} disabled={saving} onClick={save}>{saving ? t("Saving…") : t("Save")}</button>
        <button style={ghostBtn} onClick={onDone}>{t("Cancel")}</button>
      </div>
    </div>
  );
}

function ExpenseRow({ e, cat, acc, approver, busy, onEdit, onDelete, onDecide, onAnswer }) {
  const [noteFor, setNoteFor] = useState(""); // "query" | "rejected" | "answer"
  const [note, setNote] = useState("");
  const st = STATUS[e.status] || STATUS.recorded;
  const canEdit = approver || !["approved", "rejected"].includes(e.status);
  const canDelete = approver || e.status !== "approved";
  const send = () => {
    if (!note.trim()) return alert(t("Write a short note first."));
    if (noteFor === "answer") onAnswer(note.trim()); else onDecide(noteFor, note.trim());
    setNoteFor(""); setNote("");
  };
  return (
    <div style={{ ...card, borderColor: e.status === "pending" ? COLORS.warn : COLORS.line }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0, flex: "1 1 260px" }}>
          <strong style={{ fontSize: 15, color: COLORS.ink }}>{e.description}</strong>
          <p style={{ ...small, marginTop: 3 }}>{[fmtDate(e.expense_date), cat, `${t("Paid from")} ${acc || "?"}`, e.supplier].filter(Boolean).join(" · ")}</p>
        </div>
        <div style={{ textAlign: "right" }}>
          <strong style={{ fontSize: 16, fontVariantNumeric: "tabular-nums" }}>{money(e.amount)}</strong>
          <div style={{ marginTop: 4, display: "flex", gap: 4, justifyContent: "flex-end", flexWrap: "wrap" }}>
            {TYPES[e.expense_type] && <Pill tone={TYPES[e.expense_type].tone}>{t(TYPES[e.expense_type].label)}</Pill>}
            <Pill tone={st.tone}>{t(st.label)}</Pill>
          </div>
        </div>
      </div>
      {e.decision_note && <p style={{ ...small, marginTop: 8, color: COLORS.text2 }}>{e.decision_note.startsWith("Answer:") ? `${tx("Mr Kouamé", "M. Kouamé")} · ${e.decision_note}` : `${tx("Ms Myriam", "Mme Myriam")} : ${e.decision_note}`}</p>}
      <div style={{ ...row, marginTop: 10 }}>
        {e.receipt_path
          ? <button style={ghostBtn} onClick={() => openFile(e.receipt_path)}><Paperclip size={14} /> {t("Receipt")}</button>
          : <Pill tone="warn">{t("Receipt missing")}</Pill>}
        {approver && e.status === "pending" && (
          <>
            <button style={primaryBtn} disabled={busy} onClick={() => onDecide("approved")}>{t("Approve")}</button>
            <button style={ghostBtn} disabled={busy} onClick={() => setNoteFor("query")}>{t("Ask a question")}</button>
            <button style={ghostBtn} disabled={busy} onClick={() => setNoteFor("rejected")}>{t("Don't approve")}</button>
          </>
        )}
        {!approver && e.status === "query" && <button style={primaryBtn} disabled={busy} onClick={() => setNoteFor("answer")}>{t("Answer")}</button>}
        {canEdit && <button style={ghostBtn} onClick={onEdit}>{t("Edit")}</button>}
        {canDelete && <button style={{ ...ghostBtn, color: COLORS.bad }} onClick={onDelete}>{t("Delete")}</button>}
      </div>
      {noteFor && (
        <div style={{ marginTop: 10 }}>
          <label style={label} htmlFor={`note-${e.id}`}>{noteFor === "answer" ? t("Your answer to Ms Myriam") : noteFor === "query" ? t("Your question for Mr Kouamé") : t("Why it is not approved")}</label>
          <textarea id={`note-${e.id}`} style={{ ...input, minHeight: 70 }} value={note} onChange={(ev) => setNote(ev.target.value)} maxLength={450} />
          <div style={{ ...row, marginTop: 8 }}>
            <button style={primaryBtn} onClick={send}>{t("Send")}</button>
            <button style={ghostBtn} onClick={() => { setNoteFor(""); setNote(""); }}>{t("Cancel")}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function ExpenseForm({ expense, accounts, categories, approver, limit, onDone }) {
  const activeCats = categories.filter((c) => c.active || c.id === expense?.category_id);
  const activeAccs = accounts.filter((a) => a.active || a.id === expense?.account_id);
  const [f, setF] = useState({
    expense_date: expense?.expense_date || todayStr(),
    description: expense?.description || "",
    category_id: expense?.category_id || activeCats[0]?.id || "",
    account_id: expense?.account_id || activeAccs[0]?.id || "",
    amount: expense?.amount ? String(expense.amount) : "",
    supplier: expense?.supplier || "",
    receipt_path: expense?.receipt_path || null,
    receipt_name: expense?.receipt_name || null,
    expense_type: expense?.expense_type || "variable"
  });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const set = (k) => (ev) => setF({ ...f, [k]: ev.target.value });
  const amount = digitsOnly(f.amount);
  const cat = categories.find((c) => c.id === f.category_id);

  async function pickFile(ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    setUploading(true); setError("");
    try {
      const meta = await uploadAttachment(file, `finance-receipts/${f.expense_date.slice(0, 7)}`);
      setF((x) => ({ ...x, receipt_path: meta.path, receipt_name: meta.name }));
    } catch (e) {
      setError(t("The receipt didn't upload. Check the connection and try again."));
    }
    setUploading(false);
  }

  async function save() {
    setError("");
    if (!f.description.trim()) return setError(t("Say what was bought or paid."));
    if (!amount) return setError(t("Enter the amount in FCFA."));
    if (!f.category_id || !f.account_id) return setError(t("Choose a category and where it was paid from."));
    setSaving(true);
    const body = { ...f, description: f.description.trim(), supplier: f.supplier.trim() || null, amount };
    const res = expense
      ? await supabase.from("finance_expenses").update(body).eq("id", expense.id)
      : await supabase.from("finance_expenses").insert(body);
    setSaving(false);
    if (res.error) return setError(res.error.message);
    onDone();
  }

  return (
    <section style={card}>
      <h3 style={h3}>{expense ? t("Edit expense") : t("Record an expense")}</h3>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0 16px" }}>
        <div><label style={label} htmlFor="fx-date">{t("Date paid")}</label><input id="fx-date" type="date" style={input} value={f.expense_date} onChange={set("expense_date")} /></div>
        <div><label style={label} htmlFor="fx-amount">{t("Amount (FCFA)")}</label><input id="fx-amount" inputMode="numeric" style={input} value={f.amount} onChange={set("amount")} placeholder="0" /></div>
        <div style={{ gridColumn: "1 / -1" }}><label style={label} htmlFor="fx-desc">{t("What was bought or paid")}</label><input id="fx-desc" style={input} value={f.description} onChange={set("description")} maxLength={300} placeholder="e.g. Diesel for the school bus" /></div>
        <div>
          <label style={label} htmlFor="fx-cat">{t("Category")}</label>
          <select id="fx-cat" style={input} value={f.category_id} onChange={set("category_id")}>
            {activeCats.map((c) => <option key={c.id} value={c.id}>{t(c.name)}</option>)}
          </select>
          {cat?.account_code && <p style={{ ...small, marginTop: 4 }}>Account {cat.account_code}</p>}
        </div>
        <div>
          <label style={label} htmlFor="fx-acc">{t("Paid from")}</label>
          <select id="fx-acc" style={input} value={f.account_id} onChange={set("account_id")}>
            {activeAccs.map((a) => <option key={a.id} value={a.id}>{t(a.name)}</option>)}
          </select>
        </div>
        <div style={{ gridColumn: "1 / -1" }}>
          <span style={label}>{tx("Type of expense", "Type de dépense")}</span>
          {f.expense_type === "fixed"
            ? <p style={small}><Pill tone="neutral">{t("Fixed")}</Pill> {t(TYPES.fixed.hint)}</p>
            : (
              <div style={row}>
                {["variable", "unplanned"].map((k) => (
                  <button key={k} type="button" style={f.expense_type === k ? chipOn : chip} onClick={() => setF({ ...f, expense_type: k })}>{t(TYPES[k].label)}</button>
                ))}
                <span style={small}>{t(TYPES[f.expense_type]?.hint || "")}</span>
              </div>
            )}
        </div>
        <div style={{ gridColumn: "1 / -1" }}><label style={label} htmlFor="fx-sup">{t("Supplier (optional)")}</label><input id="fx-sup" style={input} value={f.supplier} onChange={set("supplier")} maxLength={120} /></div>
      </div>
      <div style={{ ...row, marginTop: 14 }}>
        <label style={{ ...ghostBtn, display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Paperclip size={14} /> {uploading ? t("Uploading…") : f.receipt_path ? t("Change receipt") : t("Add receipt photo or PDF")}
          <input type="file" accept="image/*,application/pdf" onChange={pickFile} style={{ display: "none" }} />
        </label>
        {f.receipt_name && <span style={small}>{f.receipt_name}</span>}
      </div>
      {amount > limit && !approver && <p style={{ ...small, marginTop: 10, color: COLORS.warn }}>{tx(`Over ${money(limit)}: Ms Myriam will be asked to approve it.`, `Plus de ${money(limit)} : Mme Myriam devra l'approuver.`)}</p>}
      {error && <p style={{ ...small, marginTop: 10, color: COLORS.bad }}>{error}</p>}
      <div style={{ ...row, marginTop: 14 }}>
        <button style={primaryBtn} disabled={saving || uploading} onClick={save}>{saving ? t("Saving…") : t("Save expense")}</button>
        <button style={ghostBtn} onClick={onDone}>{t("Cancel")}</button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- Budget

const INCOME_SOURCES = ["Tuition", "Registration", "Canteen", "Transport", "Uniforms", "Other"];
export function schoolYearOf(d = new Date()) {
  const y = d.getFullYear();
  return d.getMonth() >= 8 ? `${y}-${y + 1}` : `${y - 1}-${y}`;
}
const yearBounds = (sy) => { const a = Number(sy.slice(0, 4)); return { from: `${a}-09-01`, to: `${a + 1}-08-31` }; };

function paceOf(sy) {
  const { from, to } = yearBounds(sy);
  const start = new Date(from + "T00:00:00"), end = new Date(to + "T23:59:59"), now = new Date();
  if (now <= start) return 0;
  if (now >= end) return 1;
  return (now - start) / (end - start);
}

function Bar({ pct, pace, tone }) {
  const color = { ok: COLORS.info, warn: "#C99A2E", bad: COLORS.bad, neutral: COLORS.muted }[tone] || COLORS.info;
  return (
    <div style={{ position: "relative", height: 10, background: COLORS.neutralBg, borderRadius: 99, minWidth: 120 }} aria-hidden="true">
      <div style={{ width: `${Math.min(100, pct * 100)}%`, height: 10, borderRadius: 99, background: color }} />
      <div style={{ position: "absolute", left: `${Math.min(100, pace * 100)}%`, top: -4, width: 2, height: 18, background: COLORS.ink }} />
    </div>
  );
}

function Budget({ approver, categories }) {
  const [year, setYear] = useState(schoolYearOf());
  const [lines, setLines] = useState([]);
  const [spent, setSpent] = useState({});
  const [received, setReceived] = useState({});
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    setError("");
    const { from, to } = yearBounds(year);
    const [b, s, m] = await Promise.all([
      supabase.from("finance_budget_lines").select("*").eq("school_year", year),
      supabase.rpc("finance_spent_by_category", { p_from: from, p_to: to }),
      supabase.rpc("finance_money_in", { p_from: from, p_to: to })
    ]);
    const err = b.error || s.error || m.error;
    if (err) setError(err.message);
    setLines(b.data || []);
    setSpent(Object.fromEntries((s.data || []).map((r) => [r.category_id, Number(r.amount)])));
    const rec = {};
    (m.data || []).filter((r) => r.month !== "undated").forEach((r) => { rec[r.source] = (rec[r.source] || 0) + Number(r.amount); });
    setReceived(rec);
  }
  useEffect(() => { load(); setEditing(false); }, [year]);

  const pace = paceOf(year);
  const expLine = (catId) => lines.find((l) => l.kind === "expense" && l.category_id === catId);
  const incLine = (src) => lines.find((l) => l.kind === "income" && l.income_source === src);
  const cats = categories.filter((c) => c.active || expLine(c.id) || spent[c.id]);

  const status = (budget, used) => {
    if (!budget) return used > 0 ? { label: "No budget", tone: "neutral" } : null;
    const pct = used / budget;
    if (pct > 1) return { label: "Over budget", tone: "bad" };
    if (pct > pace + 0.15) return { label: "Over pace", tone: "bad" };
    if (pct > pace + 0.05) return { label: "Slightly ahead", tone: "warn" };
    return { label: "On pace", tone: "ok" };
  };

  function startEdit() {
    const d = {};
    cats.forEach((c) => { d["e:" + c.id] = String(expLine(c.id)?.amount || ""); });
    INCOME_SOURCES.forEach((src) => { d["i:" + src] = String(incLine(src)?.amount || ""); });
    setDraft(d); setEditing(true);
  }
  async function saveAll() {
    setSaving(true); setError("");
    const jobs = [];
    for (const [key, val] of Object.entries(draft)) {
      const amount = digitsOnly(val);
      const [k, id] = [key.slice(0, 1), key.slice(2)];
      const existing = k === "e" ? expLine(id) : incLine(id);
      if (existing) {
        if (existing.amount !== amount) jobs.push(supabase.from("finance_budget_lines").update({ amount, updated_at: new Date().toISOString() }).eq("id", existing.id));
      } else if (amount > 0) {
        jobs.push(supabase.from("finance_budget_lines").insert(k === "e"
          ? { school_year: year, kind: "expense", category_id: id, amount }
          : { school_year: year, kind: "income", income_source: id, amount }));
      }
    }
    const results = await Promise.all(jobs);
    setSaving(false);
    const bad = results.find((r) => r.error);
    if (bad) return setError(bad.error.message);
    setEditing(false); load();
  }

  const totalExpBudget = cats.reduce((s, c) => s + (expLine(c.id)?.amount || 0), 0);
  const totalSpent = cats.reduce((s, c) => s + (spent[c.id] || 0), 0);
  const totalIncBudget = INCOME_SOURCES.reduce((s, x) => s + (incLine(x)?.amount || 0), 0);
  const totalReceived = INCOME_SOURCES.reduce((s, x) => s + (received[x] || 0), 0);
  const pctText = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : "—");
  const th = { textAlign: "left", padding: "8px 10px", fontSize: 12, color: COLORS.muted, fontWeight: 600, whiteSpace: "nowrap" };
  const td = { padding: "9px 10px", borderTop: `1px solid ${COLORS.line}`, fontSize: 14, whiteSpace: "nowrap" };
  const num = { ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" };
  const [y0] = year.split("-").map(Number);

  return (
    <>
      <div style={{ ...row, justifyContent: "space-between", marginBottom: 12 }}>
        <div style={row}>
          <button style={ghostBtn} aria-label={t("Previous school year")} onClick={() => setYear(`${y0 - 1}-${y0}`)}><ChevronLeft size={16} /></button>
          <strong style={{ fontSize: 16, minWidth: 110, textAlign: "center" }}>{year}</strong>
          <button style={ghostBtn} aria-label={t("Next school year")} onClick={() => setYear(`${y0 + 1}-${y0 + 2}`)}><ChevronRight size={16} /></button>
        </div>
        {approver && !editing && <button style={primaryBtn} onClick={startEdit}>{t("Edit budget")}</button>}
        {editing && <div style={row}><button style={primaryBtn} disabled={saving} onClick={saveAll}>{saving ? t("Saving…") : t("Save budget")}</button><button style={ghostBtn} onClick={() => setEditing(false)}>{t("Cancel")}</button></div>}
      </div>
      <p style={{ ...small, marginBottom: 12 }}>{tx("School year 1 September to 31 August. ", "Année scolaire du 1er septembre au 31 août. ")}{pace > 0 && pace < 1 ? tx(`${Math.round(pace * 100)}% of the year has passed: the black line shows where spending should be by now.`, `${Math.round(pace * 100)} % de l'année est passé : le trait noir montre où les dépenses devraient en être.`) : ""}{!approver ? tx(" Only Ms Myriam changes the budget.", " Seule Mme Myriam modifie le budget.") : ""}</p>
      {error && <p style={{ ...card, color: COLORS.bad }}>{error}</p>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginBottom: 12 }}>
        <div style={cardToken}><p style={small}>{t("Income budgeted · received")}</p><p style={{ margin: "6px 0 0", fontSize: 18, fontWeight: 700 }}>{money(totalIncBudget)}</p><p style={{ ...small, marginTop: 2 }}>{money(totalReceived)} {tx("received", "reçu")} ({pctText(totalReceived, totalIncBudget)})</p></div>
        <div style={cardToken}><p style={small}>{t("Spending budgeted · spent")}</p><p style={{ margin: "6px 0 0", fontSize: 18, fontWeight: 700 }}>{money(totalExpBudget)}</p><p style={{ ...small, marginTop: 2 }}>{money(totalSpent)} {tx("spent", "dépensé")} ({pctText(totalSpent, totalExpBudget)})</p></div>
        <div style={cardToken}><p style={small}>{t("Planned result for the year")}</p><p style={{ margin: "6px 0 0", fontSize: 18, fontWeight: 700, color: totalIncBudget - totalExpBudget >= 0 ? COLORS.ok : COLORS.bad }}>{money(totalIncBudget - totalExpBudget)}</p><p style={{ ...small, marginTop: 2 }}>{t("Income budget minus spending budget")}</p></div>
      </div>

      <section style={{ ...card, padding: 0, overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>{t("Spending line")}</th><th style={{ ...th, textAlign: "right" }}>{t("Budget for the year")}</th><th style={{ ...th, textAlign: "right" }}>{t("Spent so far")}</th><th style={th}>{t("Used")}</th><th style={{ ...th, textAlign: "right" }}>%</th><th style={th}>{t("Status")}</th></tr></thead>
          <tbody>
            {cats.map((c) => {
              const b = expLine(c.id)?.amount || 0, u = spent[c.id] || 0, st = status(b, u);
              return (
                <tr key={c.id}>
                  <td style={{ ...td, fontWeight: 600 }}>{t(c.name)}</td>
                  <td style={num}>{editing
                    ? <input aria-label={`Budget for ${c.name}`} inputMode="numeric" style={{ ...input, maxWidth: 150, textAlign: "right" }} value={draft["e:" + c.id] || ""} onChange={(ev) => setDraft({ ...draft, ["e:" + c.id]: ev.target.value })} />
                    : (b ? money(b) : "—")}</td>
                  <td style={num}>{money(u)}</td>
                  <td style={td}>{b ? <Bar pct={u / b} pace={pace} tone={st?.tone} /> : null}</td>
                  <td style={num}>{pctText(u, b)}</td>
                  <td style={td}>{st && <Pill tone={st.tone}>{t(st.label)}</Pill>}</td>
                </tr>
              );
            })}
            <tr><td style={{ ...td, fontWeight: 700 }}>{t("Total spending")}</td><td style={{ ...num, fontWeight: 700 }}>{money(totalExpBudget)}</td><td style={{ ...num, fontWeight: 700 }}>{money(totalSpent)}</td><td style={td}></td><td style={{ ...num, fontWeight: 700 }}>{pctText(totalSpent, totalExpBudget)}</td><td style={td}></td></tr>
          </tbody>
        </table>
      </section>

      <section style={{ ...card, padding: 0, overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr><th style={th}>{t("Income line")}</th><th style={{ ...th, textAlign: "right" }}>{t("Budget for the year")}</th><th style={{ ...th, textAlign: "right" }}>{t("Received so far")}</th><th style={th}>{t("Received")}</th><th style={{ ...th, textAlign: "right" }}>%</th></tr></thead>
          <tbody>
            {INCOME_SOURCES.map((src) => {
              const b = incLine(src)?.amount || 0, r = received[src] || 0;
              return (
                <tr key={src}>
                  <td style={{ ...td, fontWeight: 600 }}>{t(src)}</td>
                  <td style={num}>{editing
                    ? <input aria-label={`Budget for ${src}`} inputMode="numeric" style={{ ...input, maxWidth: 150, textAlign: "right" }} value={draft["i:" + src] || ""} onChange={(ev) => setDraft({ ...draft, ["i:" + src]: ev.target.value })} />
                    : (b ? money(b) : "—")}</td>
                  <td style={num}>{money(r)}</td>
                  <td style={td}>{b ? <Bar pct={r / b} pace={pace} tone="ok" /> : null}</td>
                  <td style={num}>{pctText(r, b)}</td>
                </tr>
              );
            })}
            <tr><td style={{ ...td, fontWeight: 700 }}>{t("Total income")}</td><td style={{ ...num, fontWeight: 700 }}>{money(totalIncBudget)}</td><td style={{ ...num, fontWeight: 700 }}>{money(totalReceived)}</td><td style={td}></td><td style={{ ...num, fontWeight: 700 }}>{pctText(totalReceived, totalIncBudget)}</td></tr>
          </tbody>
        </table>
      </section>
      <p style={small}>{tx("Spent so far counts expenses recorded or approved and, once payroll runs are paid, salaries with the school's charges. Received comes from School fees receipts, Canteen and School bus payments.", "Dépensé à ce jour compte les dépenses enregistrées ou approuvées et, une fois la paie versée, les salaires avec les charges de l'école. Reçu vient des reçus de scolarité, des paiements de cantine et de car scolaire.")}</p>
    </>
  );
}

// ---------------------------------------------------------------- Money accounts

function Accounts({ accounts, onChanged }) {
  const [checks, setChecks] = useState([]);
  const [form, setForm] = useState({ account_id: accounts.find((a) => a.active)?.id || "", checked_on: todayStr(), balance: "", note: "" });
  const [newAcc, setNewAcc] = useState({ name: "", kind: "mobile_money", account_code: "" });
  const [error, setError] = useState("");

  async function load() {
    const { data, error } = await supabase.from("finance_balance_checks").select("*").order("checked_on", { ascending: false }).order("created_at", { ascending: false }).limit(60);
    if (error) setError(error.message);
    setChecks(data || []);
  }
  useEffect(() => { load(); }, []);
  const accName = Object.fromEntries(accounts.map((a) => [a.id, t(a.name)]));

  async function addCheck() {
    setError("");
    if (!form.account_id || String(form.balance).trim() === "") return setError(t("Choose the account and enter the balance."));
    const { error } = await supabase.from("finance_balance_checks").insert({ ...form, balance: digitsOnly(form.balance), note: form.note.trim() || null });
    if (error) return setError(error.message);
    setForm({ ...form, balance: "", note: "" });
    load();
  }
  async function removeCheck(c) {
    if (!window.confirm(t("Delete this balance check?"))) return;
    const { error } = await supabase.from("finance_balance_checks").delete().eq("id", c.id);
    if (error) return alert(error.message);
    load();
  }
  async function addAccount() {
    if (!newAcc.name.trim()) return;
    const { error } = await supabase.from("finance_accounts").insert({ name: newAcc.name.trim(), kind: newAcc.kind, account_code: newAcc.account_code.trim() || null, sort: accounts.length + 1 });
    if (error) return alert(error.message);
    setNewAcc({ name: "", kind: "mobile_money", account_code: "" });
    onChanged();
  }
  async function updateAccount(a, patch) {
    const { error } = await supabase.from("finance_accounts").update(patch).eq("id", a.id);
    if (error) return alert(error.message);
    onChanged();
  }

  return (
    <>
      <section style={card}>
        <h3 style={h3}>{t("Record a balance check")}</h3>
        <p style={small}>{t("The balance on the bank statement, the mobile money app, or counted in the cash box.")}</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0 16px" }}>
          <div><label style={label} htmlFor="bc-acc">{t("Account")}</label>
            <select id="bc-acc" style={input} value={form.account_id} onChange={(e) => setForm({ ...form, account_id: e.target.value })}>
              {accounts.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{t(a.name)}</option>)}
            </select></div>
          <div><label style={label} htmlFor="bc-date">{t("Date")}</label><input id="bc-date" type="date" style={input} value={form.checked_on} onChange={(e) => setForm({ ...form, checked_on: e.target.value })} /></div>
          <div><label style={label} htmlFor="bc-bal">{t("Balance (FCFA)")}</label><input id="bc-bal" inputMode="numeric" style={input} value={form.balance} onChange={(e) => setForm({ ...form, balance: e.target.value })} /></div>
          <div><label style={label} htmlFor="bc-note">{t("Note (optional)")}</label><input id="bc-note" style={input} value={form.note} maxLength={500} onChange={(e) => setForm({ ...form, note: e.target.value })} /></div>
        </div>
        {error && <p style={{ ...small, marginTop: 8, color: COLORS.bad }}>{error}</p>}
        <button style={{ ...primaryBtn, marginTop: 12 }} onClick={addCheck}>{t("Save balance")}</button>
      </section>

      <section style={card}>
        <h3 style={h3}>{t("Balance checks")}</h3>
        {checks.length === 0 && <p style={small}>{t("None yet.")}</p>}
        {checks.map((c) => (
          <div key={c.id} style={line}>
            <span>{fmtDate(c.checked_on)} · {accName[c.account_id]}{c.note ? <span style={{ ...small, display: "block" }}>{c.note}</span> : null}</span>
            <span style={row}><strong>{money(c.balance)}</strong><button style={{ ...ghostBtn, minHeight: 32, padding: "4px 10px" }} onClick={() => removeCheck(c)}>{t("Delete")}</button></span>
          </div>
        ))}
      </section>

      <section style={card}>
        <h3 style={h3}>{t("Accounts")}</h3>
        {accounts.map((a) => (
          <div key={a.id} style={line}>
            <span><strong>{t(a.name)}</strong> <span style={small}>{t(KIND_LABEL[a.kind])}{a.account_code ? ` · ${tx("account", "compte")} ${a.account_code}` : ""}</span>{!a.active && <> <Pill tone="neutral">{t("Switched off")}</Pill></>}</span>
            <span style={row}>
              <button style={{ ...ghostBtn, minHeight: 32, padding: "4px 10px" }} onClick={() => { const code = window.prompt(t("SYSCOHADA account number"), a.account_code || ""); if (code !== null) updateAccount(a, { account_code: code.trim() || null }); }}>{t("Account no.")}</button>
              <button style={{ ...ghostBtn, minHeight: 32, padding: "4px 10px" }} onClick={() => updateAccount(a, { active: !a.active })}>{a.active ? t("Switch off") : t("Switch on")}</button>
            </span>
          </div>
        ))}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0 12px", marginTop: 8 }}>
          <div><label style={label} htmlFor="na-name">{t("New account")}</label><input id="na-name" style={input} value={newAcc.name} placeholder={tx("e.g. MTN MoMo", "ex. MTN MoMo")} onChange={(e) => setNewAcc({ ...newAcc, name: e.target.value })} /></div>
          <div><label style={label} htmlFor="na-kind">{t("Type")}</label>
            <select id="na-kind" style={input} value={newAcc.kind} onChange={(e) => setNewAcc({ ...newAcc, kind: e.target.value })}>
              <option value="bank">{t("Bank")}</option><option value="cash">{t("Cash")}</option><option value="mobile_money">{t("Mobile money")}</option>
            </select></div>
          <div><label style={label} htmlFor="na-code">{t("Account no. (optional)")}</label><input id="na-code" style={input} value={newAcc.account_code} onChange={(e) => setNewAcc({ ...newAcc, account_code: e.target.value })} /></div>
        </div>
        <button style={{ ...ghostBtn, marginTop: 12 }} onClick={addAccount}>{t("Add account")}</button>
      </section>
    </>
  );
}

// ---------------------------------------------------------------- Settings

function Settings({ approver, settings, categories, onChanged }) {
  const [limit, setLimit] = useState(String(settings.approval_limit));
  const [newCat, setNewCat] = useState({ name: "", account_code: "" });
  const [history, setHistory] = useState([]);

  useEffect(() => {
    supabase.from("finance_history").select("id, table_name, action, changed_at, changed_by, new_row, old_row").order("id", { ascending: false }).limit(40)
      .then(({ data }) => setHistory(data || []));
  }, []);

  async function saveLimit() {
    const { error } = await supabase.from("finance_settings").update({ approval_limit: digitsOnly(limit), updated_at: new Date().toISOString() }).eq("id", 1);
    if (error) return alert(error.message);
    onChanged();
  }
  async function addCat() {
    if (!newCat.name.trim()) return;
    const { error } = await supabase.from("finance_categories").insert({ name: newCat.name.trim(), account_code: newCat.account_code.trim() || null, sort: categories.length + 1 });
    if (error) return alert(error.message);
    setNewCat({ name: "", account_code: "" });
    onChanged();
  }
  async function updateCat(c, patch) {
    const { error } = await supabase.from("finance_categories").update(patch).eq("id", c.id);
    if (error) return alert(error.message);
    onChanged();
  }
  const describe = (h) => {
    const r = h.new_row || h.old_row || {};
    const what = { finance_expenses: "Expense", finance_accounts: "Account", finance_categories: "Category", finance_balance_checks: "Balance check" }[h.table_name] || h.table_name;
    const label = r.description || r.name || (r.balance != null ? money(r.balance) : "");
    return `${t(what)} ${h.action === "insert" ? tx("added", "ajouté(e)") : h.action === "delete" ? tx("deleted", "supprimé(e)") : tx("changed", "modifié(e)")}${label ? ` : ${t(label)}` : ""}${r.amount ? ` (${money(r.amount)})` : ""}`;
  };

  return (
    <>
      <section style={card}>
        <h3 style={h3}>{t("Approval limit")}</h3>
        <p style={small}>{t("Expenses over this amount wait for Ms Myriam's approval.")}</p>
        <div style={{ ...row, marginTop: 10 }}>
          <input aria-label={t("Approval limit in FCFA")} inputMode="numeric" style={{ ...input, maxWidth: 200 }} value={limit} onChange={(e) => setLimit(e.target.value)} disabled={!approver} />
          <span style={small}>{t("FCFA")}</span>
          {approver && <button style={primaryBtn} onClick={saveLimit}>{t("Save")}</button>}
        </div>
      </section>

      <section style={card}>
        <h3 style={h3}>{t("Expense categories")}</h3>
        <p style={small}>{t("Each category is linked to a SYSCOHADA account number for the books. Mr Kouamé confirms the numbers.")}</p>
        {categories.map((c) => (
          <div key={c.id} style={line}>
            <span>{t(c.name)} <span style={small}>{c.account_code ? `· ${c.account_code}` : tx("· no account no. yet", "· pas encore de n° de compte")}</span>{!c.active && <> <Pill tone="neutral">{t("Switched off")}</Pill></>}</span>
            <span style={row}>
              <button style={{ ...ghostBtn, minHeight: 32, padding: "4px 10px" }} onClick={() => { const code = window.prompt(tx(`Account number for ${c.name}`, `Numéro de compte pour ${t(c.name)}`), c.account_code || ""); if (code !== null) updateCat(c, { account_code: code.trim() || null }); }}>{t("Account no.")}</button>
              <button style={{ ...ghostBtn, minHeight: 32, padding: "4px 10px" }} onClick={() => updateCat(c, { active: !c.active })}>{c.active ? t("Switch off") : t("Switch on")}</button>
            </span>
          </div>
        ))}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0 12px", marginTop: 8 }}>
          <div><label style={label} htmlFor="nc-name">{t("New category")}</label><input id="nc-name" style={input} value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} /></div>
          <div><label style={label} htmlFor="nc-code">{t("Account no. (optional)")}</label><input id="nc-code" style={input} value={newCat.account_code} onChange={(e) => setNewCat({ ...newCat, account_code: e.target.value })} /></div>
        </div>
        <button style={{ ...ghostBtn, marginTop: 12 }} onClick={addCat}>{t("Add category")}</button>
      </section>

      <section style={card}>
        <h3 style={h3}>{t("History")}</h3>
        <p style={small}>{t("Every change in Finance is kept. Latest 40.")}</p>
        {history.map((h) => (
          <div key={h.id} style={line}><span>{describe(h)}</span><span style={small}>{new Date(h.changed_at).toLocaleString(loc(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span></div>
        ))}
      </section>
    </>
  );
}

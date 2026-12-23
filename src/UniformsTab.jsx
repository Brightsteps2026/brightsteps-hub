import { useEffect, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import { useLanguage } from "./lib/i18n";
import { COLORS, card as cardToken, chip, primaryBtn, ghostBtn, input, label, pill } from "./ui/tokens";
import { ITEMS, POLO_COLORS, SIZES, METHODS, uniformReceiptNo, uniformReceipt, lineReady, lineTotal, saleTotal } from "./lib/uniforms";
import ReceiptWindow from "./ReceiptWindow";

// Uniforms (Myri, 23 Dec 2026). The admin records a paid sale: the receipt is numbered by the
// database, emailed to the parents and counted in Finance. Parents see and print their own receipts.
// Table: uniform_sales (supabase/uniform-sales.sql).

const card = { ...cardToken, marginBottom: 12 };
const money = (n) => Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const today = () => new Date().toISOString().slice(0, 10);
const NEW_LINE = { item: "polo", color: "", size: "", qty: 1 };
const dayOf = (iso, locale) => new Date(`${iso}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" });
const summary = (items) => (items || []).map((i) => `${i.qty} × ${ITEMS[i.item]?.en || i.item}${i.color ? ` (${POLO_COLORS[i.color]?.en})` : ""}, ${SIZES.find(([v]) => v === i.size)?.[1] || i.size}`).join(" · ");

export default function UniformsTab({ office }) {
  return <div style={{ padding: "16px 16px 90px", maxWidth: 760, margin: "0 auto" }}>{office ? <Office /> : <Family />}</div>;
}

function Office() {
  const [students, setStudents] = useState([]);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState(null);
  const [last, setLast] = useState(null); // the sale just recorded, to print it straight away
  const [search, setSearch] = useState("");

  async function load() {
    const [s, u] = await Promise.all([
      supabase.from("students").select("id, full_name, grade, withdrawn_on").order("full_name"),
      supabase.from("uniform_sales").select("*").order("receipt_no", { ascending: false })
    ]);
    const err = s.error || u.error;
    setError(err ? err.message : "");
    setStudents(s.data || []);
    setSales(u.data || []);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);
  const studentOf = (id) => students.find((s) => s.id === id) || { full_name: "?", grade: "" };

  async function sendReceipt(sale, prefix, resend = false) {
    if (resend) setLast(null);
    setStatus(`${prefix} Sending the receipt…`);
    const { data, error: err } = await supabase.functions.invoke("notify-uniform-receipt", { body: { id: sale.id, resend } });
    if (err || data?.error) setStatus(`${prefix} The receipt email could not be sent: ${data?.error || err.message}`);
    else if (!data?.sent) setStatus(`${prefix} No parent email on file, so no receipt was sent.`);
    else setStatus(`${prefix} Receipt emailed to ${data.sent} parent${data.sent === 1 ? "" : "s"}.`);
    load();
  }

  async function cancel(sale) {
    const who = studentOf(sale.student_id).full_name;
    setLast(null);
    if (!window.confirm(`Cancel receipt ${uniformReceiptNo(sale.receipt_no)} for ${who}? It will no longer count in Finance.${sale.receipt_emailed_at ? " The receipt was already emailed to the parents." : ""}`)) return;
    const { error: err } = await supabase.from("uniform_sales").update({ cancelled_at: new Date().toISOString() }).eq("id", sale.id);
    setStatus(err ? err.message : `Receipt ${uniformReceiptNo(sale.receipt_no)} cancelled.`);
    load();
  }

  if (loading) return <div style={card}>Loading…</div>;
  if (error) return <div style={card}>Could not load: {error}</div>;
  const term = search.trim().toLowerCase();
  const shown = term ? sales.filter((x) => studentOf(x.student_id).full_name.toLowerCase().includes(term) || uniformReceiptNo(x.receipt_no).toLowerCase().includes(term)) : sales;
  const valid = sales.filter((x) => !x.cancelled_at);

  return (
    <>
      <SaleForm students={students.filter((s) => !s.withdrawn_on)} onSaved={(sale) => { setLast(sale); load(); sendReceipt(sale, `Saved for ${studentOf(sale.student_id).full_name}: ${money(sale.total)} FCFA.`); }} />
      {status && <div role="status" style={{ ...card, background: COLORS.infoBg, borderColor: COLORS.infoBg, fontSize: 14 }}>{status}{last && <div><button style={{ ...primaryBtn, marginTop: 10 }} onClick={() => setOpen(last)}>Print the receipt</button></div>}</div>}
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
          <p style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>Receipts</p>
          <p style={{ margin: 0, fontSize: 13, color: COLORS.muted }}>{valid.length} sale{valid.length === 1 ? "" : "s"} · {money(valid.reduce((n, x) => n + x.total, 0))} FCFA</p>
        </div>
        {sales.length > 5 && <input style={{ ...input, marginTop: 10 }} placeholder="Find a student or receipt number" aria-label="Find a receipt" value={search} onChange={(e) => setSearch(e.target.value)} />}
        {shown.length === 0 && <p style={{ margin: "10px 0 0", fontSize: 14, color: COLORS.muted }}>{sales.length ? "No receipt found." : "No uniform sale recorded yet."}</p>}
        {shown.map((x) => {
          const s = studentOf(x.student_id);
          return (
            <div key={x.id} style={{ borderTop: `1px solid ${COLORS.line}`, marginTop: 12, paddingTop: 12, opacity: x.cancelled_at ? 0.65 : 1 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                <p style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{s.full_name} <span style={{ fontWeight: 400, color: COLORS.muted, fontSize: 13 }}>{s.grade}</span></p>
                <p style={{ margin: 0, fontWeight: 600, whiteSpace: "nowrap" }}>{money(x.total)} FCFA</p>
              </div>
              <p style={{ margin: "3px 0", fontSize: 13 }}>{summary(x.items)}</p>
              <p style={{ margin: "0 0 8px", fontSize: 12, color: COLORS.muted }}>{uniformReceiptNo(x.receipt_no)} · {dayOf(x.paid_on, "en-US")} · {x.method}{x.receipt_emailed_at ? " · emailed" : ""}</p>
              <div style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center" }}>
                <button style={chip} onClick={() => setOpen(x)}>Print receipt</button>
                {x.cancelled_at ? <span style={pill("bad")}>Cancelled</span> : <>
                  <button style={chip} onClick={() => sendReceipt(x, `${s.full_name}:`, true)}>{x.receipt_emailed_at ? "Email again" : "Email to parents"}</button>
                  <button style={chip} onClick={() => cancel(x)}>Cancel receipt</button>
                </>}
              </div>
            </div>
          );
        })}
      </div>
      {open && <ReceiptWindow receipt={uniformReceipt(open, studentOf(open.student_id))} onClose={() => setOpen(null)} />}
    </>
  );
}

function SaleForm({ students, onSaved }) {
  const empty = { student: "", items: [{ ...NEW_LINE }], method: "", payer: "", date: today() };
  const [f, setF] = useState(empty);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const setLine = (n, patch) => setF({ ...f, items: f.items.map((i, k) => (k === n ? { ...i, ...patch } : i)) });
  const total = saleTotal(f.items);

  async function save() {
    if (!f.student) return setMsg("Choose the student.");
    if (!f.items.every(lineReady)) return setMsg("Choose the color, size and quantity for every item.");
    if (!f.method) return setMsg("Choose how the parent paid.");
    if (!f.date || f.date > today()) return setMsg("Check the payment date.");
    setBusy(true); setMsg("");
    const { data, error } = await supabase.from("uniform_sales").insert({
      student_id: f.student, method: f.method, payer_name: f.payer.trim() || null, paid_on: f.date,
      items: f.items.map((i) => ({ item: i.item, ...(i.item === "polo" ? { color: i.color } : {}), size: i.size, qty: Number(i.qty) }))
    }).select("*").single();
    setBusy(false);
    if (error) return setMsg(error.message);
    setF({ ...empty, items: [{ ...NEW_LINE }] });
    onSaved(data);
  }

  return (
    <div style={card}>
      <p style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>New uniform sale</p>
      <label style={label} htmlFor="uni-student">Student</label>
      <select id="uni-student" style={input} value={f.student} onChange={(e) => setF({ ...f, student: e.target.value })}>
        <option value="">Choose…</option>
        {students.map((s) => <option key={s.id} value={s.id}>{s.full_name} · {s.grade}</option>)}
      </select>
      {f.items.map((i, n) => (
        <div key={n} style={{ border: `1px solid ${COLORS.line}`, borderRadius: 12, padding: 12, marginTop: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8 }}>
            <select aria-label="Item" style={input} value={i.item} onChange={(e) => setLine(n, { item: e.target.value, color: "" })}>
              {Object.entries(ITEMS).map(([k, v]) => <option key={k} value={k}>{v.en}</option>)}
            </select>
            {i.item === "polo" && (
              <select aria-label="Color" style={input} value={i.color} onChange={(e) => setLine(n, { color: e.target.value })}>
                <option value="">Color…</option>
                {Object.entries(POLO_COLORS).map(([k, v]) => <option key={k} value={k}>{v.en}</option>)}
              </select>
            )}
            <select aria-label="Size" style={input} value={i.size} onChange={(e) => setLine(n, { size: e.target.value })}>
              <option value="">Size…</option>
              {SIZES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <input aria-label="Quantity" type="number" min="1" max="99" style={input} value={i.qty} onChange={(e) => setLine(n, { qty: e.target.value })} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, fontSize: 13 }}>
            <span style={{ color: COLORS.muted }}>{money(ITEMS[i.item].price)} FCFA each</span>
            <span><strong>{money(lineTotal(i))} FCFA</strong>{f.items.length > 1 && <button style={{ ...chip, marginLeft: 10 }} onClick={() => setF({ ...f, items: f.items.filter((_, k) => k !== n) })}>Remove</button>}</span>
          </div>
        </div>
      ))}
      <button style={{ ...ghostBtn, marginTop: 10 }} onClick={() => setF({ ...f, items: [...f.items, { ...NEW_LINE }] })}>+ Add another item</button>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0 12px" }}>
        <div><label style={label} htmlFor="uni-method">Paid by</label>
          <select id="uni-method" style={input} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>
            <option value="">Choose…</option>{METHODS.map((m) => <option key={m}>{m}</option>)}
          </select></div>
        <div><label style={label} htmlFor="uni-date">Date paid</label><input id="uni-date" type="date" max={today()} style={input} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        <div><label style={label} htmlFor="uni-payer">Received from (optional)</label><input id="uni-payer" maxLength={120} style={input} value={f.payer} onChange={(e) => setF({ ...f, payer: e.target.value })} placeholder="Parent's name" /></div>
      </div>
      <p style={{ margin: "14px 0 10px", fontSize: 18 }}>Total: <strong>{money(total)} FCFA</strong></p>
      {msg && <p role="alert" style={{ color: COLORS.bad, fontSize: 14, margin: "0 0 10px" }}>{msg}</p>}
      <button style={{ ...primaryBtn, width: "100%" }} disabled={busy} onClick={save}>{busy ? "Saving…" : "Save and email the receipt"}</button>
    </div>
  );
}

function Family() {
  const { language } = useLanguage();
  const fr = language === "fr";
  const [rows, setRows] = useState(null);
  const [kids, setKids] = useState([]);
  const [open, setOpen] = useState(null);
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("uniform_sales").select("*").order("paid_on", { ascending: false });
      const ids = [...new Set((data || []).map((x) => x.student_id))];
      const { data: s } = ids.length ? await supabase.from("students").select("id, full_name, grade").in("id", ids) : { data: [] };
      setKids(s || []);
      setRows(data || []);
    })();
  }, []);
  const kid = (id) => kids.find((k) => k.id === id);
  if (!rows) return <div style={card}>{fr ? "Chargement…" : "Loading…"}</div>;
  return (
    <div style={card}>
      <p style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{fr ? "Vos reçus d'uniforme" : "Your uniform receipts"}</p>
      {rows.length === 0 && <p style={{ fontSize: 14, color: COLORS.muted }}>{fr ? "Aucun reçu pour le moment." : "No receipt yet."}</p>}
      {rows.map((x) => (
        <div key={x.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, borderTop: `1px solid ${COLORS.line}`, marginTop: 12, paddingTop: 12 }}>
          <span style={{ fontSize: 14 }}><strong>{kid(x.student_id)?.full_name}</strong><br />{dayOf(x.paid_on, fr ? "fr-FR" : "en-US")} · {money(x.total)} FCFA</span>
          <button style={chip} onClick={() => setOpen(x)}>{fr ? "Voir / imprimer" : "View / print"}</button>
        </div>
      ))}
      {open && <ReceiptWindow receipt={uniformReceipt(open, kid(open.student_id))} onClose={() => setOpen(null)} />}
    </div>
  );
}

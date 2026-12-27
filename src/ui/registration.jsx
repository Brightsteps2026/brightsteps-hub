// Shared look for the 2027-2028 canteen and school bus registrations (design approved by Myri, 26-27 Dec 2026).
// The yearly fee is paid in 4 payments, on dates that are never tuition dates. Never sold or described by the month.
import { COLORS, card as cardToken, chip, chipOn, primaryBtn, ghostBtn, input, pill } from "./tokens";

export const PAY_TO = "07 10 11 01 33".replace(/ /g, "\u00a0");
export const REG_DUE = ["2027-06-30", "2027-10-15", "2027-12-10", "2028-03-15"];

export const yearLabel = (y) => String(y || "2027-2028").replace("-", "–");
export const money = (n, lang = "en") => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === "fr" ? "\u00a0" : ",");
export const fmtDate = (iso, lang) => new Date(iso + "T12:00:00").toLocaleDateString(lang === "fr" ? "fr-FR" : "en-US", { day: "numeric", month: "long", year: "numeric" });
const shortMonth = (iso, lang) => new Date(iso + "T12:00:00").toLocaleDateString(lang === "fr" ? "fr-FR" : "en-US", { month: "short" });
const dayOf = (iso) => Number(iso.slice(8, 10));

export const card = { ...cardToken, marginBottom: 12 };
export const bigBtn = { ...primaryBtn, width: "100%", minHeight: 48, fontSize: 16, borderRadius: 13 };
export const bigGhost = { ...ghostBtn, width: "100%", minHeight: 48, fontSize: 15, borderRadius: 13 };
export const heading = { margin: "0 0 10px", fontFamily: "'Fraunces', serif", fontWeight: 500, fontSize: 20, color: COLORS.ink };
const serif = { fontFamily: "'Fraunces', serif", fontWeight: 600 };
const onBrand = "#F8E9EB";

const WORDS = {
  en: { payment: "Payment", dueBy: "Due by", total: "Total for the year", yearly: "The yearly fee, in 4 payments" },
  fr: { payment: "Versement", dueBy: "Au plus tard le", total: "Total pour l'année", yearly: "Le tarif annuel, en 4 versements" }
};

export function PriceHero({ title, intro, fee, per, lang = "en" }) {
  return (
    <div style={{ background: COLORS.brand, color: "#fff", borderRadius: 20, padding: 20, marginBottom: 18 }}>
      <h2 style={{ margin: 0, fontFamily: "'Fraunces', serif", fontWeight: 500, fontSize: 25, lineHeight: 1.2, color: "#fff" }}>{title}</h2>
      <p style={{ margin: "6px 0 14px", fontSize: 15, lineHeight: 1.5, color: onBrand }}>{intro}</p>
      <div style={{ borderTop: "1px solid rgba(255,255,255,0.28)", paddingTop: 14 }}>
        <div style={{ ...serif, fontSize: 36, lineHeight: 1.1 }}>{money(fee, lang)} <span style={{ fontSize: 18, fontWeight: 500 }}>FCFA</span></div>
        <div style={{ marginTop: 4, fontSize: 15, color: onBrand }}>{per}</div>
      </div>
    </div>
  );
}

export function PaymentDates({ fee, lang = "en" }) {
  const W = WORDS[lang];
  return (
    <section style={{ marginBottom: 20 }}>
      <h3 style={heading}>{W.yearly}</h3>
      <div style={{ border: `1px solid ${COLORS.line}`, borderRadius: 18, overflow: "hidden", background: COLORS.surface }}>
        {REG_DUE.map((d, i) => (
          <div key={d} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderBottom: `1px solid ${COLORS.line}` }}>
            <span aria-hidden="true" style={{ flex: "none", width: 50, height: 50, borderRadius: 13, background: COLORS.tint, color: COLORS.brand, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
              <span style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.1 }}>{dayOf(d)}</span>
              <span style={{ fontSize: 12, fontWeight: 600 }}>{shortMonth(d, lang)}</span>
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{W.payment} {i + 1}</span>
              <span style={{ display: "block", fontSize: 13, color: COLORS.muted }}>{W.dueBy} {fmtDate(d, lang)}</span>
            </span>
            <span style={{ fontSize: 16, fontWeight: 600, whiteSpace: "nowrap" }}>{money(fee / 4, lang)}</span>
          </div>
        ))}
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "13px 14px", background: COLORS.surface2 }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>{W.total}</span>
          <span style={{ fontSize: 16, fontWeight: 700, color: COLORS.brand, whiteSpace: "nowrap" }}>{money(fee, lang)} FCFA</span>
        </div>
      </div>
    </section>
  );
}

export function GoodToKnow({ title, items }) {
  return (
    <section style={{ marginBottom: 20 }}>
      <h3 style={heading}>{title}</h3>
      <ul style={{ margin: 0, paddingLeft: 20, fontSize: 15, lineHeight: 1.5, color: COLORS.text2 }}>
        {items.map((t) => <li key={t} style={{ marginBottom: 7 }}>{t}</li>)}
      </ul>
    </section>
  );
}

// ---------- Office ----------

export function OfficeHeader({ title, open }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, margin: "4px 0 14px" }}>
      <h2 style={{ margin: 0, fontFamily: "'Fraunces', serif", fontWeight: 500, fontSize: 24 }}>{title}</h2>
      <span style={{ ...pill(open ? "ok" : "neutral"), fontSize: 13, padding: "5px 12px" }}>{open ? "Open" : "Closed"}</span>
    </div>
  );
}

// fees = [{ label, fee }]
export function OfficeFees({ fees }) {
  return (
    <div style={{ background: COLORS.brand, color: "#fff", borderRadius: 20, padding: 18, marginBottom: 14 }}>
      {fees.map((f) => (
        <div key={f.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 10, marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 14, color: onBrand }}>{f.label}</div>
            <div style={{ ...serif, fontSize: 28, lineHeight: 1.15, whiteSpace: "nowrap" }}>{money(f.fee)} <span style={{ fontSize: 15, fontWeight: 500 }}>FCFA</span></div>
          </div>
          <strong style={{ fontSize: 14, whiteSpace: "nowrap", paddingBottom: 4 }}>4 × {money(f.fee / 4)}</strong>
        </div>
      ))}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
        {REG_DUE.map((d) => (
          <div key={d} title={fmtDate(d, "en")} style={{ background: "#fff", color: COLORS.brand, borderRadius: 13, padding: "9px 4px", textAlign: "center" }}>
            <div style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.1 }}>{dayOf(d)}</div>
            <div style={{ fontSize: 13, fontWeight: 600 }}>{shortMonth(d, "en")}</div>
          </div>
        ))}
      </div>
      <p style={{ margin: "12px 0 0", fontSize: 14, lineHeight: 1.45, color: onBrand }}>Payments are due by these dates. A place is confirmed once Payment 1 is received.</p>
    </div>
  );
}

export function OpenToFamilies({ open, deadline, setDeadline, onToggle, onPreview }) {
  return (
    <div style={{ ...card, borderRadius: 20, padding: 18, marginBottom: 18 }}>
      <h3 style={{ ...heading, margin: "0 0 4px" }}>{open ? "Open to families" : "Not open to families yet"}</h3>
      <p style={{ margin: "0 0 12px", fontSize: 14, lineHeight: 1.5, color: COLORS.muted }}>
        {open ? "Parents can register from their Dashboard." : "Parents can't see this. When you open it, every parent is notified."}
      </p>
      {!open && (
        <label style={{ display: "block", fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Families register by
          <input type="date" style={{ ...input, minHeight: 48, marginTop: 6, fontSize: 16 }} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </label>
      )}
      <div style={{ display: "grid", gap: 10 }}>
        <button type="button" style={{ ...bigGhost, borderColor: COLORS.brand, color: COLORS.brand }} onClick={onPreview}>See what parents will see</button>
        {open
          ? <button type="button" style={bigGhost} onClick={() => onToggle(false)}>Close registration</button>
          : <button type="button" style={bigBtn} onClick={() => onToggle(true)}>Open and notify parents</button>}
      </div>
    </div>
  );
}

// stats = [{ label, n, tone }]
export function OfficeStats({ stats }) {
  const tones = { ok: [COLORS.okBg, "#246349"], bad: [COLORS.badBg, "#9A2F2F"], warn: [COLORS.warnBg, "#7A5000"], plain: [COLORS.surface2, COLORS.ink] };
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))`, gap: 10, marginBottom: 12 }}>
      {stats.map((s) => (
        <div key={s.label} style={{ borderRadius: 16, padding: "13px 12px", background: tones[s.tone][0], color: tones[s.tone][1] }}>
          <div style={{ ...serif, fontSize: 28, lineHeight: 1.1 }}>{s.n}</div>
          <div style={{ fontSize: 13, fontWeight: 600, marginTop: 2 }}>{s.label}</div>
        </div>
      ))}
    </div>
  );
}

export function PaperFormPicker({ students, nameOf, pick, setPick, onStart }) {
  return (
    <div style={{ ...card, borderRadius: 18 }}>
      <h3 style={{ ...heading, margin: "0 0 4px" }}>Enter a paper form</h3>
      <p style={{ margin: "0 0 10px", fontSize: 14, color: COLORS.muted }}>For a family that registered on paper.</p>
      <select aria-label="Student" style={{ ...input, minHeight: 48, fontSize: 16, marginBottom: 10 }} value={pick} onChange={(e) => setPick(e.target.value)}>
        <option value="">Choose a student…</option>
        {students.map((s) => <option key={s.id} value={s.id}>{nameOf(s.id)} · {s.grade}</option>)}
      </select>
      <button type="button" style={{ ...bigGhost, opacity: pick ? 1 : 0.55 }} disabled={!pick} onClick={onStart}>Enter the form</button>
    </div>
  );
}

// The parents' page, shown to the office before registration opens. Nothing can be saved from it.
export function PreviewFrame({ lang, setLang, onClose, children }) {
  return (
    <>
      <div style={{ ...card, background: COLORS.infoBg, borderColor: "transparent", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span style={{ flex: "1 1 160px", fontSize: 14, fontWeight: 600, color: COLORS.info }}>Preview of the parents' page. Nothing is saved.</span>
        <button type="button" style={lang === "en" ? chipOn : chip} aria-pressed={lang === "en"} onClick={() => setLang("en")}>EN</button>
        <button type="button" style={lang === "fr" ? chipOn : chip} aria-pressed={lang === "fr"} onClick={() => setLang("fr")}>FR</button>
        <button type="button" style={chip} onClick={onClose}>Back</button>
      </div>
      {children}
    </>
  );
}

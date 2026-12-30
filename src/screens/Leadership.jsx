import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { GRADES } from "../data/constants";

// Leadership (Director only, Myri 5 Dec 2026): the whole school on one screen.
// Everything comes from hub_leadership_summary() in one call; this screen only reads.
// "Needs your attention" lists what is waiting for a decision, with a button to the screen
// where it is done.

const RED = "#801524", RED_BG = "#F5E4E6", AMBER = "#946200", AMBER_BG = "#FDF1D6", GREEN = "#2F7A5C", GREEN_BG = "#E6F2EC", MUTED = "#5F6B6D";
const EARLY = ["Pre-N", "PreK", "Kindergarten"];

const money = (n) => `${new Intl.NumberFormat("fr-FR").format(Math.round(Number(n) || 0))} FCFA`;
const day = (d) => {
  if (!d) return "";
  const dt = new Date(`${d}T12:00:00`);
  return Number.isNaN(dt.getTime()) ? d : dt.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
};
const shortDay = (d) => {
  if (!d) return "";
  const dt = new Date(`${d}T12:00:00`);
  return Number.isNaN(dt.getTime()) ? d : dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};
const byGrade = (list) => [...(list || [])].sort((a, b) => GRADES.indexOf(a.grade) - GRADES.indexOf(b.grade));

const th = { textAlign: "left", fontSize: 12, color: MUTED, fontWeight: 600, padding: "6px 8px", borderBottom: "1px solid #E8E4E6", whiteSpace: "nowrap" };
const td = { fontSize: 14, padding: "8px", borderBottom: "1px solid #F3E9EB", whiteSpace: "nowrap" };
const tileRow = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10, marginBottom: 6 };

function Tile({ label, value, note, tone }) {
  const c = tone === "red" ? [RED_BG, RED] : tone === "amber" ? [AMBER_BG, AMBER] : tone === "green" ? [GREEN_BG, GREEN] : ["#F6F6F8", "#1E2A2C"];
  return (
    <div style={{ background: c[0], borderRadius: 12, padding: "10px 12px" }}>
      <div style={{ fontSize: 12, color: MUTED }}>{label}</div>
      <div style={{ fontFamily: "'Fraunces', serif", fontSize: 24, color: c[1], lineHeight: 1.2 }}>{value}</div>
      {note && <div style={{ fontSize: 12, color: MUTED, marginTop: 2 }}>{note}</div>}
    </div>
  );
}

function Bar({ value, max, color = GREEN }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div style={{ background: "#EEE9EA", borderRadius: 999, height: 8, overflow: "hidden" }} aria-label={`${pct}%`}>
      <div style={{ width: `${pct}%`, background: color, height: "100%" }} />
    </div>
  );
}

function Section({ title, sub, action, children }) {
  return (
    <section className="bsf-card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>{title}</h2>
        {action}
      </div>
      {sub && <p className="bsf-muted" style={{ margin: "4px 0 10px", fontSize: 13 }}>{sub}</p>}
      {children}
    </section>
  );
}

// One small bar chart per measure, month by month.
function Trend({ title, rows, field, format, tone = GREEN, low }) {
  const vals = rows.map((r) => Number(r[field]) || 0);
  const max = Math.max(...vals, 1);
  const mon = (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString("en-US", { month: "short" });
  return (
    <div style={{ marginTop: 12 }}>
      <strong style={{ fontSize: 14 }}>{title}</strong>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))`, gap: 6, alignItems: "end", height: 120, marginTop: 6 }}
        role="img" aria-label={`${title}: ${rows.map((r, i) => `${mon(r.month)} ${format(vals[i])}`).join(", ")}`}>
        {rows.map((r, i) => {
          const bad = low != null && vals[i] < low && vals[i] > 0;
          return (
            <div key={r.month} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
              <span style={{ fontSize: 11, color: bad ? RED : MUTED, fontWeight: bad ? 700 : 400, whiteSpace: "nowrap" }}>{format(vals[i])}</span>
              <div style={{ width: "70%", maxWidth: 36, height: `${Math.max(2, Math.round((vals[i] / max) * 80))}px`, background: bad ? RED : tone, borderRadius: "4px 4px 0 0" }} />
            </div>
          );
        })}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))`, gap: 6, borderTop: "1px solid #E8E4E6", paddingTop: 2 }}>
        {rows.map((r) => <span key={r.month} style={{ fontSize: 11, color: MUTED, textAlign: "center" }}>{mon(r.month)}</span>)}
      </div>
    </div>
  );
}

export default function Leadership({ onNavigate }) {
  const [s, setS] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [errs, setErrs] = useState(null);

  const load = async () => {
    setLoading(true);
    const [{ data, error: e }, er] = await Promise.all([
      supabase.rpc("hub_leadership_summary"),
      supabase.rpc("hub_client_errors", { p_days: 7 })
    ]);
    if (e) setError(e.message); else { setS(data); setError(""); }
    setErrs(er.error ? null : er.data);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const go = (tab) => onNavigate && onNavigate(tab);
  const open = (tab, label = "Open") => <button type="button" className="bsf-textbtn" onClick={() => go(tab)}>{label}</button>;

  if (error) return <div className="bsf-screen"><section className="bsf-card" style={{ color: RED }}>Could not load the leadership summary: {error}</section></div>;
  if (!s) return <div className="bsf-screen"><p className="bsf-muted">Loading the school summary…</p></div>;

  const att = byGrade(s.attendance);
  const attDayIsToday = s.attendanceDay === s.today;
  const totals = att.reduce((t, g) => ({
    enrolled: t.enrolled + g.enrolled, here: t.here + g.present + g.late, absent: t.absent + g.absent + g.excused, unmarked: t.unmarked + g.unmarked
  }), { enrolled: 0, here: 0, absent: 0, unmarked: 0 });
  const staff = s.staff || {};
  const units = s.units || {};
  // Fees come only to people who can see School fees (Myri, 22 Dec 2026: not Mr Patrick).
  const showFees = !!s.fees;
  const showStaff = !!s.staff; // HR figures: not for look-only accounts
  const fees = s.fees || {};
  const care = s.care || {};
  const gb = s.gradebook || {};
  const weekly = s.weekly || {};
  const weeklyRows = byGrade(weekly.byGrade);
  const gbRows = byGrade(gb.byGrade);
  const pd = s.pd || [];
  const admissions = s.admissions || {};
  const admissionsOpen = Object.entries(admissions).filter(([k]) => !["enrolled", "declined", "withdrawn", "rejected"].includes(k)).reduce((n, [, v]) => n + v, 0);

  // Everything waiting for a decision or a follow-up, most urgent first.
  const actions = [
    care.safeguardingOpen > 0 && { tone: "red", text: `${care.safeguardingOpen} safeguarding concern${care.safeguardingOpen === 1 ? "" : "s"} open`, tab: "incidents" },
    care.incidentsUnseen > 0 && { tone: "red", text: `${care.incidentsUnseen} incident report${care.incidentsUnseen === 1 ? "" : "s"} you have not seen yet`, tab: "incidents" },
    attDayIsToday && totals.unmarked > 0 && { tone: "amber", text: `${totals.unmarked} student${totals.unmarked === 1 ? "" : "s"} not marked on today's register (${att.filter((g) => g.unmarked > 0).map((g) => g.grade).join(", ")})`, tab: "attendance" },
    (s.frequentAbsence || []).length > 0 && { tone: "amber", text: `${s.frequentAbsence.length} student${s.frequentAbsence.length === 1 ? "" : "s"} absent 3 or more times in the last 30 days`, anchor: "ld-absence" },
    staff.leavePending > 0 && { tone: "amber", text: `${staff.leavePending} leave request${staff.leavePending === 1 ? "" : "s"} waiting for your decision`, tab: "leave" },
    (units.submitted || []).length > 0 && { tone: "amber", text: `${units.submitted.length} unit plan${units.submitted.length === 1 ? "" : "s"} waiting for your review`, tab: "planning" },
    fees.pastDueFamilies > 0 && { tone: "amber", text: `${fees.pastDueFamilies} famil${fees.pastDueFamilies === 1 ? "y" : "ies"} behind on fees (${money(fees.pastDue)})`, tab: "fees" },
    fees.receiptsPending > 0 && { tone: "amber", text: `${fees.receiptsPending} payment receipt${fees.receiptsPending === 1 ? "" : "s"} still to issue`, tab: "fees" },
    staff.toReview > 0 && { tone: "amber", text: `${staff.toReview} staff check-in${staff.toReview === 1 ? "" : "s"} flagged for review (last 30 days)`, tab: "checkin" },
    (gb.futureDated || []).length > 0 && { tone: "amber", text: `${gb.futureDated.length} gradebook assessment${gb.futureDated.length === 1 ? " has" : "s have"} a date far in the future (${gb.futureDated.map((a) => `${a.grade} ${a.subject}: ${shortDay(a.date)} ${String(a.date).slice(0, 4)}`).join("; ")})`, tab: "assessment" },
    units.changes > 0 && { tone: "plain", text: `${units.changes} unit plan${units.changes === 1 ? "" : "s"} sent back for changes, not resubmitted yet`, tab: "planning" },
    admissionsOpen > 0 && { tone: "plain", text: `${admissionsOpen} admission application${admissionsOpen === 1 ? "" : "s"} in progress`, tab: "admissions" }
  ].filter(Boolean);

  const lowRate = (r) => r != null && Number(r) < 90;

  return (
    <div className="bsf-screen">
      <div className="bsf-hero">
        <p className="bsf-eyebrow">Leadership · {s.schoolYear}</p>
        <h1>{s.enrolled} students · {day(s.today)}</h1>
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", margin: "-8px 0 8px" }}>
        <button type="button" className="bsf-textbtn" onClick={load} disabled={loading}>{loading ? "Refreshing…" : "Refresh"}</button>
      </div>

      <Section title="Needs your attention" sub={actions.length ? "Tap Open to go where it is done." : null}>
        {actions.length === 0 && <p style={{ margin: 0, color: GREEN }}>Nothing is waiting for you right now.</p>}
        {actions.map((a, i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 10, marginTop: 6,
            background: a.tone === "red" ? RED_BG : a.tone === "amber" ? AMBER_BG : "#F6F6F8", borderLeft: `4px solid ${a.tone === "red" ? RED : a.tone === "amber" ? AMBER : "#C9C2C4"}` }}>
            <span style={{ fontSize: 14 }}>{a.text}</span>
            {a.tab
              ? open(a.tab)
              : <button type="button" className="bsf-textbtn" onClick={() => document.getElementById(a.anchor)?.scrollIntoView({ behavior: "smooth" })}>See</button>}
          </div>
        ))}
      </Section>

      <Section title="Students" sub={`Register for ${attDayIsToday ? "today" : day(s.attendanceDay)}${attDayIsToday ? "" : " (the last day marked)"} · 30-day rate counts present and late.`} action={open("attendance", "Open attendance")}>
        <div style={tileRow}>
          <Tile label="In school" value={`${totals.here} / ${totals.enrolled}`} />
          <Tile label="Absent" value={totals.absent} tone={totals.absent ? "amber" : undefined} />
          <Tile label="Not marked" value={totals.unmarked} tone={totals.unmarked ? "amber" : "green"} />
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <thead><tr><th style={th}>Grade</th><th style={th}>Here</th><th style={th}>Late</th><th style={th}>Absent</th><th style={th}>Excused</th><th style={th}>Not marked</th><th style={th}>30-day rate</th></tr></thead>
            <tbody>
              {att.map((g) => (
                <tr key={g.grade}>
                  <td style={{ ...td, fontWeight: 600 }}>{g.grade}</td>
                  <td style={td}>{g.present + g.late} / {g.enrolled}</td>
                  <td style={td}>{g.late || ""}</td>
                  <td style={{ ...td, color: g.absent ? RED : undefined }}>{g.absent || ""}</td>
                  <td style={td}>{g.excused || ""}</td>
                  <td style={{ ...td, color: g.unmarked ? AMBER : undefined }}>{g.unmarked || ""}</td>
                  <td style={{ ...td, color: lowRate(g.rate30) ? RED : undefined, fontWeight: lowRate(g.rate30) ? 700 : 400 }}>{g.rate30 == null ? "" : `${g.rate30}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {(s.frequentAbsence || []).length > 0 && (
          <div id="ld-absence" style={{ marginTop: 12 }}>
            <strong style={{ fontSize: 14 }}>Absent 3 or more times in 30 days (not excused)</strong>
            {s.frequentAbsence.map((x) => (
              <div key={`${x.name}-${x.grade}`} style={{ display: "flex", justifyContent: "space-between", fontSize: 14, padding: "6px 0", borderBottom: "1px solid #F3E9EB" }}>
                <span>{x.name} <span className="bsf-muted">· {x.grade}</span></span>
                <strong style={{ color: x.absences >= 6 ? RED : AMBER }}>{x.absences} days</strong>
              </div>
            ))}
            <p className="bsf-muted" style={{ fontSize: 12, margin: "6px 0 0" }}>Worth a call to the family, or a reminder to report absences on the Hub.</p>
          </div>
        )}
      </Section>

      {(s.trends || []).length > 1 && (() => {
        const rows = s.trends.filter((r) => r.schoolDays > 0 || r.feesCollected > 0);
        const short = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));
        return (
          <Section title="Month by month" sub="Since the start of the school year. The current month is not finished yet.">
            <Trend title="Student attendance rate" rows={rows} field="attendanceRate" format={(v) => (v ? `${v}%` : "")} low={92} />
            <Trend title="Student absences (not excused)" rows={rows} field="absences" format={(v) => String(v)} tone={AMBER} />
            {showStaff && <Trend title="Staff late arrivals" rows={rows} field="staffLate" format={(v) => String(v)} tone={AMBER} />}
            {showFees && <Trend title="Fees collected (FCFA, by payment date)" rows={rows} field="feesCollected" format={short} />}
          </Section>
        );
      })()}

      {showStaff && (<Section title="Staff" sub={staff.day ? `Check-in for ${staff.day === s.today ? "today" : day(staff.day)}.` : "No check-ins yet."} action={open("checkin", "Open check-in")}>
        <div style={tileRow}>
          <Tile label="On time" value={staff.present ?? 0} tone="green" />
          <Tile label="Late" value={staff.late ?? 0} tone={staff.late ? "amber" : undefined} note={(staff.lateNames || []).join(", ")} />
          <Tile label="Absent" value={staff.absent ?? 0} tone={staff.absent ? "red" : undefined} note={(staff.absentNames || []).join(", ")} />
          <Tile label="Late arrivals this month" value={staff.lateThisMonth ?? 0} />
        </div>
        {(staff.deadlinesSoon || []).length > 0 && (
          <div style={{ marginTop: 10 }}>
            <strong style={{ fontSize: 14 }}>Staff deadlines</strong>
            {staff.deadlinesSoon.map((d) => (
              <div key={`${d.title}-${d.due}`} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 14, padding: "6px 0", borderBottom: "1px solid #F3E9EB" }}>
                <span>{d.title} <span className="bsf-muted">· {d.due < s.today ? "was due" : "due"} {shortDay(d.due)}</span></span>
                <span className="bsf-muted">{d.done} marked done</span>
              </div>
            ))}
          </div>
        )}
      </Section>)}

      <Section title="Teaching and learning" sub={`Term ${gb.term || 1}. Early years count observations; Grades 1 to 8 count gradebook assessments.`} action={open("assessment", "Open assessment")}>
        <div style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <thead><tr>
              <th style={th}>Grade</th><th style={th}>This term</th><th style={th}>Last 14 days</th><th style={th}>Shared with families</th>
              <th style={th}>Family updates{weekly.week ? ` (week of ${shortDay(weekly.week)})` : ""}</th><th style={th}>Read by families</th>
            </tr></thead>
            <tbody>
              {gbRows.map((g) => {
                const early = EARLY.includes(g.grade);
                const w = weeklyRows.find((x) => x.grade === g.grade) || {};
                const journal = g.grade === "Pre-N";
                const recent = early ? g.observations14 : g.last14;
                return (
                  <tr key={g.grade}>
                    <td style={{ ...td, fontWeight: 600 }}>{g.grade}</td>
                    <td style={td}>{early ? `${g.observations} observations` : `${g.term} assessments`}</td>
                    <td style={{ ...td, color: recent ? undefined : RED, fontWeight: recent ? 400 : 700 }}>{recent || "None"}</td>
                    <td style={td}>{early ? "" : `${g.shared} of ${g.term}`}</td>
                    <td style={{ ...td, color: !journal && w.sent < w.students ? AMBER : undefined }}>
                      {journal ? `${w.journalSent || 0} journal pages` : `${w.sent || 0} of ${w.students || 0}`}
                    </td>
                    <td style={td}>{journal ? `${w.journalSeen || 0} seen` : `${w.acknowledged || 0} of ${w.sent || 0}`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {gb.reports && Object.keys(gb.reports).length > 0 && (
          <p style={{ fontSize: 14, margin: "10px 0 0" }}>
            Term {gb.term} report cards: {Object.entries(gb.reports).map(([k, v]) => `${v} ${k}`).join(", ")}.{" "}
            {open("reportcards", "Open report cards")}
          </p>
        )}
      </Section>

      <Section title="Curriculum" sub="Unit plans for this school year." action={open("planning", "Open curriculum")}>
        <div style={tileRow}>
          <Tile label="Approved" value={units.approved ?? 0} tone="green" />
          <Tile label="Waiting for review" value={(units.submitted || []).length} tone={(units.submitted || []).length ? "amber" : undefined} />
          <Tile label="Sent back for changes" value={units.changes ?? 0} />
          <Tile label="Drafts" value={units.draft ?? 0} />
        </div>
        {(units.submitted || []).map((u) => (
          <div key={u.id} style={{ fontSize: 14, padding: "6px 0", borderBottom: "1px solid #F3E9EB" }}>
            {u.title} <span className="bsf-muted">· {(u.grades || []).join(", ")}{u.by ? ` · ${u.by}` : ""}</span>
          </div>
        ))}
        <p className="bsf-muted" style={{ fontSize: 12, margin: "8px 0 0" }}>The Program of Inquiry tab in Curriculum shows which themes each grade has covered.</p>
      </Section>

      {showStaff && (<Section title="Professional development" action={open("pd", "Open PD")}>
        {pd.length === 0 && <p className="bsf-empty">No open courses.</p>}
        {pd.map((w) => (
          <div key={w.title} style={{ marginTop: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 14, marginBottom: 4 }}>
              <span><strong>{w.title}</strong>{w.due ? <span className="bsf-muted"> · due {shortDay(w.due)}</span> : null}</span>
              <span className="bsf-muted">{w.done} of {w.total} done · {w.started} started</span>
            </div>
            <Bar value={w.done} max={w.total} />
          </div>
        ))}
      </Section>)}

      {showFees && (<Section title="School fees" sub="Same figures as the School fees screen (scholarships and withdrawn families left out)." action={open("fees", "Open fees")}>
        <div style={tileRow}>
          <Tile label="Collected" value={`${fees.due ? Math.round((fees.paid / fees.due) * 100) : 0}%`} note={`${money(fees.paid)} of ${money(fees.due)}`} tone="green" />
          <Tile label="Overdue now" value={money(fees.pastDue)} note={`${fees.pastDueFamilies || 0} famil${fees.pastDueFamilies === 1 ? "y" : "ies"}`} tone={fees.pastDue > 0 ? "red" : "green"} />
          <Tile label="Still to collect this year" value={money(fees.balance)} note="includes installments not yet due" />
          <Tile label="Students with access paused for fees" value={fees.feeSuspended ?? 0} />
        </div>
        <Bar value={fees.paid} max={fees.due} />
      </Section>)}

      <Section title="Wellbeing and safety" action={open("incidents", "Open incidents")}>
        <div style={tileRow}>
          <Tile label="Incidents, last 30 days" value={care.incidents30 ?? 0} />
          <Tile label="Not seen by you" value={care.incidentsUnseen ?? 0} tone={care.incidentsUnseen ? "red" : "green"} />
          <Tile label="Safeguarding concerns open" value={care.safeguardingOpen ?? 0} tone={care.safeguardingOpen ? "red" : "green"} />
          <Tile label="Absences reported ahead by parents" value={care.absenceReportsAhead ?? 0} />
        </div>
      </Section>
      {errs && (
        <Section title="Hub health" sub="Errors that happened on staff and family devices in the last 7 days. A short list is normal (old phones, poor connection); the same error many times means something to fix.">
          {errs.total === 0 ? <p style={{ margin: 0, color: GREEN }}>No errors in the last 7 days.</p> : (
            <>
              <p style={{ margin: "0 0 6px", fontSize: 14 }}><strong>{errs.total}</strong> error{errs.total === 1 ? "" : "s"} for <strong>{errs.people}</strong> {errs.people === 1 ? "person" : "people"}.</p>
              {(errs.top || []).map((x, i) => (
                <div key={i} style={{ fontSize: 13, padding: "6px 0", borderBottom: "1px solid #F3E9EB" }}>
                  <strong>{x.n}×</strong> {x.message}
                  <span className="bsf-muted"> · {x.screen || "no screen"} · {x.roles} · last {shortDay(String(x.last).slice(0, 10))}</span>
                </div>
              ))}
            </>
          )}
        </Section>
      )}
    </div>
  );
}

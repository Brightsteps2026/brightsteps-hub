import { useEffect, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import { useLanguage } from "./lib/i18n";
import { DAILY_GRADES } from "./lib/access";
import { todayStr, isWeekendStr, gradeLabel, formatDateLong, formatTimestampDate, attendanceCountsForRange } from "./lib/format";
import { EventRow, StudentThumb } from "./ui/common";
import { LinkedText } from "./ui/LinkedText";
import AttachmentField from "./AttachmentField";

// Shorter parent Dashboard (Myri approved the design, 15 Dec 2026):
// one card per child (today, weekly update, attendance this year), one "From the school"
// list (announcements + family updates), today's lunch only, and empty sections hidden.

const C = {
  brand: "#801524", ink: "#241012", muted: "#6B5E60", line: "#F1E6E8", border: "#EAD7DA",
  okBg: "#E6F3EC", ok: "#1F6A47", waitBg: "#FBF0D6", wait: "#8A5A0B", badBg: "#FCE8E8", bad: "#A32D2D", soft: "#FDF8EC"
};
const card = { border: `1px solid ${C.border}`, borderRadius: 18, background: "#fff", marginBottom: 14, overflow: "hidden" };
const row = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "6px 16px", minHeight: 48, boxSizing: "border-box", borderTop: `1px solid ${C.line}`, fontSize: 14 };
const pillStyle = (bg, fg) => ({ fontSize: 12, fontWeight: 600, color: fg, background: bg, borderRadius: 100, padding: "4px 10px", whiteSpace: "nowrap" });
const linkBtn = { background: "none", border: 0, padding: 0, color: C.brand, fontSize: 13, fontWeight: 600, cursor: "pointer", minHeight: 44, display: "inline-flex", alignItems: "center" };
const h2 = { margin: "0 0 8px", fontFamily: "'Fraunces', serif", fontSize: 18, fontWeight: 600 };
const firstOf = (s) => s.firstName || (s.name || "").split(" ")[0];

// Children with a weekly update sent but not yet confirmed (last two weeks).
function useUnreadWeekly(students) {
  const ids = (students || []).filter((s) => !DAILY_GRADES.includes(s.grade)).map((s) => s.id);
  const [unread, setUnread] = useState(new Set());
  useEffect(() => {
    if (!ids.length) return;
    const since = new Date(); since.setDate(since.getDate() - 21);
    supabase.from("weekly_updates").select("hub_student_id")
      .in("hub_student_id", ids).eq("status", "sent").is("ack_at", null)
      .gte("week_start", since.toISOString().slice(0, 10))
      .then(({ data, error }) => { if (!error) setUnread(new Set((data || []).map((r) => r.hub_student_id))); });
  }, [ids.join(",")]);
  return unread;
}

export function ParentChildCards({ data, students, gradeStaff, onOpenChild, onOpenWeekly }) {
  const { t, language } = useLanguage();
  const fr = language === "fr";
  const unread = useUnreadWeekly(students);
  const today = todayStr();
  const weekend = isWeekendStr(today);
  return students.map((s) => {
    const status = (data.attendance?.[today] || {})[s.id];
    const late = ((data.lateArrivals || {})[today] || {})[s.id];
    const counts = attendanceCountsForRange(data.attendance, s.id);
    const total = counts.present + counts.late + counts.absent;
    const pct = total ? Math.round(((counts.present + counts.late) / total) * 100) : null;
    const teacher = gradeStaff[s.grade]?.homeroom_teacher;
    let todayPill;
    if (weekend) todayPill = <span style={{ fontSize: 13, color: C.muted }}>{fr ? "Pas d'école" : "No school"}</span>;
    else if (status === "present") todayPill = <span style={pillStyle(C.okBg, C.ok)}>{fr ? "Présent(e)" : "Present"}</span>;
    else if (status === "late") todayPill = <span style={pillStyle(C.waitBg, C.wait)}>{fr ? "En retard" : "Late"}{late?.time ? (fr ? ` · arrivé(e) à ${late.time}` : ` · arrived ${late.time}`) : ""}</span>;
    else if (status === "excused") todayPill = <span style={pillStyle(C.waitBg, C.wait)}>{fr ? "Absence justifiée" : "Excused absence"}</span>;
    else if (status === "absent") todayPill = <span style={pillStyle(C.badBg, C.bad)}>{fr ? "Absent(e)" : "Absent"}</span>;
    else todayPill = <span style={pillStyle(C.waitBg, C.wait)}>{fr ? "Appel pas encore fait" : "Not marked yet"}</span>;
    const isDaily = DAILY_GRADES.includes(s.grade);
    const hasNew = unread.has(s.id);
    return (
      <section key={s.id} style={card} aria-label={s.name}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px 12px" }}>
          <StudentThumb photo={s.photo} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ margin: 0, fontFamily: "'Fraunces', serif", fontSize: 19, fontWeight: 600 }}>{firstOf(s)}</h2>
            <p style={{ margin: "1px 0 0", fontSize: 13, color: C.muted }}>{gradeLabel(s.grade, language)} · {teacher || t("dash.toBeConfirmed")}</p>
          </div>
          <button type="button" style={linkBtn} onClick={() => onOpenChild(s.id)}>{fr ? "Ouvrir ›" : "Open ›"}</button>
        </div>
        {s.allergies && <p className="bsf-alert-note" style={{ margin: "0 16px 12px" }}>{t("dash.allergies")} {s.allergies}</p>}
        <div style={{ ...row }}>
          <span>{fr ? "Aujourd'hui" : "Today"}</span>
          {todayPill}
        </div>
        {isDaily ? (
          <div style={row}>
            <span>{fr ? "Journal d'apprentissage" : "Learning Journal"}</span>
            <button type="button" style={{ ...linkBtn, minHeight: 36 }} onClick={() => onOpenChild(s.id)}>{fr ? "Voir ›" : "See ›"}</button>
          </div>
        ) : (
          <div style={{ ...row, background: hasNew ? C.soft : "#fff", fontWeight: hasNew ? 600 : 400 }}>
            <span>{fr ? "Point de la semaine" : "Weekly update"}</span>
            {hasNew
              ? <button type="button" onClick={() => onOpenWeekly(s.id)} style={{ ...pillStyle(C.brand, "#fff"), border: 0, cursor: "pointer", minHeight: 30 }}>{fr ? "Nouveau · Le lire" : "New · Read it"}</button>
              : <span style={{ fontSize: 13, color: C.muted, fontWeight: 400 }}>{fr ? "À jour" : "All read"}</span>}
          </div>
        )}
        <div style={row}>
          <span>{fr ? "Présence cette année" : "Attendance this year"}</span>
          <strong>{pct === null ? "—" : `${pct}%`}</strong>
        </div>
      </section>
    );
  });
}

export function ParentComingUp({ events, onCalendar }) {
  const { language } = useLanguage();
  const fr = language === "fr";
  if (!events.length) return null;
  return (
    <section style={{ ...card, padding: "14px 16px 6px" }}>
      <h2 style={h2}>{fr ? "À venir" : "Coming up"}</h2>
      {events.slice(0, 3).map((e) => <EventRow key={e.id} event={e} />)}
      <button type="button" style={linkBtn} onClick={onCalendar}>{fr ? "Tout le calendrier ›" : "Full calendar ›"}</button>
    </section>
  );
}

// Announcements (Supabase) and family updates (Hub posts) in one list, newest first.
export function ParentNews({ announcements, posts }) {
  const { t, language } = useLanguage();
  const fr = language === "fr";
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState({});
  const audienceLabel = (a) => (a === "school" || !a ? t("common.wholeSchool") : a === "lower" ? t("dash.audienceLower") : a === "upper" ? t("dash.audienceUpper") : gradeLabel(a, language));
  const items = [
    ...announcements
      .filter((a) => a.title !== "Lunch menu updated") // today's lunch has its own line
      .map((a) => ({
        key: "an-" + a.id, sort: a.created_at || "",
        meta: `${formatTimestampDate(a.created_at, language)} · ${audienceLabel(a.audience)}`,
        title: fr && a.title_fr ? a.title_fr : a.title,
        body: fr && a.body_fr ? a.body_fr : a.body, files: []
      })),
    ...posts.map((p) => ({
      key: "fu-" + p.id, sort: (p.date || "") + "T12:00:00",
      meta: `${formatDateLong(p.date, language)} · ${p.grades && p.grades.length ? p.grades.map((g) => gradeLabel(g, language)).join(", ") : t("common.wholeSchool")}`,
      title: fr && p.titleFr ? p.titleFr : p.titleEn,
      body: fr && p.bodyFr ? p.bodyFr : p.bodyEn,
      files: fr && (p.filesFr || []).length ? p.filesFr : (p.files || []).length ? p.files : p.filesFr || []
    }))
  ].sort((a, b) => b.sort.localeCompare(a.sort));
  if (!items.length) return null;
  const shown = all ? items.slice(0, 12) : items.slice(0, 2);
  return (
    <section style={{ ...card, padding: "14px 16px 6px" }}>
      <h2 style={h2}>{fr ? "De la part de l'école" : "From the school"}</h2>
      {shown.map((it, i) => {
        const isOpen = !!open[it.key];
        return (
          <div key={it.key} style={{ padding: "8px 0", borderTop: i ? `1px solid ${C.line}` : "none" }}>
            <p style={{ margin: 0, fontSize: 12, color: C.muted }}>{it.meta}</p>
            <p style={{ margin: "2px 0 0", fontSize: 14, fontWeight: 600 }}>{it.title}</p>
            {it.body && <LinkedText text={it.body} style={{ margin: "2px 0 0", fontSize: 13, color: "#4A3D3F", lineHeight: 1.55, ...(isOpen ? {} : { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }) }} />}
            {isOpen && it.files.length > 0 && <AttachmentField folder="resources" files={it.files} onChange={() => {}} readOnly />}
            {((it.body || "").length > 110 || (it.body || "").includes("\n") || it.files.length > 0) && (
              <button type="button" style={{ ...linkBtn, minHeight: 32, fontSize: 12 }} onClick={() => setOpen((o) => ({ ...o, [it.key]: !o[it.key] }))}>
                {isOpen ? (fr ? "Réduire" : "Show less") : (fr ? "Lire la suite" : "Read more")}
              </button>
            )}
          </div>
        );
      })}
      {items.length > 2 && (
        <button type="button" style={linkBtn} onClick={() => setAll(!all)}>
          {all ? (fr ? "Afficher moins" : "Show fewer") : (fr ? `Tout voir (${items.length}) ›` : `See all (${items.length}) ›`)}
        </button>
      )}
    </section>
  );
}

// Today's dish only; "This week" opens the whole menu. Hidden when there is no menu for this week.
export function ParentLunch({ days, todayName, dayNames, dayLabels }) {
  const { language } = useLanguage();
  const fr = language === "fr";
  const [week, setWeek] = useState(false);
  const has = dayNames.some((d) => days[d]?.dish);
  if (!has) return null;
  const today = todayName ? days[todayName] : null;
  return (
    <section style={{ ...card, padding: "12px 16px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 12, color: C.muted }}>{fr ? "Déjeuner du jour" : "Today's lunch"}</p>
          <p style={{ margin: "2px 0 0", fontSize: 14, fontWeight: 600 }}>
            {today?.dish || (fr ? "Pas de menu aujourd'hui" : "No lunch menu today")}
            {today?.dessert && <span style={{ fontWeight: 400, color: C.muted }}> · {today.dessert}</span>}
          </p>
        </div>
        <button type="button" style={{ ...linkBtn, whiteSpace: "nowrap" }} onClick={() => setWeek(!week)}>{week ? (fr ? "Fermer" : "Close") : (fr ? "La semaine ›" : "This week ›")}</button>
      </div>
      {week && (
        <div style={{ marginTop: 6 }}>
          {dayNames.map((d) => (
            <div key={d} style={{ display: "grid", gridTemplateColumns: "48px 1fr", gap: 8, padding: "7px 8px", borderRadius: 8, background: d === todayName ? "#eaf1fb" : "transparent", fontSize: 13 }}>
              <span style={{ fontWeight: 600, color: d === todayName ? "#1F6FAF" : "#4A5658" }}>{dayLabels[d]}</span>
              <span>{days[d]?.dish || "—"}{days[d]?.dessert && <span style={{ color: C.muted }}> · {days[d].dessert}</span>}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

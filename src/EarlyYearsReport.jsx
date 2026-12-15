import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "./lib/supabaseClient";
import { useAutosaveValue } from "./lib/autosave";
import SaveState from "./ui/SaveState";
import { getAttachmentUrl, uploadAttachment, shrinkImage } from "./lib/attachments";
import { gradeLabel } from "./lib/format";
import { COLORS, chip, chipOn, ghostBtn, input } from "./ui/tokens";
import { eyAreas, eyEnrichment, eyShortFormat, PLAY_WAYS, CARE, EY_LEVELS, MAX_AREA_PHOTOS } from "./data/earlyYears";
import { usePrincipalSignature } from "./lib/principalSignature";
import { SignatureOnLine, SIGNATURE_SPACE } from "./lib/SignatureOnLine";

// Early-years term report (Pre-Nursery, PreK, Kindergarten).
//   EarlyYearsDocument: the report itself, on screen and on A4.
//   EarlyYearsEditor:   where the teacher writes it (staff, English only).
//   earlyYearsDefaults: fills empty parts from the Gradebook on refresh.
// Everything is kept in term_reports.content.ey.
// Pre-Nursery: no levels. PreK and Kindergarten: Beginning / Growing / Secure.

const serif = "'Fraunces', serif";
const TRI = ["#2E86C9", "#801524", "#F2A31B"]; // the three blocks of the school logo
const GOLD = "#946200";

const T = {
  en: {
    reportPreN: "My First Steps", report: "Learning Journey Report",
    term: (t, y) => `Term ${t} · ${y}`, place: "Grand-Bassam, Côte d'Ivoire",
    progress: (y) => `Progress report · ${y}`,
    teacher: "Teacher", homeroom: "Homeroom teacher",
    intro: (n) => `A picture of ${n}'s term: what we noticed, moments from the portfolio, and where the learning goes next.`,
    settling: "Settling in", key: "Where your child is in each area of development",
    discovering: "What I'm discovering", enrichment: "Enrichment", specials: "With my specialist teachers",
    play: "How I play and learn", care: "Care and routines", skills: "How I learn and grow",
    skillAreas: { atl: "Approaches to learning", sel: "Social and emotional", life: "Life skills" },
    ratings: { rarely: "Rarely", sometimes: "Sometimes", usually: "Usually", consistently: "Consistently" },
    next: "What's next for me", home: "How you can help at home", note: "A note from my teacher",
    sigTeacher: "Teacher", sigPrincipal: "Principal", sigParent: "Parent or guardian",
    attendance: (a) => `Attendance: ${a.present + a.late} days present, ${a.absent} absent`,
    footer: "BrightSteps International School · Inquiry-based learning",
    introShort: (n) => `A snapshot of ${n}'s first term: where ${n} is in each area of development, and a note from the teacher.`,
    areasTitle: "Areas of development",
    moments: "Moments from my term"
  },
  fr: {
    reportPreN: "Mes premiers pas", report: "Bulletin du parcours d'apprentissage",
    term: (t, y) => `Trimestre ${t} · ${y}`, place: "Grand-Bassam, Côte d'Ivoire",
    progress: (y) => `Bulletin de progression · ${y}`,
    teacher: "Enseignant(e)", homeroom: "Enseignant(e) principal(e)",
    intro: (n) => `Un aperçu du trimestre de ${n} : ce que nous avons observé, des moments du portfolio et les prochaines étapes.`,
    settling: "L'adaptation", key: "Où en est votre enfant dans chaque domaine de développement",
    discovering: "Ce que je découvre", enrichment: "Activités d'éveil", specials: "Avec mes enseignants spécialisés",
    play: "Comment je joue et j'apprends", care: "Soins et routines", skills: "Comment j'apprends et je grandis",
    skillAreas: { atl: "Méthodes d'apprentissage", sel: "Socio-émotionnel", life: "Savoir-être" },
    ratings: { rarely: "Rarement", sometimes: "Parfois", usually: "Souvent", consistently: "Toujours" },
    next: "Mes prochaines étapes", home: "Comment m'aider à la maison", note: "Un mot de mon enseignant(e)",
    sigTeacher: "Enseignant(e)", sigPrincipal: "Directrice", sigParent: "Parent ou tuteur",
    attendance: (a) => `Assiduité : ${a.present + a.late} jours de présence, ${a.absent} absence(s)`,
    footer: "BrightSteps International School · Apprentissage par investigation",
    introShort: (n) => `Un aperçu du premier trimestre de ${n} : où en est votre enfant dans chaque domaine de développement, et un mot de l'enseignant(e).`,
    areasTitle: "Domaines de développement",
    moments: "Moments de mon trimestre"
  }
};

const firstName = (name) => (name || "").trim().split(/\s+/)[0].replace(/[-,.]+$/, "") || ""; // "Bloom- Eliora" -> "Bloom"
const lines = (txt) => (txt || "").split("\n").map((l) => l.replace(/^[-•]\s*/, "").trim()).filter(Boolean);

function usePhotoUrls(paths) {
  const key = paths.filter(Boolean).join("|");
  const [urls, setUrls] = useState({});
  useEffect(() => {
    let alive = true;
    const list = key ? key.split("|") : [];
    Promise.all(list.map((p) => getAttachmentUrl(p).then((u) => [p, u]).catch(() => [p, null])))
      .then((pairs) => { if (alive) setUrls(Object.fromEntries(pairs)); });
    return () => { alive = false; };
  }, [key]);
  return urls;
}

// Fills what the teacher has not written yet from the Gradebook: specialist
// comments (written appreciations) and the homeroom term note.
export function earlyYearsDefaults(grade, prev, subjectComment, homeroomNote, subjectLevel = () => null, subjectStrands = () => null) {
  const ey = JSON.parse(JSON.stringify(prev || {}));
  ey.areas = ey.areas || {};
  ey.enrich = ey.enrich || {};
  eyEnrichment(grade).forEach((e) => {
    const cur = ey.enrich[e.id] || {};
    const fromGb = (subjectComment(e.subject) || "").trim();
    // The specialist's comment in Assessment is the one that counts: it always wins on refresh (4 Dec 2026).
    if (fromGb) ey.enrich[e.id] = { ...cur, text: fromGb };
    // Specialists give one level per term on their page (1 Dec 2026); it always wins on refresh.
    const lv = subjectLevel(e.subject);
    if (lv) ey.enrich[e.id] = { ...(ey.enrich[e.id] || {}), level: lv };
    // One overall level only (4 Dec 2026): strands are no longer kept on the report.
    if (ey.enrich[e.id]?.strands) { const { strands, ...rest } = ey.enrich[e.id]; ey.enrich[e.id] = rest; }
  });
  if (!ey.note && homeroomNote) ey.note = homeroomNote;
  return ey;
}

// ---------------------------------------------------------------------------
// The report
// ---------------------------------------------------------------------------

const DOC_CSS = `
.bs-ey { font-family: 'Work Sans', sans-serif; color: ${COLORS.ink}; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.bs-ey h2, .bs-ey h3, .bs-ey p, .bs-ey figure { margin: 0; }
.bs-ey-keep { break-inside: avoid; page-break-inside: avoid; }
.bs-ey-h { font-family: ${serif}; font-weight: 500; font-size: 20px; color: ${COLORS.brand}; }
.bs-ey-text { font-size: 13px; line-height: 1.6; color: #3D2A2D; white-space: pre-line; }
.bs-ey-cap { font-family: ${serif}; font-style: italic; font-size: 11.5px; color: #5A4447; margin-top: 4px !important; }
.bs-ey-ph { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 6px; display: block; background: #F3ECEC; }
.bs-ey-grid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.bs-ey-grid3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.bs-ey-label { font-size: 10px; font-weight: 600; letter-spacing: .14em; text-transform: uppercase; color: ${GOLD}; }
@media (max-width: 560px) { .bs-ey-grid3 { grid-template-columns: minmax(0, 1fr); } }
/* The same print sizes while a card is measured off screen before printing (TermReports fitToTwoPages). */
.bs-trc-print-root .bs-ey { font-size: 10.5pt; }
.bs-trc-print-root .bs-ey-paper { border: none !important; padding: 0 !important; }
.bs-trc-print-root .bs-ey-ph { max-height: 52mm; }
.bs-trc-print-root .bs-ey-grid3 { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
.bs-trc-print-root .bs-ey-short { gap: 12px !important; }
.bs-trc-print-root .bs-ey-short .bs-ey-row { padding: 6px 0 !important; }
.bs-trc-print-root .bs-ey-short .bs-ey-rowtext { font-size: 11.5px !important; line-height: 1.42 !important; margin-top: 2px !important; }
.bs-trc-print-root .bs-ey-short .bs-ey-sub { font-size: 11px !important; margin-top: 1px !important; }
.bs-trc-print-root .bs-ey-short .bs-ey-text { font-size: 12px; line-height: 1.5; }
@media print {
  .bs-ey { font-size: 10.5pt; }
  .bs-ey-paper { border: none !important; padding: 0 !important; }
  .bs-ey-ph { max-height: 52mm; }
  .bs-ey-grid3 { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; }
  /* Term 1 short format: a little tighter on paper so every card fits on two A4 pages (Myri, 15 Dec 2026). */
  .bs-ey-short { gap: 12px !important; }
  .bs-ey-short .bs-ey-row { padding: 6px 0 !important; }
  .bs-ey-short .bs-ey-rowtext { font-size: 11.5px !important; line-height: 1.42 !important; margin-top: 2px !important; }
  .bs-ey-short .bs-ey-sub { font-size: 11px !important; margin-top: 1px !important; }
  .bs-ey-short .bs-ey-text { font-size: 12px; line-height: 1.5; }
}`;

function TriLine({ h = 4 }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", height: h }}>
      {TRI.map((c) => <div key={c} style={{ background: c }} />)}
    </div>
  );
}

// Instead of a level: NYA (joined recently) or IE (not enough evidence this term).
const EY_STATUS = [
  { id: "nya", en: "Not yet assessed", fr: "Pas encore évalué(e)" },
  { id: "ie", en: "Insufficient evidence", fr: "Preuves insuffisantes" }
];

// Specialist subjects use the whole-school scale on every report card (Myri, 4 Dec 2026).
const SPEC_LEVELS = [
  { id: "emerging", en: "Emerging", fr: "Émergent" },
  { id: "developing", en: "Developing", fr: "En développement" },
  { id: "meeting", en: "Meeting", fr: "Atteint" },
  { id: "exceeding", en: "Exceeding", fr: "Dépassé" }
];
const SPEC_FILL = ["transparent", `linear-gradient(90deg, ${GOLD} 50%, transparent 50%)`, GOLD, GOLD];

function LevelMark({ level, lang }) {
  const st = EY_STATUS.find((x) => x.id === level);
  if (st) {
    return <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: ".08em", textTransform: "uppercase", color: COLORS.muted, whiteSpace: "nowrap" }}>{lang === "fr" ? st.fr : st.en}</span>;
  }
  const sp = SPEC_LEVELS.find((x) => x.id === level);
  if (sp) {
    const i = SPEC_LEVELS.indexOf(sp);
    return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 600, letterSpacing: ".08em", textTransform: "uppercase", color: GOLD, whiteSpace: "nowrap" }}>
        <span aria-hidden="true" style={{ display: "inline-block", width: 9, height: 9, borderRadius: "50%", border: `1.5px solid ${GOLD}`, background: SPEC_FILL[i], boxShadow: i === 3 ? `0 0 0 2px #fff, 0 0 0 3.5px ${GOLD}` : "none" }} />
        {lang === "fr" ? sp.fr : sp.en}
      </span>
    );
  }
  const l = EY_LEVELS.find((x) => x.id === level);
  if (!l) return null;
  const i = EY_LEVELS.indexOf(l);
  const fill = i === 0 ? "transparent" : i === 1 ? `linear-gradient(90deg, ${GOLD} 50%, transparent 50%)` : GOLD;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 600, letterSpacing: ".08em", textTransform: "uppercase", color: GOLD, whiteSpace: "nowrap" }}>
      <span aria-hidden="true" style={{ display: "inline-block", width: 9, height: 9, borderRadius: "50%", border: `1.5px solid ${GOLD}`, background: fill }} />
      {lang === "fr" ? l.fr : l.en}
    </span>
  );
}

function SpecKey({ lang }) {
  return (
    <div style={{ display: "flex", gap: 14, flexWrap: "wrap", margin: "2px 0 6px" }}>
      {SPEC_LEVELS.map((l) => <LevelMark key={l.id} level={l.id} lang={lang} />)}
    </div>
  );
}

function Photos({ list, urls, single = false }) {
  if (!list?.length) return null;
  const shown = single ? list.slice(0, 1) : list;
  return (
    <div className={shown.length > 1 ? "bs-ey-grid2" : undefined}>
      {shown.map((p) => (
        <figure key={p.path}>
          {urls[p.path] ? <img className="bs-ey-ph" src={urls[p.path]} alt={p.caption || ""} /> : <div className="bs-ey-ph" />}
          {p.caption && <figcaption className="bs-ey-cap">{p.caption}</figcaption>}
        </figure>
      ))}
    </div>
  );
}

// Dates covered by a leaving progress report, e.g. "1 September – 24 October 2026".
export function periodText(p, lang) {
  const loc = lang === "fr" ? "fr-FR" : "en-GB";
  const day = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
  const a = day(p.start), b = day(p.end);
  const first = a.toLocaleDateString(loc, { day: "numeric", month: "long", ...(a.getFullYear() !== b.getFullYear() ? { year: "numeric" } : {}) });
  return `${first} – ${b.toLocaleDateString(loc, { day: "numeric", month: "long", year: "numeric" })}`;
}

function Letterhead({ report, lang, logoUrl, urls, intro }) {
  const w = T[lang] || T.en;
  const c = report.content || {};
  const grade = report.grade;
  const preN = grade === "Pre-N";
  const name = c.student?.name || "";
  const year = (report.school_year || "").replace("-", "–");
  return (
                <div className="bs-ey-keep" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
            <img src={logoUrl} alt="BrightSteps International School" style={{ width: 92, height: 92, objectFit: "contain" }} />
            <div style={{ textAlign: "right" }}>
              <div className="bs-ey-label">{preN ? w.reportPreN : w.report}</div>
              <div style={{ fontFamily: serif, fontSize: 15, marginTop: 3 }}>{c.leaving ? w.progress(year) : w.term(report.term, year)}</div>
              {c.leaving && c.period?.start && c.period?.end && <div style={{ fontSize: 11, color: "#5A4447", marginTop: 2 }}>{periodText(c.period, lang)}</div>}
              <div style={{ fontSize: 11, color: "#5A4447", marginTop: 2 }}>{w.place}</div>
            </div>
          </div>
          <TriLine />
          <div style={{ display: "flex", gap: 20, alignItems: "center" }}>
            {c.student?.photoPath && <div style={{ width: 96, height: 96, borderRadius: "50%", overflow: "hidden", background: "#F5E4E6", flexShrink: 0, boxShadow: `0 0 0 4px #fff, 0 0 0 5px ${COLORS.line}` }}>
              {urls[c.student?.photoPath] && <img src={urls[c.student.photoPath]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
            </div>}
            <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
              <h2 style={{ fontFamily: serif, fontSize: 30, fontWeight: 500, lineHeight: 1.05, color: COLORS.brand }}>{name}</h2>
              <p style={{ fontSize: 13, color: "#3D2A2D" }}>{gradeLabel(grade, lang)}{c.homeroom ? ` · ${preN ? w.teacher : w.homeroom}: ${c.homeroom}` : ""}</p>
              <p style={{ fontFamily: serif, fontStyle: "italic", fontSize: 14, lineHeight: 1.5, color: "#5A4447" }}>{intro(firstName(name))}</p>
              {c.attendance && <p style={{ fontSize: 11, color: COLORS.muted }}>{w.attendance(c.attendance)}</p>}
            </div>
          </div>
        </div>
  );
}

export function EarlyYearsDocument({ report, lang, logoUrl }) {
  const signature = usePrincipalSignature();
  const w = T[lang] || T.en;
  const c = report.content || {};
  const ey = c.ey || {};
  const grade = report.grade;
  const preN = grade === "Pre-N";
  const L = (x) => (lang === "fr" ? x.fr : x.en);
  const areas = eyAreas(grade);
  const enrich = eyEnrichment(grade);
  const name = c.student?.name || "";
  const year = (report.school_year || "").replace("-", "–");

  const allPhotos = [
    c.student?.photoPath,
    ...Object.values(ey.areas || {}).flatMap((a) => (a.photos || []).map((p) => p.path)),
    ...Object.values(ey.enrich || {}).flatMap((a) => (a.photos || []).map((p) => p.path)),
    ...(ey.moments || []).map((p) => p.path)
  ];
  const urls = usePhotoUrls(allPhotos);

  const has = (x) => x && ((x.text || "").trim() || (x.photos || []).length || x.level);
  const core = preN ? areas.filter((a) => a.core) : areas;
  const discover = preN ? areas.filter((a) => !a.core) : [];
  const enrichShown = enrich.filter((e) => has(ey.enrich?.[e.id]));
  const playShown = PLAY_WAYS.filter((p) => (ey.play?.[p.id] || "").trim());
  const careShown = CARE.filter((p) => (ey.care?.[p.id] || "").trim());
  const skillAreas = ["atl", "sel", "life"].filter((a) => (c.skills || []).some((k) => k.area === a));
  let n = 0;

  if (eyShortFormat(report.school_year, report.term)) {
    const filled = (x) => x && (x.level || (x.text || "").trim());
    const rowsAreas = areas.filter((a) => filled(ey.areas?.[a.id]));
    const rowsEnrich = enrich.filter((e) => filled(ey.enrich?.[e.id]));
    // Specialist rows sit two to a line, so their level goes beside the title and the
    // comment gets the full column width (keeps the card to two A4 pages, Myri 15 Dec 2026).
    const specRow = (key, title, level, text) => (
      <div key={key} className="bs-ey-keep bs-ey-row" style={{ padding: "8px 0", borderTop: `1px solid ${COLORS.line}` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
          <div style={{ fontFamily: serif, fontWeight: 500, fontSize: 16 }}>{title}</div>
          <LevelMark level={level} lang={lang} />
        </div>
        {(text || "").trim() && <div className="bs-ey-rowtext" style={{ fontSize: 12.5, lineHeight: 1.5, color: COLORS.ink, marginTop: 4 }}>{text}</div>}
      </div>
    );
    const row = (key, num, title, sub, level, text) => (
      <div key={key} className="bs-ey-keep bs-ey-row" style={{ display: "grid", gridTemplateColumns: num ? "30px minmax(0, 1fr) auto" : "minmax(0, 1fr) auto", gap: "0 12px", alignItems: "center", padding: "10px 0", borderTop: `1px solid ${COLORS.line}` }}>
        {num && <div style={{ fontFamily: serif, fontSize: 18, color: "#C9A9AE", lineHeight: 1 }}>{num}</div>}
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: serif, fontWeight: 500, fontSize: 16 }}>{title}</div>
          {sub && <div className="bs-ey-sub" style={{ fontSize: 12, lineHeight: 1.45, color: "#5A4447", marginTop: 2 }}>{sub}</div>}
          {(text || "").trim() && <div className="bs-ey-rowtext" style={{ fontSize: 12.5, lineHeight: 1.5, color: COLORS.ink, marginTop: 4 }}>{text}</div>}
        </div>
        <LevelMark level={level} lang={lang} />
      </div>
    );
    return (
      <div className="bs-ey">
        <style>{DOC_CSS}</style>
        <div className="bs-ey-paper bs-ey-short" style={{ border: `1px solid ${COLORS.line}`, borderRadius: 6, padding: "26px 28px 22px", background: "#fff", display: "flex", flexDirection: "column", gap: 18 }}>
          <Letterhead report={report} lang={lang} logoUrl={logoUrl} urls={urls} intro={w.introShort} />

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "9px 14px", background: COLORS.bg, borderRadius: 10, fontSize: 11, color: "#3D2A2D" }}>
            <span>{w.key}</span>
            <span style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>{EY_LEVELS.map((l) => <LevelMark key={l.id} level={l.id} lang={lang} />)}</span>
          </div>

          {rowsAreas.length > 0 && (
            <section>
              <h3 className="bs-ey-h" style={{ marginBottom: 4 }}>{w.areasTitle}</h3>
              {rowsAreas.map((a, i) => row(a.id, String(i + 1).padStart(2, "0"), L(a), lang === "fr" ? a.canFr : a.canEn, ey.areas[a.id].level, ey.areas[a.id].text))}
            </section>
          )}

          {rowsEnrich.length > 0 && (
            <section className="bs-ey-keep">
              <h3 className="bs-ey-h" style={{ marginBottom: 4 }}>{preN ? w.enrichment : w.specials}</h3>
              <SpecKey lang={lang} />
              {/* Subjects with a comment two to a line; level-only subjects three to a line below them. */}
              {rowsEnrich.some((e) => (ey.enrich[e.id].text || "").trim()) && (
                <div className="bs-ey-grid2" style={{ gap: "0 22px" }}>
                  {rowsEnrich.filter((e) => (ey.enrich[e.id].text || "").trim()).map((e) => specRow(e.id, L(e), ey.enrich[e.id].level, ey.enrich[e.id].text))}
                </div>
              )}
              {rowsEnrich.some((e) => !(ey.enrich[e.id].text || "").trim()) && (
                <div className="bs-ey-grid3" style={{ gap: "0 22px" }}>
                  {rowsEnrich.filter((e) => !(ey.enrich[e.id].text || "").trim()).map((e) => specRow(e.id, L(e), ey.enrich[e.id].level, null))}
                </div>
              )}
            </section>
          )}

          {(ey.moments || []).length > 0 && (
            <section className="bs-ey-keep" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <h3 className="bs-ey-h">{w.moments}</h3>
              <div className={ey.moments.length === 1 ? undefined : ey.moments.length === 2 ? "bs-ey-grid2" : "bs-ey-grid3"} style={ey.moments.length === 1 ? { maxWidth: 320 } : undefined}>
                {ey.moments.map((p) => (urls[p.path] ? <img key={p.path} className="bs-ey-ph" src={urls[p.path]} alt="" /> : <div key={p.path} className="bs-ey-ph" />))}
              </div>
            </section>
          )}

          {!preN && skillAreas.length > 0 && (
            <section className="bs-ey-keep" style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 12, borderTop: `1px solid ${COLORS.line}` }}>
              <h3 className="bs-ey-h">{w.skills}</h3>
              <div className="bs-ey-grid3">
                {skillAreas.map((a) => (
                  <div key={a} style={{ background: COLORS.bg, borderRadius: 10, padding: "11px 13px", display: "flex", flexDirection: "column", gap: 6 }}>
                    <div className="bs-ey-label">{w.skillAreas[a]}</div>
                    {c.skills.filter((k) => k.area === a).map((k) => (
                      <div key={`${a}:${k.en}`} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, lineHeight: 1.35 }}>
                        <span>{lang === "fr" ? k.fr : k.en}</span>
                        <span style={{ fontWeight: 600, color: "#5A4447", whiteSpace: "nowrap" }}>{w.ratings[k.rating]}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </section>
          )}

          {(ey.note || "").trim() && (
            <section className="bs-ey-keep" style={{ background: COLORS.tint, borderRadius: 12, padding: "14px 16px" }}>
              <h3 className="bs-ey-h" style={{ fontSize: 17, marginBottom: 6 }}>{w.note}</h3>
              <p className="bs-ey-text">{ey.note}</p>
            </section>
          )}

          <div className="bs-ey-keep" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 36, marginTop: 14, paddingTop: SIGNATURE_SPACE, fontSize: 11, color: "#5A4447" }}>
            <div><SignatureOnLine src={signature} /><div style={{ borderTop: `1px solid ${COLORS.ink}`, paddingTop: 3 }}>{w.sigPrincipal}</div></div>
            <div><div style={{ borderTop: `1px solid ${COLORS.ink}`, paddingTop: 3 }}>{w.sigParent}</div></div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <TriLine h={3} />
            <div style={{ fontSize: 10, color: COLORS.muted }}>{w.footer}</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bs-ey">
      <style>{DOC_CSS}</style>
      <div className="bs-ey-paper" style={{ border: `1px solid ${COLORS.line}`, borderRadius: 6, padding: "26px 28px 22px", background: "#fff", display: "flex", flexDirection: "column", gap: 18 }}>

        <Letterhead report={report} lang={lang} logoUrl={logoUrl} urls={urls} intro={w.intro} />

        {preN && (ey.settling || "").trim() && (
          <section className="bs-ey-keep" style={{ background: COLORS.bg, borderRadius: 12, padding: "14px 16px" }}>
            <h3 className="bs-ey-h" style={{ fontSize: 18, marginBottom: 6 }}>{w.settling}</h3>
            <p className="bs-ey-text">{ey.settling}</p>
          </section>
        )}

        {!preN && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "9px 14px", background: COLORS.bg, borderRadius: 10, fontSize: 11, color: "#3D2A2D" }}>
            <span>{w.key}</span>
            <span style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>{EY_LEVELS.map((l) => <LevelMark key={l.id} level={l.id} lang={lang} />)}</span>
          </div>
        )}

        {/* Areas of development */}
        {core.filter((a) => has(ey.areas?.[a.id])).map((a) => {
          const x = ey.areas[a.id];
          n += 1;
          return (
            <section key={a.id} className="bs-ey-keep" style={{ display: "grid", gridTemplateColumns: "34px minmax(0, 1fr)", gap: "0 12px", paddingTop: 12, borderTop: `1px solid ${COLORS.line}` }}>
              <div style={{ fontFamily: serif, fontSize: 21, color: "#C9A9AE", lineHeight: 1 }}>{String(n).padStart(2, "0")}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
                  <h3 style={{ fontFamily: serif, fontWeight: 500, fontSize: 18 }}>{L(a)}</h3>
                  {!preN && <LevelMark level={x.level} lang={lang} />}
                </div>
                {(x.text || "").trim() && <p className="bs-ey-text">{x.text}</p>}
                <Photos list={x.photos} urls={urls} />
              </div>
            </section>
          );
        })}

        {preN && discover.some((a) => has(ey.areas?.[a.id])) && (
          <section style={{ display: "flex", flexDirection: "column", gap: 12, paddingTop: 12, borderTop: `1px solid ${COLORS.line}` }}>
            <h3 className="bs-ey-h">{w.discovering}</h3>
            <div className="bs-ey-grid2" style={{ gap: "16px 18px" }}>
              {discover.filter((a) => has(ey.areas?.[a.id])).map((a) => (
                <div key={a.id} className="bs-ey-keep" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <Photos list={ey.areas[a.id].photos} urls={urls} single />
                  <div style={{ fontFamily: serif, fontSize: 16, fontWeight: 500 }}>{L(a)}</div>
                  {(ey.areas[a.id].text || "").trim() && <p className="bs-ey-text" style={{ fontSize: 12.5 }}>{ey.areas[a.id].text}</p>}
                </div>
              ))}
            </div>
          </section>
        )}

        {preN && playShown.length > 0 && (
          <section className="bs-ey-keep" style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 12, borderTop: `1px solid ${COLORS.line}` }}>
            <h3 className="bs-ey-h">{w.play}</h3>
            <div className="bs-ey-grid3">
              {playShown.map((p) => (
                <div key={p.id} style={{ background: COLORS.bg, borderRadius: 10, padding: "11px 13px" }}>
                  <div className="bs-ey-label" style={{ marginBottom: 5 }}>{L(p)}</div>
                  <p className="bs-ey-text" style={{ fontSize: 12.5 }}>{ey.play[p.id]}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {preN && careShown.length > 0 && (
          <section className="bs-ey-keep" style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 12, borderTop: `1px solid ${COLORS.line}` }}>
            <h3 className="bs-ey-h">{w.care}</h3>
            <div className="bs-ey-grid2" style={{ gap: "6px 22px" }}>
              {careShown.map((p) => (
                <p key={p.id} className="bs-ey-text" style={{ fontSize: 12.5 }}><strong style={{ fontWeight: 600, color: COLORS.ink }}>{L(p)}.</strong> {ey.care[p.id]}</p>
              ))}
            </div>
          </section>
        )}

        {/* Enrichment / specialist subjects */}
        {enrichShown.length > 0 && (
          <section style={{ display: "flex", flexDirection: "column", gap: 12, paddingTop: 12, borderTop: `1px solid ${COLORS.line}` }}>
            <h3 className="bs-ey-h">{preN ? w.enrichment : w.specials}</h3>
            <SpecKey lang={lang} />
            <div className="bs-ey-grid2" style={{ gap: "16px 18px" }}>
              {enrichShown.map((e) => {
                const x = ey.enrich[e.id];
                return (
                  <div key={e.id} className="bs-ey-keep" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <Photos list={x.photos} urls={urls} single />
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                      <span style={{ fontFamily: serif, fontSize: 16, fontWeight: 500 }}>{L(e)}</span>
                      {x.level ? <LevelMark level={x.level} lang={lang} /> : x.teacher && <span style={{ fontSize: 11, color: "#5A4447" }}>{x.teacher}</span>}
                    </div>
                    {/* one overall level only (4 Dec 2026) */ [].map((sx) => (
                      <div key={sx.en} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, lineHeight: 1.35 }}>
                        <span>{lang === "fr" ? sx.fr : sx.en}</span>
                        <LevelMark level={sx.level} lang={lang} />
                      </div>
                    ))}
                    {(x.text || "").trim() && <p className="bs-ey-text" style={{ fontSize: 12.5 }}>{x.text}</p>}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* PreK / Kindergarten: ATL · SEL · Life skills */}
        {!preN && skillAreas.length > 0 && (
          <section className="bs-ey-keep" style={{ display: "flex", flexDirection: "column", gap: 10, paddingTop: 12, borderTop: `1px solid ${COLORS.line}` }}>
            <h3 className="bs-ey-h">{w.skills}</h3>
            <div className="bs-ey-grid3">
              {skillAreas.map((a) => (
                <div key={a} style={{ background: COLORS.bg, borderRadius: 10, padding: "11px 13px", display: "flex", flexDirection: "column", gap: 6 }}>
                  <div className="bs-ey-label">{w.skillAreas[a]}</div>
                  {c.skills.filter((k) => k.area === a).map((k) => (
                    <div key={`${a}:${k.en}`} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, lineHeight: 1.35 }}>
                      <span>{lang === "fr" ? k.fr : k.en}</span>
                      <span style={{ fontWeight: 600, color: "#5A4447", whiteSpace: "nowrap" }}>{w.ratings[k.rating]}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </section>
        )}

        {(lines(ey.next).length > 0 || lines(ey.home).length > 0) && (
          <div className="bs-ey-grid2 bs-ey-keep" style={{ gap: 14 }}>
            {lines(ey.next).length > 0 && (
              <section style={{ border: `1px solid ${COLORS.line}`, borderRadius: 12, padding: "13px 15px" }}>
                <h3 className="bs-ey-h" style={{ fontSize: 17, marginBottom: 6 }}>{w.next}</h3>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.6 }}>{lines(ey.next).map((l, i) => <li key={i}>{l}</li>)}</ul>
              </section>
            )}
            {lines(ey.home).length > 0 && (
              <section style={{ background: COLORS.bg, borderRadius: 12, padding: "13px 15px" }}>
                <h3 className="bs-ey-h" style={{ fontSize: 17, marginBottom: 6 }}>{w.home}</h3>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, lineHeight: 1.6 }}>{lines(ey.home).map((l, i) => <li key={i}>{l}</li>)}</ul>
              </section>
            )}
          </div>
        )}

        {(ey.note || "").trim() && (
          <section className="bs-ey-keep" style={{ background: COLORS.tint, borderRadius: 12, padding: "14px 16px" }}>
            <h3 className="bs-ey-h" style={{ fontSize: 17, marginBottom: 6 }}>{w.note}</h3>
            <p className="bs-ey-text">{ey.note}</p>
          </section>
        )}

        <div className="bs-ey-keep" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 36, marginTop: 14, paddingTop: SIGNATURE_SPACE, fontSize: 11, color: "#5A4447" }}>
          <div><SignatureOnLine src={signature} /><div style={{ borderTop: `1px solid ${COLORS.ink}`, paddingTop: 3 }}>{w.sigPrincipal}</div></div>
          <div><div style={{ borderTop: `1px solid ${COLORS.ink}`, paddingTop: 3 }}>{w.sigParent}</div></div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <TriLine h={3} />
          <div style={{ fontSize: 10, color: COLORS.muted }}>{w.footer}</div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Where the teacher writes it (staff screen, English only)
// ---------------------------------------------------------------------------

function portfolioPhotos(data, hubId, period) {
  const out = [];
  (data?.portfolio || [])
    .filter((p) => p.studentId === hubId)
    .filter((p) => !period?.start || !period?.end || (p.date >= period.start && p.date <= period.end))
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    .forEach((p) => (p.files || []).forEach((f) => {
      if ((f.type || "").startsWith("image/")) out.push({ path: f.path, caption: (p.note || "").slice(0, 90), area: p.eyArea || null });
    }));
  return out;
}

function PhotoChooser({ areaId, options, chosen, urls, onChange, onUploaded, max = MAX_AREA_PHOTOS, noCaption = false }) {
  const [open, setOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [upErr, setUpErr] = useState("");
  const fileRef = useRef(null);
  // A new photo straight from the phone or computer (4 Dec 2026, Myri).
  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!(file.type || "").startsWith("image/")) { setUpErr("Please choose a photo."); return; }
    if (chosen.length >= max) { setUpErr(`Up to ${max} photos here. Remove one first.`); return; }
    setUploading(true); setUpErr("");
    try {
      const meta = await uploadAttachment(await shrinkImage(file, 1600), "portfolio");
      const photo = { path: meta.path, caption: "", area: areaId };
      if (onUploaded) onUploaded(photo);
      onChange([...chosen, { path: photo.path, caption: "" }]);
    } catch {
      setUpErr("Upload failed. Please check your connection and try again.");
    }
    setUploading(false);
  }
  const tagged = options.filter((o) => o.area === areaId);
  const others = options.filter((o) => o.area !== areaId);
  const toggle = (o) => {
    const on = chosen.some((p) => p.path === o.path);
    if (!on && chosen.length >= max) return;
    onChange(on ? chosen.filter((p) => p.path !== o.path) : [...chosen, { path: o.path, caption: o.caption }]);
  };
  const grid = (list) => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(84px, 1fr))", gap: 6 }}>
      {list.map((o) => {
        const on = chosen.some((p) => p.path === o.path);
        return (
          <button key={o.path} type="button" onClick={() => toggle(o)} aria-pressed={on} aria-label={o.caption || "Portfolio photo"}
            style={{ padding: 0, border: `3px solid ${on ? COLORS.brand : "transparent"}`, borderRadius: 8, background: COLORS.neutralBg, cursor: "pointer", overflow: "hidden", aspectRatio: "1 / 1" }}>
            {urls[o.path] && <img src={urls[o.path]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
          </button>
        );
      })}
    </div>
  );
  return (
    <div style={{ marginTop: 8 }}>
      {chosen.map((p, i) => (
        <div key={p.path} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 6 }}>
          <div style={{ width: 52, height: 40, borderRadius: 6, overflow: "hidden", background: COLORS.neutralBg, flexShrink: 0 }}>
            {urls[p.path] && <img src={urls[p.path]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
          </div>
          {!noCaption && <input aria-label="Photo caption" value={p.caption || ""} placeholder="Caption"
            onChange={(e) => onChange(chosen.map((x, j) => (j === i ? { ...x, caption: e.target.value } : x)), true)}
            onBlur={() => onChange(chosen)}
            style={{ ...input, minHeight: 36, padding: "6px 10px", fontSize: 13 }} />}
          {noCaption && <span style={{ flex: 1 }} />}
          <button type="button" onClick={() => onChange(chosen.filter((x) => x.path !== p.path))} style={{ ...ghostBtn, minHeight: 36, padding: "6px 10px" }}>Remove</button>
        </div>
      ))}
      <button type="button" onClick={() => setOpen((o) => !o)} style={{ ...ghostBtn, minHeight: 36, padding: "6px 12px", fontSize: 13 }}>
        {open ? "Done" : `Choose photos (${chosen.length}/${max})`}
      </button>
      <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading || chosen.length >= max}
        style={{ ...ghostBtn, minHeight: 36, padding: "6px 12px", fontSize: 13, marginLeft: 6 }}>
        {uploading ? "Uploading…" : "+ Add a new photo"}
      </button>
      <input ref={fileRef} type="file" accept="image/*" onChange={upload} style={{ display: "none" }} />
      {upErr && <p style={{ margin: "6px 0 0", fontSize: 12, color: COLORS.bad }}>{upErr}</p>}
      {open && (
        <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 8 }}>
          {options.length === 0 && <p style={{ margin: 0, fontSize: 13, color: COLORS.muted }}>No portfolio photos for this child this term yet. Use "+ Add a new photo".</p>}
          {tagged.length > 0 && <><p style={{ margin: 0, fontSize: 12, color: COLORS.muted }}>Tagged for this area</p>{grid(tagged)}</>}
          {others.length > 0 && <><p style={{ margin: 0, fontSize: 12, color: COLORS.muted }}>{tagged.length ? "Other photos this term" : "Photos this term"}</p>{grid(others)}</>}
        </div>
      )}
    </div>
  );
}

const box = { border: `1px solid ${COLORS.line}`, borderRadius: 12, padding: 14, marginBottom: 10, background: "#fff" };
const lab = { display: "block", fontSize: 14, fontWeight: 600, marginBottom: 6 };
const hint = { margin: "0 0 6px", fontSize: 12, color: COLORS.muted };
const ta = (rows = 3) => ({ ...input, resize: "vertical", lineHeight: 1.5, minHeight: rows * 22 });

export function EarlyYearsEditor({ report, data, onSave }) {
  const grade = report.grade;
  const preN = grade === "Pre-N";
  const [ey, setEy] = useState(() => report.content?.ey || {});
  useEffect(() => { setEy(report.content?.ey || {}); }, [report.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // This child's observations this term (Assessment → Early years).
  const [obs, setObs] = useState([]);
  useEffect(() => {
    let alive = true;
    supabase.from("ey_observations").select("id, area, note, level, photo, observed_on, created_by_name")
      .eq("student_id", report.student_id).eq("term", report.term).eq("school_year", report.school_year)
      .order("observed_on", { ascending: false })
      .then(({ data: d, error }) => { if (alive && !error) setObs(d || []); });
    return () => { alive = false; };
  }, [report.student_id, report.term, report.school_year]);

  // Photos uploaded straight on the report card, plus the ones already on it.
  const [uploaded, setUploaded] = useState([]);
  useEffect(() => { setUploaded([]); }, [report.id]);
  const options = useMemo(() => {
    const fromObs = obs.filter((o) => o.photo?.path).map((o) => ({ path: o.photo.path, caption: (o.note || "").slice(0, 90), area: o.area }));
    const seen = new Set(fromObs.map((o) => o.path));
    return [...uploaded, ...fromObs.filter((p) => !uploaded.some((u) => u.path === p.path)), ...portfolioPhotos(data, report.hub_student_id, report.content?.period).filter((p) => !seen.has(p.path) && !uploaded.some((u) => u.path === p.path))];
  }, [obs, uploaded, data?.portfolio, report.hub_student_id, report.content?.period]); // eslint-disable-line react-hooks/exhaustive-deps
  const onChosen = [
    ...Object.values(ey.areas || {}).flatMap((a) => a.photos || []),
    ...Object.values(ey.enrich || {}).flatMap((a) => a.photos || []),
    ...(ey.moments || [])
  ].map((p) => p.path);
  const urls = usePhotoUrls([...options.map((o) => o.path), ...onChosen]);
  const addUploaded = (p) => setUploaded((list) => [p, ...list]);

  const short = eyShortFormat(report.school_year, report.term);
  const [aiText, setAiText] = useState("");
  const [busy, setBusy] = useState(false);
  const [draftErr, setDraftErr] = useState("");
  useEffect(() => { setAiText(""); setDraftErr(""); }, [report.id]);

  // AI starter draft for the teacher's note, from the levels on this report.
  // No name goes to the AI: the child is "STUDENT" and the first name is put back after.
  async function draft() {
    if (busy) return;
    if ((ey.note || "").trim() && !window.confirm("Your words stay at the start, exactly as you wrote them, and the draft continues from them. Go ahead?")) return;
    const first = firstName(report.content?.student?.name) || "Your child";
    const lv = (id) => { const l = EY_LEVELS.concat(EY_STATUS, SPEC_LEVELS).find((x) => x.id === id); return l ? l.en : null; };
    const facts = [];
    eyAreas(grade).forEach((a) => { const l = lv(part("areas", a.id).level); if (l) facts.push(`${a.en} (${a.canEn.replace(/^I can /, "can ")}): ${l}`); });
    eyEnrichment(grade).forEach((e) => { const l = lv(part("enrich", e.id).level); if (l) facts.push(`${e.en}: ${l}`); });
    const rated = (report.content?.skills || []).filter((k) => k.rating);
    if (rated.length) {
      facts.push("Approaches to learning, social-emotional and life skills:");
      rated.forEach((k) => facts.push(`- ${k.en}: ${k.rating}`));
    }
    if (!facts.length) { setDraftErr("Click the levels first: the draft is based on them."); return; }
    setBusy(true); setDraftErr("");
    try {
      const notes = (ey.note || "").split(first).join("STUDENT");
      const { data: res, error } = await supabase.functions.invoke("suggest-comment", {
        body: { kind: "general", grade, term: report.term, subject: null, facts: `Levels this term (Beginning, Growing, Secure):\n${facts.join("\n")}`, current: notes, continueFrom: true }
      });
      if (error || res?.error || !res?.draft) throw new Error(res?.error || error?.message || "No draft came back.");
      const text = res.draft.replace(/STUDENT/g, first);
      setAiText(text);
      setLocal({ ...ey, note: text });
    } catch (e) {
      setDraftErr("Couldn't make a draft. " + (e?.message || ""));
    }
    setBusy(false);
  }

  // Everything typed saves by itself about a second after you stop (4 Dec 2026),
  // except an AI starter draft nobody has changed yet.
  const lastSaved = useRef(JSON.stringify(report.content?.ey || {}));
  useEffect(() => { lastSaved.current = JSON.stringify(report.content?.ey || {}); }, [report.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [saveState, setSaveState] = useState(null);
  const save = (next) => {
    const before = JSON.parse(lastSaved.current || "{}");
    eyEnrichment(grade).forEach((e) => {
      const was = ((before.enrich || {})[e.id] || {}).text || "";
      const now = ((next.enrich || {})[e.id] || {}).text || "";
      if (now.trim() !== was.trim()) {
        supabase.from("gb_subject_comments").upsert(
          { student_id: report.student_id, school_year: report.school_year, term: report.term, subject: e.subject, comment: now.trim() || null },
          { onConflict: "student_id,school_year,term,subject" }
        ).then(() => {});
      }
    });
    // The teacher's note is also the general comment in Assessment: keep both the same (8 Dec 2026).
    if ((next.note || "").trim() !== (before.note || "").trim()) {
      supabase.from("gb_term_notes").upsert(
        { student_id: report.student_id, school_year: report.school_year, term: report.term, note: (next.note || "").trim() || null },
        { onConflict: "student_id,school_year,term" }
      ).then(() => {});
    }
    setEy(next);
    lastSaved.current = JSON.stringify(next);
    setSaveState("saving");
    Promise.resolve(onSave({ ey: next })).then((ok) => setSaveState(ok === false ? "error" : "saved"));
  };
  const setLocal = (next) => setEy(next);
  useAutosaveValue(ey, JSON.stringify(ey) !== lastSaved.current, () => save(ey));
  const part = (group, id) => (ey[group] || {})[id] || {};
  const withPart = (group, id, patch) => ({ ...ey, [group]: { ...(ey[group] || {}), [id]: { ...part(group, id), ...patch } } });
  const textArea = (value, onChange, onBlur, rows, placeholder) => (
    <textarea rows={rows} value={value || ""} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} style={ta(rows)} />
  );

  const areaBlock = (a, group, withLevel, withTeacher) => {
    const x = part(group, a.id);
    const mine = obs.filter((o) => o.area === a.id);
    const lastLevel = mine.find((o) => o.level)?.level;
    return (
      <div key={a.id} style={box}>
        <span style={lab}>{a.en}</span>
        {mine.length > 0 && (
          <details style={{ marginBottom: 8, background: COLORS.bg, borderRadius: 10, padding: "8px 10px" }}>
            <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600, color: "#5A4447" }}>
              {mine.length} observation{mine.length > 1 ? "s" : ""} this term{withLevel && lastLevel ? ` · latest level: ${EY_LEVELS.find((l) => l.id === lastLevel)?.en}` : ""}
            </summary>
            {mine.map((o) => (
              <p key={o.id} style={{ margin: "6px 0 0", fontSize: 13, lineHeight: 1.45 }}>
                <span style={{ color: COLORS.muted }}>{o.observed_on}{o.level && withLevel ? ` · ${EY_LEVELS.find((l) => l.id === o.level)?.en}` : ""} · </span>{o.note || "(photo)"}
              </p>
            ))}
          </details>
        )}
        {withLevel && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
            {EY_LEVELS.concat(EY_STATUS).map((l) => (
              <button key={l.id} type="button" onClick={() => save(withPart(group, a.id, { level: x.level === l.id ? null : l.id }))} style={x.level === l.id ? chipOn : chip}>{l.en}</button>
            ))}
          </div>
        )}
        {withTeacher && (
          <input aria-label={`${a.en} teacher`} placeholder="Teacher's name (optional), e.g. Mr Jonathan" value={x.teacher || ""}
            onChange={(e) => setLocal(withPart(group, a.id, { teacher: e.target.value }))} onBlur={() => save(ey)}
            style={{ ...input, marginBottom: 8, minHeight: 38, fontSize: 14 }} />
        )}
        {textArea(x.text, (v) => setLocal(withPart(group, a.id, { text: v })), () => save(ey), 3, "What did you notice this term?")}
        <PhotoChooser areaId={a.id} options={options} chosen={x.photos || []} urls={urls} onUploaded={addUploaded}
          onChange={(photos, typing) => (typing ? setLocal(withPart(group, a.id, { photos })) : save(withPart(group, a.id, { photos })))} />
      </div>
    );
  };

  if (short) {
    const levelChips = (group, a) => {
      const x = part(group, a.id);
      // Specialist subjects: Emerging / Developing / Meeting / Exceeding, like every class (4 Dec 2026).
      const scale = group === "enrich" ? SPEC_LEVELS : EY_LEVELS;
      return (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {scale.concat(EY_STATUS).map((l) => (
            <button key={l.id} type="button" onClick={() => save(withPart(group, a.id, { level: x.level === l.id ? null : l.id }))} style={x.level === l.id ? chipOn : chip}>{l.en}</button>
          ))}
        </div>
      );
    };
    const areaRow = (a, group, sub) => {
      const mine = obs.filter((o) => o.area === a.id);
      return (
        <div key={a.id} style={box}>
          <span style={lab}>{a.en}</span>
          {sub && <p style={hint}>{sub}</p>}
          {mine.length > 0 && (
            <details style={{ marginBottom: 8, background: COLORS.bg, borderRadius: 10, padding: "8px 10px" }}>
              <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600, color: "#5A4447" }}>{mine.length} observation{mine.length > 1 ? "s" : ""} this term</summary>
              {mine.map((o) => <p key={o.id} style={{ margin: "6px 0 0", fontSize: 13, lineHeight: 1.45 }}><span style={{ color: COLORS.muted }}>{o.observed_on} · </span>{o.note || "(photo)"}</p>)}
            </details>
          )}
          {levelChips(group, a)}
          <div style={{ marginTop: 8 }}>
            {textArea(part(group, a.id).text, (v) => setLocal(withPart(group, a.id, { text: v })), () => save(ey), 2, "Comment (optional)")}
          </div>
        </div>
      );
    };
    const missing = eyAreas(grade).filter((a) => !part("areas", a.id).level).length;
    const unchangedDraft = aiText && (ey.note || "").trim() === aiText.trim();
    return (
      <div style={{ background: COLORS.surface2, borderRadius: 14, padding: 14, marginBottom: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
          <p style={{ margin: "0 0 4px", fontSize: 16, fontWeight: 600 }}>Term 1 short report</p>
          <SaveState state={saveState} />
        </div>
        <p style={hint}>
          Click a level for each area: Beginning, Growing or Secure (or NYA / IE). You can add a short comment under any area or subject (optional).
          Then pick 1 to 3 photos and write the short note at the end. Everything saves by itself as you go.
        </p>

        <p style={{ margin: "14px 0 8px", fontSize: 13, fontWeight: 600, color: COLORS.muted, textTransform: "uppercase", letterSpacing: ".06em" }}>
          Areas of development{missing ? ` · ${missing} still to do` : " · done"}
        </p>
        {eyAreas(grade).map((a) => areaRow(a, "areas", a.canEn))}

        <p style={{ margin: "14px 0 8px", fontSize: 13, fontWeight: 600, color: COLORS.muted, textTransform: "uppercase", letterSpacing: ".06em" }}>{preN ? "Enrichment" : "Specialist subjects"}</p>
        <p style={hint}>Levels given by specialist teachers appear here automatically when you refresh. Leave a subject empty if the child doesn't take it.</p>
        {eyEnrichment(grade).map((e) => areaRow(e, "enrich", null))}

        {!preN && <p style={hint}>Approaches to learning, SEL and Life skills come from the ratings in Assessment.</p>}

        <div style={box}>
          <span style={lab}>Moments from my term · photos</span>
          <p style={hint}>Pick at least 1 photo, up to 3, from this child's portfolio and observations. No captions needed. Avoid photos where other children's faces can be recognized.</p>
          {(ey.moments || []).length === 0 && <p style={{ margin: "0 0 4px", fontSize: 12, color: COLORS.warn }}>No photo chosen yet.</p>}
          <PhotoChooser areaId="__moments__" options={options} chosen={ey.moments || []} urls={urls} max={3} noCaption onUploaded={addUploaded}
            onChange={(photos) => save({ ...ey, moments: photos })} />
        </div>

        <div style={box}>
          <span style={lab}>A note from the teacher</span>
          <p style={hint}>2 to 3 sentences: one strength and one next step. Click a level for every area first, so the draft is based on them.</p>
          <textarea rows={4} value={ey.note || ""} onChange={(e) => setLocal({ ...ey, note: e.target.value })}
            onBlur={() => save(ey)} style={ta(4)} />
          <SaveState state={saveState} />
          {unchangedDraft && (
            <p style={{ margin: "6px 0 0", fontSize: 12, color: COLORS.warn }}>
              Starter draft (saved): read it and change it so it sounds like this child.
            </p>
          )}
          <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={draft} disabled={busy}
              style={{ background: "none", border: "none", padding: 0, color: COLORS.brand, fontSize: 13, cursor: busy ? "default" : "pointer", fontFamily: "inherit" }}>
              {busy ? "Writing a draft…" : "Suggest a starter draft"}
            </button>
            {draftErr && <span style={{ fontSize: 12, color: COLORS.bad }}>{draftErr}</span>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ background: COLORS.surface2, borderRadius: 14, padding: 14, marginBottom: 14 }}>
      <p style={{ margin: "0 0 4px", fontSize: 16, fontWeight: 600 }}>Write the report</p>
      <p style={hint}>
        Everything saves when you leave a box. Empty parts don't appear on the report.
        {preN ? " Pre-Nursery has no levels: describe what you see." : " Choose a level for each area: Beginning, Growing or Secure."}
        {" "}Pick up to {MAX_AREA_PHOTOS} portfolio photos per area; avoid photos where other children's faces can be recognised.
      </p>

      {preN && (
        <div style={box}>
          <span style={lab}>Settling in</span>
          <p style={hint}>How the child separates, feels safe and finds comfort.</p>
          {textArea(ey.settling, (v) => setLocal({ ...ey, settling: v }), () => save(ey), 3)}
        </div>
      )}

      <p style={{ margin: "14px 0 8px", fontSize: 13, fontWeight: 600, color: COLORS.muted, textTransform: "uppercase", letterSpacing: ".06em" }}>Areas of development</p>
      {eyAreas(grade).map((a) => areaBlock(a, "areas", !preN, false))}

      <p style={{ margin: "14px 0 8px", fontSize: 13, fontWeight: 600, color: COLORS.muted, textTransform: "uppercase", letterSpacing: ".06em" }}>{preN ? "Enrichment" : "Specialist subjects"}</p>
      <p style={hint}>Comments written by specialist teachers in the Gradebook appear here automatically when you refresh.</p>
      {eyEnrichment(grade).map((e) => areaBlock(e, "enrich", false, true))}

      {preN && (
        <>
          <p style={{ margin: "14px 0 8px", fontSize: 13, fontWeight: 600, color: COLORS.muted, textTransform: "uppercase", letterSpacing: ".06em" }}>How I play and learn</p>
          {PLAY_WAYS.map((p) => (
            <div key={p.id} style={box}>
              <span style={lab}>{p.en}</span>
              {textArea((ey.play || {})[p.id], (v) => setLocal({ ...ey, play: { ...(ey.play || {}), [p.id]: v } }), () => save(ey), 2)}
            </div>
          ))}
          <p style={{ margin: "14px 0 8px", fontSize: 13, fontWeight: 600, color: COLORS.muted, textTransform: "uppercase", letterSpacing: ".06em" }}>Care and routines</p>
          {CARE.map((p) => (
            <div key={p.id} style={box}>
              <span style={lab}>{p.en}</span>
              {textArea((ey.care || {})[p.id], (v) => setLocal({ ...ey, care: { ...(ey.care || {}), [p.id]: v } }), () => save(ey), 2)}
            </div>
          ))}
        </>
      )}
      {!preN && <p style={hint}>Approaches to learning, SEL and Life skills come from the ratings in Assessment.</p>}

      <div style={box}>
        <span style={lab}>What's next for me</span>
        <p style={hint}>One idea per line.</p>
        {textArea(ey.next, (v) => setLocal({ ...ey, next: v }), () => save(ey), 3)}
      </div>
      <div style={box}>
        <span style={lab}>How you can help at home</span>
        <p style={hint}>One idea per line.</p>
        {textArea(ey.home, (v) => setLocal({ ...ey, home: v }), () => save(ey), 3)}
      </div>
      <div style={box}>
        <span style={lab}>A note from the teacher</span>
        {textArea(ey.note, (v) => setLocal({ ...ey, note: v }), () => save(ey), 4)}
      </div>
    </div>
  );
}

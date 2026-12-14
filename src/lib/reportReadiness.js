// What is still missing on a term report card before it can be sent for review or published
// (readiness tracker, 6 Dec 2026). Works on the saved report content, so it matches what
// families will see. Returns a short list of plain-language gaps; empty = complete.
import { eyAreas, eyEnrichment } from "../data/earlyYears";

export function reportGaps(report) {
  const c = report?.content || {};
  if (!report || c.leaving) return [];
  const gaps = [];

  if (c.kind === "early-years") {
    const ey = c.ey || {};
    const areas = eyAreas(c.grade || report.grade);
    const noLevel = areas.filter((a) => !ey.areas?.[a.id]?.level).length;
    if (noLevel) gaps.push(`${noLevel} learning area${noLevel === 1 ? "" : "s"} without a level`);
    const enrich = eyEnrichment(c.grade || report.grade);
    const noSpecial = enrich.filter((e) => !ey.enrich?.[e.id]?.level && !(ey.enrich?.[e.id]?.text || "").trim()).map((e) => e.en || e.subject);
    if (noSpecial.length) gaps.push(`Specialist: ${noSpecial.join(", ")}`);
    if (!(ey.note || c.homeroomNote || "").trim()) gaps.push("Teacher's note");
    return gaps;
  }

  const core = c.core || [];
  if (core.length === 0) gaps.push("No grades from the Gradebook yet");
  const noResult = core.filter((r) => !(r.level || r.letter || r.status || r.percent != null)).map((r) => r.subject);
  if (noResult.length) gaps.push(`No grade: ${noResult.join(", ")}`);
  const noComment = core.filter((r) => !(r.comment || "").trim()).map((r) => r.subject);
  if (noComment.length) gaps.push(`No comment: ${noComment.join(", ")}`);
  if ((c.skills || []).length === 0) gaps.push("ATL, SEL and life skills not rated");
  if (!(c.homeroomNote || "").trim()) gaps.push("Homeroom comment");
  return gaps;
}

export const STATUS_LABEL = {
  draft: { label: "Draft", tone: "warn" },
  ready: { label: "Waiting for review", tone: "info" },
  changes: { label: "Sent back", tone: "bad" },
  final: { label: "Final · not published", tone: "ok" },
  published: { label: "Published", tone: "ok" }
};

// BrightSteps Hub: absence alerts
// Supabase Edge Function "notify-absences".
// Runs every school day at 9:30 (cron job "absence-alerts").
// For every child marked Absent today, it:
//   1. puts a notice in each linked parent's Hub (bell + "My child" screen)
//   2. emails each linked parent through Resend (English first, then French)
// Each child is alerted at most once per day.
// 27 Nov 2026: children suspended for unpaid fees get no absence alert.
// 5 Dec 2026: the register is read from the attendance_marks table (it left the shared school record).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const STORAGE_KEY = "brightsteps-hub-data";
const FROM = "BrightSteps International School <notifications@bischoolci.org>";
const HUB_URL = "https://hub.bischoolci.org";

function formatDates(isoDate: string) {
  const d = new Date(`${isoDate}T12:00:00Z`);
  const en = d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const fr = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return { en, fr };
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

Deno.serve(async (req) => {
  // Only the scheduled job (which knows the secret) may run this.
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) {
    return new Response("Forbidden", { status: 403 });
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const resendKey = Deno.env.get("RESEND_API_KEY");

  // Côte d'Ivoire is on UTC all year, so the UTC date is the school date.
  const today = new Date().toISOString().slice(0, 10);

  // 1. Today's absences from the register table.
  const { data: marks, error: markErr } = await supabase
    .from("attendance_marks").select("student_id").eq("day", today).eq("status", "absent");
  if (markErr) return Response.json({ ok: false, error: markErr.message }, { status: 500 });

  // Children's names still come from the Hub's saved data.
  const { data: row, error: readErr } = await supabase
    .from("app_storage").select("value").eq("key", STORAGE_KEY).eq("shared", true).maybeSingle();
  if (readErr || !row) return Response.json({ ok: false, error: readErr?.message || "Hub data not found" }, { status: 500 });
  const hub = JSON.parse(row.value);

  // Children suspended for unpaid fees are expected to be absent: no alert.
  const { data: susp } = await supabase.from("students").select("legacy_id").not("fee_suspended_on", "is", null);
  const suspended = new Set((susp || []).map((r: any) => String(r.legacy_id)));
  const absentIds = (marks || []).map((m: any) => String(m.student_id)).filter((id) => !suspended.has(id));
  if (absentIds.length === 0) return Response.json({ ok: true, date: today, absent: 0, note: "No absences recorded" });

  // 2. Keep only children not already alerted today (claims them in the same step).
  const { data: claimed, error: claimErr } = await supabase
    .from("absence_notices")
    .upsert(absentIds.map((id) => ({ student_id: id, absence_date: today })), { onConflict: "student_id,absence_date", ignoreDuplicates: true })
    .select("student_id");
  if (claimErr) return Response.json({ ok: false, error: claimErr.message }, { status: 500 });
  const toAlert = (claimed || []).map((r) => r.student_id);
  if (toAlert.length === 0) return Response.json({ ok: true, date: today, absent: absentIds.length, note: "Already alerted" });

  // 3. Find the parent accounts linked to those children.
  const { data: parents, error: pErr } = await supabase
    .from("profiles").select("id, full_name, email, student_ids").eq("role", "parent");
  if (pErr) return Response.json({ ok: false, error: pErr.message }, { status: 500 });

  const students = new Map((hub.students || []).map((s: any) => [s.id, s]));
  const dates = formatDates(today);
  const notices: any[] = [];
  const emails: any[] = [];
  const noParent: string[] = [];

  for (const studentId of toAlert) {
    const s: any = students.get(studentId);
    const childName = (s && (s.firstName || (s.name || "").split(" ")[0])) || "Your child";
    const fullName = (s && s.name) || childName;
    const linked = (parents || []).filter((p) => Array.isArray(p.student_ids) && p.student_ids.map(String).includes(String(studentId)));
    if (linked.length === 0) { noParent.push(fullName); continue; }

    const title = `${childName} was marked absent today`;
    const titleFr = `${childName} a été marqué(e) absent(e) aujourd'hui`;
    const body = `${childName} was marked absent on ${dates.en}. If you have not already let the school know, please send us a message in the Hub or contact the school office.`;
    const bodyFr = `${childName} a été marqué(e) absent(e) le ${dates.fr}. Si vous n'avez pas encore prévenu l'école, merci de nous envoyer un message dans le Hub ou de contacter le secrétariat.`;

    for (const p of linked) {
      notices.push({ user_id: p.id, kind: "absence", student_id: String(studentId), title, title_fr: titleFr, body, body_fr: bodyFr });
      if (p.email) {
        const greetingName = p.full_name ? escapeHtml(p.full_name) : "";
        emails.push({
          from: FROM,
          to: [p.email],
          subject: `Absence: ${childName} – ${today} / Absence : ${childName}`,
          html: `
            <div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#222;max-width:560px">
              <p>Dear ${greetingName || "Parent"},</p>
              <p>${escapeHtml(body)}</p>
              <p><a href="${HUB_URL}">Open BrightSteps Hub</a></p>
              <hr style="border:none;border-top:1px solid #ddd;margin:24px 0">
              <p>Bonjour ${greetingName || "cher parent"},</p>
              <p>${escapeHtml(bodyFr)}</p>
              <p><a href="${HUB_URL}">Ouvrir BrightSteps Hub</a></p>
              <p style="color:#777;font-size:13px;margin-top:24px">BrightSteps International School · Grand-Bassam</p>
            </div>`,
        });
      }
    }
  }

  // 4. Save the in-Hub notices.
  if (notices.length) {
    const { error: nErr } = await supabase.from("notifications").insert(notices);
    if (nErr) console.error("notifications insert failed", nErr);
  }

  // 5. Send the emails (Resend batch endpoint takes up to 100 at a time).
  let emailed = 0;
  const emailErrors: string[] = [];
  if (!resendKey) emailErrors.push("RESEND_API_KEY secret is missing");
  else {
    for (let i = 0; i < emails.length; i += 100) {
      const res = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(emails.slice(i, i + 100)),
      });
      if (res.ok) emailed += emails.slice(i, i + 100).length;
      else emailErrors.push(`${res.status}: ${await res.text()}`);
    }
  }

  return Response.json({
    ok: emailErrors.length === 0,
    date: today,
    childrenAlerted: toAlert.length - noParent.length,
    hubNotices: notices.length,
    emailsSent: emailed,
    childrenWithNoParentAccount: noParent,
    emailErrors,
  });
});

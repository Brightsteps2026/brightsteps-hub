// BrightSteps Hub: canteen payment reminders (Myri, 16 Nov 2026; new design 23 Dec 2026).
// Called every morning by the schedule. The database decides whether today is a reminder day,
// saves the bell notices, and returns one row per parent and child. Each parent gets one email.
// { preview: true, today: "2027-01-04" } returns what would be sent, and sends and saves nothing.
import { createClient } from "npm:@supabase/supabase-js@2";
import { buildEmails } from "./template.js";

const FROM = "BrightSteps International School <notifications@bischoolci.org>";

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) return new Response("Forbidden", { status: 403 });
  const { preview, today } = await req.json().catch(() => ({}));

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // Tries again if the database refuses the first call (seen on 23 Dec 2026: "JWT issued at future").
  // Safe: when the call fails, nothing was saved or sent.
  let data: any = null, error: any = null;
  for (let n = 0; n < 5; n++) {
    ({ data, error } = await supabase.rpc("canteen_payment_reminder", preview ? { p_today: today, p_preview: true } : {}));
    if (!error) break;
    await new Promise((ok) => setTimeout(ok, 2000));
  }
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  const rows = (data || []) as any[];
  if (!rows.length) return Response.json({ ok: true, sent: 0, note: "Not a reminder day, or already sent" });

  const emails = buildEmails(rows).map((e) => ({ from: FROM, to: [e.to], subject: e.subject, html: e.html }));
  if (preview) return Response.json({ ok: true, preview: true, stage: rows[0].stage, rows: rows.length, emails: emails.length, subject: emails[0]?.subject, sample: emails[0]?.html });

  const key = Deno.env.get("RESEND_API_KEY");
  let sent = 0; const errors: string[] = [];
  if (!key) errors.push("RESEND_API_KEY secret is missing");
  else for (let i = 0; i < emails.length; i += 100) {
    const batch = emails.slice(i, i + 100);
    // The key makes Resend ignore a repeat of the same batch, so a retry never sends twice.
    const once = `canteen-${rows[0].for_month}-${rows[0].stage}-${i}`;
    let res!: Response;
    for (let n = 0; n < 3; n++) {
      res = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": once },
        body: JSON.stringify(batch),
      });
      if (res.ok || (res.status < 500 && res.status !== 429)) break;
      await new Promise((ok) => setTimeout(ok, 2000));
    }
    if (res.ok) sent += batch.length; else errors.push(`${res.status}: ${await res.text()}`);
  }
  return Response.json({ ok: errors.length === 0, stage: rows[0].stage, hubNotices: rows.length, emailsSent: sent, errors });
});

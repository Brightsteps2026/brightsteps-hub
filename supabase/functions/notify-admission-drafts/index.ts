// BrightSteps Hub: notify-admission-drafts (10 Dec 2026)
// Emails for applications saved to finish later (see supabase/admission-drafts.sql).
//  * Called by the public Apply page with { token } after "Save and finish later",
//    or with { email } after "Lost your link?". It only sends a link the database has
//    already queued (link_requested_at), to the email saved on that draft, so a call
//    cannot send anything by itself.
//  * Called daily by cron (x-cron-secret = CRON_SECRET): sends any link still waiting,
//    one reminder 3 days after the last save, and deletes unfinished drafts (and their
//    uploaded documents) after 60 days; submitted drafts are removed after 7 days.
// English first, then French, in one email. Deploy with Verify JWT OFF. Uses RESEND_API_KEY.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const HUB = "https://hub.bischoolci.org";
const MAROON = "#5C1220";
const KEEP_DAYS = 60;

type Draft = { id: string; token: string; email: string | null; language: string; data: any; created_at: string; updated_at: string };

function until(d: Draft, l: "en" | "fr") {
  const end = new Date(new Date(d.created_at).getTime() + KEEP_DAYS * 86400000);
  return end.toLocaleDateString(l === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Abidjan" });
}

function email(d: Draft, kind: "link" | "reminder") {
  const child = String(d.data?.child_first_name || "").trim();
  const parent = String(d.data?.parent1_name || "").trim();
  const url = `${HUB}/apply?resume=${d.token}&lang=${d.language === "fr" ? "fr" : "en"}`;
  const btn = (label: string) => `<p style="margin:22px 0"><a href="${url}" style="display:inline-block;background:${MAROON};color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font:600 13px Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase">${label}</a></p>`;
  const en = kind === "link"
    ? `<p>${parent ? `Dear ${esc(parent)},` : "Dear Parent,"}</p>
       <p>Your application${child ? ` for <strong>${esc(child)}</strong>` : ""} to BrightSteps International School has been saved. You can come back and finish it whenever you are ready, from your phone or a computer.</p>
       ${btn("Continue my application")}
       <p style="color:#6B6366;font-size:13px">This link is private: please do not share it. It works until ${esc(until(d, "en"))}.</p>`
    : `<p>${parent ? `Dear ${esc(parent)},` : "Dear Parent,"}</p>
       <p>You started an application${child ? ` for <strong>${esc(child)}</strong>` : ""} to BrightSteps International School a few days ago. Everything you entered has been kept, so you can pick up where you left off.</p>
       ${btn("Finish my application")}
       <p>If you have a question, or a document is missing, simply reply to this email and our Admissions team will be glad to help.</p>
       <p style="color:#6B6366;font-size:13px">This link is private: please do not share it. It works until ${esc(until(d, "en"))}.</p>`;
  const fr = kind === "link"
    ? `<p>${parent ? `Bonjour ${esc(parent)},` : "Madame, Monsieur,"}</p>
       <p>Votre demande d'inscription${child ? ` pour <strong>${esc(child)}</strong>` : ""} à BrightSteps International School a bien été enregistrée. Vous pouvez revenir la terminer quand vous le souhaitez, depuis votre téléphone ou un ordinateur.</p>
       ${btn("Continuer ma demande")}
       <p style="color:#6B6366;font-size:13px">Ce lien est personnel : merci de ne pas le partager. Il reste valable jusqu'au ${esc(until(d, "fr"))}.</p>`
    : `<p>${parent ? `Bonjour ${esc(parent)},` : "Madame, Monsieur,"}</p>
       <p>Vous avez commencé il y a quelques jours une demande d'inscription${child ? ` pour <strong>${esc(child)}</strong>` : ""} à BrightSteps International School. Tout ce que vous avez saisi a été conservé : vous pouvez reprendre là où vous vous étiez arrêté(e).</p>
       ${btn("Terminer ma demande")}
       <p>Pour toute question, ou s'il vous manque un document, répondez simplement à cet e-mail : notre équipe des admissions vous aidera avec plaisir.</p>
       <p style="color:#6B6366;font-size:13px">Ce lien est personnel : merci de ne pas le partager. Il reste valable jusqu'au ${esc(until(d, "fr"))}.</p>`;
  const subject = kind === "link"
    ? ["Your saved application – BrightSteps", "Votre demande enregistrée – BrightSteps"]
    : [`Finish your application${child ? ` for ${child}` : ""}`, `Terminez votre demande${child ? ` pour ${child}` : ""}`];
  const html = `<!doctype html><html><body style="margin:0;background:#F6F3F4">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F3F4"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #DDD6D8">
<tr><td style="padding:26px 32px 14px;border-bottom:1px solid #1E1B1C">
  <div style="font:600 12px Arial,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:${MAROON}">Admissions</div>
  <div style="font:600 26px Georgia,serif;color:#1E1B1C;margin-top:4px">BrightSteps International School</div>
</td></tr>
<tr><td style="padding:22px 32px 6px;font:15px/1.6 Arial,sans-serif;color:#1E1B1C">${en}
  <p>Kind regards,<br>The Admissions team<br>BrightSteps International School</p></td></tr>
<tr><td style="padding:0 32px"><div style="border-top:1px solid #DDD6D8"></div></td></tr>
<tr><td style="padding:18px 32px 6px;font:15px/1.6 Arial,sans-serif;color:#1E1B1C">${fr}
  <p>Bien cordialement,<br>L'équipe des admissions<br>BrightSteps International School</p></td></tr>
<tr><td style="padding:14px 32px 22px;font:12px/1.5 Arial,sans-serif;color:#6B6366;border-top:1px solid #DDD6D8">
  Mockeyville, Grand-Bassam · admissions@bischoolci.org · +225 07 10 11 01 33<br>
  You receive this email because an application was saved with this address. / Vous recevez cet e-mail car une demande a été enregistrée avec cette adresse.
</td></tr></table></td></tr></table></body></html>`;
  return { subject: `${subject[0]} / ${subject[1]}`, html };
}

async function send(d: Draft, kind: "link" | "reminder") {
  if (!d.email) return false;
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) throw new Error("RESEND_API_KEY missing");
  const m = email(d, kind);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "BrightSteps International School <notifications@bischoolci.org>", to: [d.email], reply_to: "admissions@bischoolci.org", subject: m.subject, html: m.html })
  });
  return res.ok;
}

const COLS = "id, token, email, language, data, created_at, updated_at, link_requested_at, link_sent_at";
const since = (days: number) => new Date(Date.now() - days * 86400000).toISOString();

// Links that were asked for and not sent yet (link_requested_at newer than link_sent_at).
async function sendPendingLinks(filter: { token?: string; email?: string }) {
  let q = db.from("admission_drafts").select(COLS).is("submitted_at", null).not("link_requested_at", "is", null).gt("created_at", since(KEEP_DAYS)).limit(50);
  if (filter.token) q = q.eq("token", filter.token);
  if (filter.email) q = q.ilike("email", filter.email.trim().replace(/[%_\\]/g, "\\$&"));
  const { data } = await q;
  let sent = 0;
  for (const d of (data || []) as any[]) {
    if (d.link_sent_at && new Date(d.link_sent_at) >= new Date(d.link_requested_at)) continue;
    if (await send(d, "link")) {
      await db.from("admission_drafts").update({ link_sent_at: new Date().toISOString() }).eq("id", d.id);
      sent++;
    }
  }
  return sent;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const secret = Deno.env.get("CRON_SECRET");
    const isCron = !!secret && req.headers.get("x-cron-secret") === secret;

    if (!isCron) {
      const token = typeof body.token === "string" ? body.token : "";
      const mail = typeof body.email === "string" ? body.email : "";
      if (!token && !mail) return json({ error: "Nothing to send" }, 400);
      const sent = await sendPendingLinks(token ? { token } : { email: mail });
      return json({ ok: true, sent: token ? sent : undefined });
    }

    // Daily run.
    const links = await sendPendingLinks({});
    let reminders = 0;
    const { data: st } = await db.from("admission_settings").select("applications_open").single();
    if (st?.applications_open) {
      const { data: due } = await db.from("admission_drafts").select(COLS)
        .is("submitted_at", null).is("reminder_sent_at", null).not("email", "is", null)
        .lt("updated_at", since(3)).gt("created_at", since(KEEP_DAYS - 7)).limit(100);
      for (const d of (due || []) as any[]) {
        if (await send(d, "reminder")) {
          await db.from("admission_drafts").update({ reminder_sent_at: new Date().toISOString() }).eq("id", d.id);
          reminders++;
        }
      }
    }

    // Clean-up: unfinished drafts after 60 days (with their documents), sent ones after 7 days.
    const { data: old } = await db.from("admission_drafts").select("id, data").is("submitted_at", null).lt("created_at", since(KEEP_DAYS)).limit(200);
    const paths = (old || []).flatMap((d: any) => (d.data?.documents || []).map((x: any) => x?.path).filter((p: string) => typeof p === "string" && p.startsWith("applications/")));
    if (paths.length) await db.storage.from("attachments").remove(paths);
    if (old?.length) await db.from("admission_drafts").delete().in("id", old.map((d: any) => d.id));
    await db.from("admission_drafts").delete().not("submitted_at", "is", null).lt("submitted_at", since(7));

    return json({ ok: true, links, reminders, deleted: old?.length || 0 });
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});

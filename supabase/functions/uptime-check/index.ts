// BrightSteps Hub: uptime-check (Dec 2026)
// Every 5 minutes the database calls this function (uptime-check.sql). It opens
// https://hub.bischoolci.org like a browser would: the page, then the app's main script.
// If two checks in a row fail (about 10 minutes down), every admin gets an EMAIL and a bell
// notice. When the Hub works again, they get a "back up" email. Email is used because a bell
// notice cannot be read while the Hub is down.
//
// "Verify JWT" is OFF: the database calls it with its own secret (the same one as the push
// function). Uses the RESEND_API_KEY secret.

import { createClient } from "npm:@supabase/supabase-js@2";

const HUB = "https://hub.bischoolci.org";
const FAILS_BEFORE_ALERT = 2;
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
const esc = (s: string) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function get(url: string) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  const started = Date.now();
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { "User-Agent": "BrightSteps-Hub-uptime-check" } });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text, ms: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

// Returns "" when the Hub works, or a short plain-language reason.
async function checkHub(): Promise<{ error: string; ms: number }> {
  let page;
  try {
    page = await get(HUB + "/");
  } catch (e) {
    return { error: (e as Error).name === "AbortError" ? "The Hub did not answer within 15 seconds" : `The Hub could not be reached (${(e as Error).message})`, ms: 0 };
  }
  if (!page.ok) return { error: `The Hub answered with error ${page.status}`, ms: page.ms };
  if (!page.text.includes('id="root"')) return { error: "The Hub page is not the app (unexpected content)", ms: page.ms };
  const script = page.text.match(/<script[^>]+src="([^"]+\.js)"/);
  if (script) {
    try {
      const js = await get(new URL(script[1], HUB).toString());
      if (!js.ok || js.text.length < 1000) return { error: `The app's script did not load (error ${js.status})`, ms: page.ms };
    } catch (e) {
      return { error: `The app's script did not load (${(e as Error).message})`, ms: page.ms };
    }
  }
  return { error: "", ms: page.ms };
}

async function emailAdmins(subject: string, bodyHtml: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  const { data: admins } = await db.from("profiles").select("email, full_name").eq("role", "admin").is("deactivated_at", null);
  const to = (admins || []).map((a) => a.email).filter(Boolean) as string[];
  if (!key || to.length === 0) return 0;
  const html = `
    <div style="font-family:Arial,sans-serif;font-size:15px;color:#241012;line-height:1.6;max-width:560px">
      <p style="font-family:Georgia,serif;font-size:20px;color:#801524;margin:0 0 16px">BrightSteps Hub</p>
      ${bodyHtml}
      <p style="color:#6b5a5c;font-size:13px">This is an automatic check that runs every 5 minutes.</p>
    </div>`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "BrightSteps Hub <notifications@bischoolci.org>", to, subject, html })
  });
  return res.ok ? to.length : 0;
}

async function bellAdmins(title: string, body: string, key: string) {
  const { data: admins } = await db.from("profiles").select("id").eq("role", "admin").is("deactivated_at", null);
  const rows = (admins || []).map((a) => ({ user_id: a.id, kind: "hub_errors", title, title_fr: title, body, body_fr: body, group_key: key }));
  if (rows.length) await db.from("notifications").insert(rows);
}

Deno.serve(async (req) => {
  try {
    const { data: c } = await db.from("push_config").select("secret").eq("id", 1).single();
    if (!c?.secret || (req.headers.get("x-push-secret") || "") !== c.secret) return json({ error: "Forbidden" }, 403);

    const { error, ms } = await checkHub();
    const now = new Date().toISOString();
    const { data: st } = await db.from("hub_uptime").select("*").eq("id", 1).single();
    const state = st || { id: 1, status: "up", fails: 0, down_since: null };

    await db.from("hub_uptime_log").insert({ ok: !error, ms, error: error || null });

    if (!error) {
      if (state.status === "down") {
        const mins = state.down_since ? Math.round((Date.now() - new Date(state.down_since).getTime()) / 60000) : null;
        await emailAdmins("The Hub is working again",
          `<p>Good news: <a href="${HUB}">hub.bischoolci.org</a> is working again${mins != null ? ` after about <strong>${mins} minutes</strong>` : ""}.</p>`);
        await bellAdmins("The Hub is working again", mins != null ? `It was down for about ${mins} minutes.` : "", "uptime-" + now.slice(0, 13));
      }
      await db.from("hub_uptime").upsert({ id: 1, status: "up", fails: 0, down_since: null, last_error: null, checked_at: now });
      return json({ ok: true, ms });
    }

    const fails = (state.fails || 0) + 1;
    const goingDown = state.status !== "down" && fails >= FAILS_BEFORE_ALERT;
    const downSince = state.down_since || now;
    await db.from("hub_uptime").upsert({
      id: 1, status: goingDown || state.status === "down" ? "down" : "up", fails,
      down_since: downSince, last_error: error, checked_at: now
    });
    if (goingDown) {
      await emailAdmins("The Hub is down",
        `<p><a href="${HUB}">hub.bischoolci.org</a> has not been working for about 10 minutes.</p>
         <p><strong>What the check saw:</strong> ${esc(error)}.</p>
         <p>You will get another email as soon as it works again. If it lasts more than 30 minutes, check the Vercel dashboard (deploys) and ask Claude to look.</p>`);
      await bellAdmins("The Hub was down", error, "uptime-" + now.slice(0, 13));
    }
    return json({ ok: false, error, fails });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});

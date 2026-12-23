// BrightSteps Hub: email-tuition-receipt (Myri, 23 Dec 2026)
// "Send to parents" in School fees: emails the official tuition receipt (PDF made by the Hub)
// to every parent linked to the family's children. Only people in tuition_office can send.
// Body: { id, file_name, content } where content is the PDF in base64.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const money = (n: unknown) => Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "&nbsp;FCFA";

function letter(no: string, total: unknown) {
  const p = 'style="margin:0 0 14px;font:15px/1.6 Helvetica,Arial,sans-serif;color:#241012"';
  const sign = (a: string, b: string) => `<p style="margin:18px 0 0;font:15px Helvetica,Arial,sans-serif;color:#241012">${a}<br><span style="font:17px/1.6 Georgia,serif;color:#5C1220">${b}</span></p>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#F3EEEA"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:20px 8px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;text-align:left">
<tr><td style="padding:24px 24px 18px;border-bottom:4px solid #E0A526"><img src="https://hub.bischoolci.org/receipt-logo.png" width="250" alt="BrightSteps International School" style="display:block;width:250px;max-width:100%;height:auto"></td></tr>
<tr><td style="padding:26px 24px"><p ${p}>Dear Parents,</p><p ${p}>Thank you for your payment of <strong>${money(total)}</strong>. Your official receipt, <strong>${esc(no)}</strong>, is attached to this email.</p>${sign("Kind regards,", "The Finance Office")}
<div style="border-top:1px solid #EAD7DA;margin:24px 0"></div>
<p ${p}>Chers parents,</p><p ${p}>Nous vous remercions de votre paiement de <strong>${money(total)}</strong>. Votre reçu officiel, <strong>${esc(no)}</strong>, est joint à cet e-mail.</p>${sign("Cordialement,", "Le Service financier")}</td></tr>
<tr><td align="center" style="background:#FBF6F2;padding:16px;font:12px/1.7 Helvetica,Arial,sans-serif;color:#6B5E60">Mockeyville, Grand-Bassam, Côte d'Ivoire · 07 10 11 01 33<br>finance@bischoolci.org · hub.bischoolci.org</td></tr></table></td></tr></table></body></html>`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: who } = await sb.auth.getUser((req.headers.get("Authorization") || "").replace("Bearer ", ""));
    if (!who?.user) return json({ error: "Not signed in" }, 401);
    const { data: office } = await sb.from("tuition_office").select("user_id").eq("user_id", who.user.id).maybeSingle();
    if (!office) return json({ error: "Only the school fees office can send this receipt" }, 403);

    const { id, file_name, content } = await req.json();
    // "JVBERi" is how every PDF starts in base64.
    if (!id || typeof content !== "string" || !content.startsWith("JVBERi") || content.length > 8_000_000) return json({ error: "The receipt PDF is missing" }, 400);
    const { data: r } = await sb.from("tuition_receipts").select("id, receipt_no, family_id, total, receipt_status").eq("id", id).maybeSingle();
    if (!r) return json({ error: "Receipt not found" }, 404);
    if (r.receipt_status !== "issued") return json({ error: "This receipt is not issued yet" }, 400);

    const { data: kids } = await sb.from("tuition_family_students").select("student_id, students(legacy_id)").eq("family_id", r.family_id);
    const ids = (kids || []).map((k) => k.student_id);
    const legacy = (kids || []).map((k: any) => k.students?.legacy_id).filter(Boolean).map(String);
    const parentIds = new Set<string>();
    if (ids.length) {
      const { data: links } = await sb.from("student_guardians").select("parent_id").in("student_id", ids);
      (links || []).forEach((l) => l.parent_id && parentIds.add(l.parent_id));
      const { data: old } = await sb.from("profiles").select("id, student_ids").eq("role", "parent");
      (old || []).forEach((o) => { if (list(o.student_ids).some((x) => legacy.includes(x))) parentIds.add(o.id); });
    }
    if (!parentIds.size) return json({ sent: 0 });
    const { data: parents } = await sb.from("profiles").select("id, email").in("id", [...parentIds]);
    const to = new Map<string, string>();
    for (const par of parents || []) {
      let addr = (par.email || "").trim();
      if (!addr) addr = ((await sb.auth.admin.getUserById(par.id)).data?.user?.email || "").trim();
      if (addr) to.set(addr.toLowerCase(), addr);
    }
    if (!to.size) return json({ sent: 0 });

    // One email per parent, so parents don't see each other's address.
    const filename = String(file_name || "Receipt.pdf").replace(/[^A-Za-z0-9._ -]+/g, "") || "Receipt.pdf";
    let sent = 0, problem = "";
    for (const addr of to.values()) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: "BrightSteps International School <notifications@bischoolci.org>", to: addr,
          subject: `School fees receipt / Reçu de scolarité ${r.receipt_no}`, html: letter(r.receipt_no, r.total), attachments: [{ filename, content }] }),
      });
      if (res.ok) sent++; else problem = await res.text();
    }
    if (sent) await sb.from("tuition_receipts").update({ receipt_emailed_at: new Date().toISOString() }).eq("id", id);
    if (sent < to.size) return json({ error: sent ? `Only ${sent} of ${to.size} parents received it. ${problem}` : problem }, 502);
    return json({ sent });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});

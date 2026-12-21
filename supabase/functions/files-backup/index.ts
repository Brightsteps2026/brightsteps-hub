// Weekly-or-daily copy of the Hub's uploaded files to the school's Google Drive (Myri, 21 Dec 2026).
// Called only by the Google Apps Script in brightstepinterschool@gmail.com, with the secret key in the
// "x-backup-key" header. Returns the next page of files (oldest change first) with links valid 1 hour.
// Only the key's SHA-256 fingerprint is stored (table backup_keys, name 'files'); replacing that row
// with a new fingerprint cuts off the old script.
import { createClient } from "npm:@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function sha256(t: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sameKey(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const given = req.headers.get("x-backup-key") || "";
  const { data: k } = await sb.from("backup_keys").select("key_sha256").eq("name", "files").maybeSingle();
  if (!given || !k?.key_sha256 || !sameKey(await sha256(given), k.key_sha256)) return json({ error: "Not allowed" }, 401);

  const u = new URL(req.url);
  const after = u.searchParams.get("after") || null;
  const afterName = u.searchParams.get("after_name") || "";
  const limit = Math.min(100, Math.max(1, Number(u.searchParams.get("limit") || 40)));

  const { data, error } = await sb.rpc("backup_list_files", { p_after: after, p_after_name: afterName, p_limit: limit });
  if (error) return json({ error: error.message }, 500);
  const rows = (data || []) as { name: string; size: number; mimetype: string | null; updated_at: string }[];
  if (rows.length === 0) return json({ files: [], more: false });

  const { data: signed, error: e2 } = await sb.storage.from("attachments").createSignedUrls(rows.map((r) => r.name), 3600);
  if (e2) return json({ error: e2.message }, 500);
  const urlFor = new Map((signed || []).map((s) => [s.path, s.signedUrl]));

  return json({
    files: rows.map((r) => ({ path: r.name, size: r.size, type: r.mimetype, updated_at: r.updated_at, url: urlFor.get(r.name) || null })),
    more: rows.length === limit,
  });
});

// BrightSteps Hub: student-logins (Myri, 20 Dec 2026)
// Student accounts and picture sign-in.
//
// Admin actions (signed in as admin):
//   { action: "list" }                         students KG to Grade 7, with account and picture code status
//   { action: "create", students: [hubId] }    creates the missing accounts; returns the first passwords
//                                              (Grade 3+) and picture codes (KG to Grade 2) to print
//   { action: "reset_password", student }      new first password (the student chooses a new one at sign-in)
//   { action: "new_pictures", student }        new picture code, unlocks
//   { action: "unlock", student }
// Anyone (sign-in screen):
//   { action: "picture_login", id, pictures }  student ID number + 3 pictures in order -> one-time sign-in
//                                              token. 5 wrong tries lock the code until the admin unlocks it.
//
// Accounts: <ID number>@students.brightstepshub.local (as before). KG to Grade 2 sign in with pictures
// (their password is random and never shown). Grade 3 to 7 sign in with ID and password.
// Deploy with "Verify JWT" OFF: the sign-in screen calls it before anyone is signed in.
// Admin actions check the caller's role themselves.

import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const DOMAIN = "students.brightstepshub.local";
const GRADES = ["Kindergarten", "Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6", "Grade 7", "Grade 8"];
const PICTURE_GRADES = ["Kindergarten", "Grade 1", "Grade 2"];
const PICTURES = ["fish", "boat", "sun", "star", "cat", "dog", "apple", "moon", "heart", "tree", "car", "bird"];
const MAX_TRIES = 5;

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function rand(n: number) { const a = new Uint32Array(n); crypto.getRandomValues(a); return Array.from(a); }
function firstPassword() {
  const words = ["mango", "river", "lagoon", "baobab", "palm", "coast", "sunny", "ocean", "bright", "forest"];
  const r = rand(2);
  return `${words[r[0] % words.length]}${1000 + (r[1] % 9000)}`;
}
function randomSecret() { return rand(6).map((x) => x.toString(36)).join("") + "Aa1!"; }
function pickPictures() {
  const pool = [...PICTURES]; const out: string[] = [];
  for (const r of rand(3)) out.push(pool.splice(r % pool.length, 1)[0]);
  return out;
}
async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const nameOf = (s: any) => [s.first_name, s.last_name].filter(Boolean).join(" ") || s.full_name || "";

async function isAdmin(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
  if (!token) return false;
  const { data: who } = await admin.auth.getUser(token);
  if (!who?.user) return false;
  const { data: me } = await admin.from("profiles").select("role").eq("id", who.user.id).maybeSingle();
  return me?.role === "admin";
}

async function studentAccounts() {
  const { data: profs } = await admin.from("profiles").select("id, email, student_ids, password_changed").eq("role", "student");
  const byHub = new Map<string, any>();
  for (const p of profs || []) for (const h of p.student_ids || []) byHub.set(h, p);
  return byHub;
}

async function setPictures(studentUuid: string) {
  const pics = pickPictures();
  const salt = rand(4).map((x) => x.toString(36)).join("");
  await admin.from("student_picture_codes").upsert({
    student_id: studentUuid, salt, code_hash: await sha(salt + "|" + pics.join("|")), failed: 0, locked_at: null, updated_at: new Date().toISOString(),
  });
  return pics;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const action = body.action;

    // ---------------------------------------------------------------- picture sign-in
    if (action === "picture_login") {
      const idNum = String(body.id || "").trim();
      const pics = Array.isArray(body.pictures) ? body.pictures.map(String).slice(0, 3) : [];
      const fail = (reason = "wrong") => json({ ok: false, reason });
      if (!/^[A-Za-z0-9-]{3,20}$/.test(idNum) || pics.length !== 3) return fail();
      const { data: st } = await admin.from("students").select("id, legacy_id, grade, first_name, last_name, full_name, withdrawn_on")
        .eq("student_id_number", idNum).maybeSingle();
      if (!st || st.withdrawn_on) return fail();
      const { data: code } = await admin.from("student_picture_codes").select("*").eq("student_id", st.id).maybeSingle();
      if (!code) return fail("no_pictures");
      if (code.locked_at || code.failed >= MAX_TRIES) return fail("locked");
      const ok = (await sha(code.salt + "|" + pics.join("|"))) === code.code_hash;
      if (!ok) {
        const failed = (code.failed || 0) + 1;
        await admin.from("student_picture_codes").update({ failed, locked_at: failed >= MAX_TRIES ? new Date().toISOString() : null }).eq("student_id", st.id);
        return fail(failed >= MAX_TRIES ? "locked" : "wrong");
      }
      await admin.from("student_picture_codes").update({ failed: 0, last_used_at: new Date().toISOString() }).eq("student_id", st.id);
      const email = `${idNum.toLowerCase()}@${DOMAIN}`;
      const { data: link, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
      if (error || !link?.properties?.hashed_token) return fail("no_account");
      return json({ ok: true, token_hash: link.properties.hashed_token, first_name: st.first_name || nameOf(st).split(" ")[0] });
    }

    // ---------------------------------------------------------------- admin only
    if (!(await isAdmin(req))) return json({ error: "Only the Director can manage student sign-in." }, 403);

    if (action === "list") {
      const { data: sts } = await admin.from("students").select("id, legacy_id, grade, first_name, last_name, full_name, student_id_number, withdrawn_on, photo_path")
        .in("grade", GRADES).is("withdrawn_on", null);
      const accounts = await studentAccounts();
      const { data: codes } = await admin.from("student_picture_codes").select("student_id, failed, locked_at, last_used_at");
      const codeBy = new Map((codes || []).map((c: any) => [c.student_id, c]));
      return json({ students: (sts || []).map((s: any) => {
        const acc = accounts.get(s.legacy_id); const c: any = codeBy.get(s.id);
        return { hub_id: s.legacy_id, name: nameOf(s), grade: s.grade, id_number: s.student_id_number || null, photo_path: s.photo_path || null,
          pictures_mode: PICTURE_GRADES.includes(s.grade), has_account: !!acc, password_changed: !!acc?.password_changed,
          has_pictures: !!c, locked: !!(c && (c.locked_at || c.failed >= MAX_TRIES)), last_picture_login: c?.last_used_at || null };
      }) });
    }

    const loadStudent = async (hubId: string) => {
      const { data: s } = await admin.from("students").select("id, legacy_id, grade, first_name, last_name, full_name, student_id_number, withdrawn_on")
        .eq("legacy_id", hubId).maybeSingle();
      return s;
    };

    if (action === "create") {
      const list: string[] = Array.isArray(body.students) ? body.students.slice(0, 100) : [];
      const accounts = await studentAccounts();
      const out: any[] = [];
      for (const hubId of list) {
        const s: any = await loadStudent(hubId);
        if (!s || s.withdrawn_on || !GRADES.includes(s.grade)) { out.push({ hub_id: hubId, error: "Not a KG to Grade 8 student" }); continue; }
        if (!s.student_id_number) { out.push({ hub_id: hubId, name: nameOf(s), error: "No student ID number on the student's file" }); continue; }
        const picturesMode = PICTURE_GRADES.includes(s.grade);
        let acc = accounts.get(s.legacy_id);
        let password: string | null = null;
        if (!acc) {
          password = picturesMode ? randomSecret() : firstPassword();
          const email = `${String(s.student_id_number).toLowerCase()}@${DOMAIN}`;
          const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: nameOf(s) } });
          if (error || !created?.user) { out.push({ hub_id: hubId, name: nameOf(s), error: error?.message || "Could not create the account" }); continue; }
          const { error: pe } = await admin.from("profiles").insert({
            id: created.user.id, email, full_name: nameOf(s), role: "student", student_ids: [s.legacy_id], password_changed: picturesMode,
          });
          if (pe) { await admin.auth.admin.deleteUser(created.user.id); out.push({ hub_id: hubId, name: nameOf(s), error: pe.message }); continue; }
          acc = { id: created.user.id };
        }
        let pictures: string[] | null = null;
        if (picturesMode) {
          // Young students sign in with pictures, so no "choose a new password" screen for them.
          await admin.from("profiles").update({ password_changed: true }).eq("id", acc.id);
          const { data: c } = await admin.from("student_picture_codes").select("student_id").eq("student_id", s.id).maybeSingle();
          if (!c) pictures = await setPictures(s.id);
        }
        out.push({ hub_id: hubId, name: nameOf(s), grade: s.grade, id_number: s.student_id_number,
          password: picturesMode ? null : password, pictures, existing: !password });
      }
      return json({ results: out });
    }

    if (action === "reset_password" || action === "new_pictures" || action === "unlock") {
      const s: any = await loadStudent(String(body.student || ""));
      if (!s) return json({ error: "Student not found" }, 404);
      if (action === "unlock") {
        await admin.from("student_picture_codes").update({ failed: 0, locked_at: null }).eq("student_id", s.id);
        return json({ ok: true });
      }
      if (action === "new_pictures") {
        return json({ ok: true, name: nameOf(s), grade: s.grade, id_number: s.student_id_number, pictures: await setPictures(s.id) });
      }
      const accounts = await studentAccounts();
      const acc = accounts.get(s.legacy_id);
      if (!acc) return json({ error: "This student has no account yet" }, 400);
      const password = firstPassword();
      const { error } = await admin.auth.admin.updateUserById(acc.id, { password });
      if (error) return json({ error: error.message }, 400);
      await admin.from("profiles").update({ password_changed: false }).eq("id", acc.id);
      return json({ ok: true, name: nameOf(s), grade: s.grade, id_number: s.student_id_number, password });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});

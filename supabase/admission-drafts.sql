-- BrightSteps Hub: save an application and finish it later (10 Dec 2026)
-- Families can stop halfway through hub.bischoolci.org/apply and come back with a private link.
--  * admission_drafts keeps the unfinished form (one row per family attempt).
--  * The form saves itself once the parent's email is known, and when the parent
--    presses "Save and finish later" (which also emails the private link).
--  * notify-admission-drafts (edge function) sends the link, one reminder after 3 days,
--    and deletes unfinished drafts (and their uploaded documents) after 60 days.
--  * Admissions tab > "Started online" lists unfinished drafts (admin and viewer can read).

create table if not exists public.admission_drafts (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  school_year text,
  email text,
  language text not null default 'en',
  data jsonb not null default '{}'::jsonb,
  step int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  link_requested_at timestamptz,
  link_sent_at timestamptz,
  reminder_sent_at timestamptz,
  submitted_at timestamptz,
  application_id uuid references public.admission_applications(id) on delete set null
);
create index if not exists admission_drafts_email_idx on public.admission_drafts (lower(email));
create index if not exists admission_drafts_open_idx on public.admission_drafts (updated_at) where submitted_at is null;

alter table public.admission_drafts enable row level security;
drop policy if exists admission_drafts_read on public.admission_drafts;
create policy admission_drafts_read on public.admission_drafts for select using (public.hub_my_role() in ('admin', 'viewer'));
drop policy if exists admission_drafts_admin on public.admission_drafts;
create policy admission_drafts_admin on public.admission_drafts for delete using (public.hub_my_role() = 'admin');
-- Families never read the table directly: only through the functions below, with their private token.

-- Save (create or update) a draft. Returns { token }.
-- p_send_link = true when the parent pressed "Save and finish later": the link email is then queued.
create or replace function public.adm_draft_save(p_token text, p_data jsonb, p_step int, p_lang text, p_send_link boolean default false)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  st public.admission_settings; d public.admission_drafts; em text; recent int; clean jsonb;
begin
  select * into st from public.admission_settings;
  if not st.applications_open then raise exception 'Applications are closed'; end if;
  if coalesce(p_data->>'website', '') <> '' then raise exception 'Rejected'; end if;
  if octet_length(coalesce(p_data, '{}'::jsonb)::text) > 30000 then raise exception 'Too much text'; end if;
  em := lower(trim(coalesce(p_data->>'parent1_email', '')));
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then em := null; end if;
  if p_send_link and em is null then raise exception 'A valid email is needed'; end if;
  clean := coalesce(p_data, '{}'::jsonb) - 'website';
  -- Only keep document paths uploaded by the public form.
  clean := jsonb_set(clean, '{documents}', coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(p_data->'documents', '[]'::jsonb)) x
    where x->>'path' like 'applications/%'), '[]'::jsonb));

  if coalesce(p_token, '') = '' then
    if em is not null then
      select count(*) into recent from public.admission_drafts where lower(email) = em and created_at > now() - interval '1 hour';
      if recent >= 5 then raise exception 'Too many saved applications, please try again later'; end if;
    end if;
    select count(*) into recent from public.admission_drafts where created_at > now() - interval '10 minutes';
    if recent >= 60 then raise exception 'Please try again in a few minutes'; end if;
    insert into public.admission_drafts (school_year, email, language, data, step, link_requested_at)
    values (st.school_year, em, case when p_lang = 'fr' then 'fr' else 'en' end, clean, greatest(0, least(coalesce(p_step, 0), 3)),
      case when p_send_link then now() end)
    returning * into d;
  else
    update public.admission_drafts
       set email = coalesce(em, email), language = case when p_lang = 'fr' then 'fr' else 'en' end, data = clean,
           step = greatest(0, least(coalesce(p_step, 0), 3)), updated_at = now(),
           link_requested_at = case when p_send_link and (link_sent_at is null or link_sent_at < now() - interval '2 minutes') then now() else link_requested_at end
     where token = p_token and submitted_at is null and created_at > now() - interval '60 days'
     returning * into d;
    if d.id is null then raise exception 'This saved application is no longer available'; end if;
  end if;
  return jsonb_build_object('token', d.token);
end $$;

-- Open a saved draft with its private token. Null if it was sent, deleted or is older than 60 days.
create or replace function public.adm_draft_get(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('data', d.data, 'step', d.step, 'language', d.language, 'updated_at', d.updated_at)
  from public.admission_drafts d
  where d.token = p_token and coalesce(p_token, '') <> '' and d.submitted_at is null and d.created_at > now() - interval '60 days';
$$;

-- "Lost your link?": queue the link again for this email's latest open draft.
-- Always returns true, so the page never reveals whether an email has a draft.
create or replace function public.adm_draft_lost_link(p_email text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update public.admission_drafts set link_requested_at = now()
   where id = (select id from public.admission_drafts
                where lower(email) = lower(trim(coalesce(p_email, ''))) and submitted_at is null and created_at > now() - interval '60 days'
                order by updated_at desc limit 1)
     and (link_requested_at is null or link_requested_at < now() - interval '10 minutes');
  return true;
end $$;

revoke all on function public.adm_draft_save(text, jsonb, int, text, boolean) from public;
revoke all on function public.adm_draft_get(text) from public;
revoke all on function public.adm_draft_lost_link(text) from public;
grant execute on function public.adm_draft_save(text, jsonb, int, text, boolean) to anon, authenticated;
grant execute on function public.adm_draft_get(text) to anon, authenticated;
grant execute on function public.adm_draft_lost_link(text) to anon, authenticated;

-- When the application is finally sent, mark its draft as submitted (adm_public_submit gets p.draft_token).
do $do$
declare def text;
begin
  def := pg_get_functiondef('public.adm_public_submit(jsonb)'::regprocedure);
  if position('admission_drafts' in def) = 0 then
    def := replace(def,
      '  insert into public.admission_events (application_id, kind) values',
      '  update public.admission_drafts set submitted_at = now(), application_id = a.id, updated_at = now()
    where token = nullif(p->>''draft_token'', '''') and submitted_at is null;
  insert into public.admission_events (application_id, kind) values');
    if position('admission_drafts' in def) = 0 then raise exception 'adm_public_submit was not updated'; end if;
    execute def;
  end if;
end $do$;

-- Daily at 09:00 (Abidjan): reminders after 3 days, clean-up after 60 days, and any link still waiting.
select cron.unschedule('admission-drafts-daily') where exists (select 1 from cron.job where jobname = 'admission-drafts-daily');
select cron.schedule('admission-drafts-daily', '0 9 * * *', $cron$
  select net.http_post(
    url := 'https://dduneischfnehmkfnuik.supabase.co/functions/v1/notify-admission-drafts',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select substring(command from 'x-cron-secret'', ''([0-9a-f]+)''') from cron.job where jobname = 'absence-alerts')),
    body := '{}'::jsonb);
$cron$);

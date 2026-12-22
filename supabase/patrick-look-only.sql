-- Mr Patrick (Myri, 22 Dec 2026): sees the Hub except Finance, School fees and HR, and changes nothing.
-- Replaces the 17 Dec 2026 limits (role 'dsl': Students and Incidents only).
-- His account keeps role 'dsl' and gets look_only. The Hub's reading rules treat a look_only account as
-- the admin; HR and money rules do not; and every table refuses changes from it, also through functions.
-- Alerts and emails sent "to admins" use profiles.role, so they do not go to him.
-- A NEW TABLE needs the aa_look_only trigger too: run section 2 again after creating one.

-- 1. The switch and the roles.
alter table public.profiles add column if not exists look_only boolean not null default false;

create or replace function public.hub_is_look_only()
returns boolean language sql stable security definer set search_path = public as $fn$
  select coalesce((select look_only from public.profiles where id = auth.uid()), false)
$fn$;
revoke all on function public.hub_is_look_only() from public, anon;
grant execute on function public.hub_is_look_only() to authenticated, service_role;

create or replace function public.hub_my_role()
returns text language sql stable security definer set search_path to 'public' as $fn$
  select case when look_only then 'admin' else role end from public.profiles where id = auth.uid()
$fn$;
-- HR rules use the account's real role.
create or replace function public.hub_hr_role()
returns text language sql stable security definer set search_path = public as $fn$
  select role from public.profiles where id = auth.uid()
$fn$;
revoke all on function public.hub_hr_role() from public, anon;
grant execute on function public.hub_hr_role() to authenticated, service_role;

-- 2. No changes, on any table (except his own reading marks, alerts and this device's error log).
create or replace function public.hub_block_look_only()
returns trigger language plpgsql security definer set search_path = public as $fn$
begin
  if public.hub_is_look_only() then raise exception 'This account can look, but can''t make any changes.'; end if;
  return null;
end $fn$;
create or replace function public.hub_block_look_only_profile()
returns trigger language plpgsql security definer set search_path = public as $fn$
begin
  if public.hub_is_look_only() then
    -- He may still finish choosing his own new password.
    if tg_op = 'UPDATE' and new.id = auth.uid()
       and (to_jsonb(new) - array['password_changed', 'updated_at']) = (to_jsonb(old) - array['password_changed', 'updated_at']) then return new; end if;
    raise exception 'This account can look, but can''t make any changes.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $fn$;
revoke all on function public.hub_block_look_only(), public.hub_block_look_only_profile() from public, anon, authenticated;

do $do$
declare t record;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'p')
             and c.relname not in ('hub_message_reads', 'notifications', 'push_subscriptions', 'client_errors', 'audit_log', 'profiles') loop
    execute format('drop trigger if exists aa_look_only on public.%I', t.relname);
    execute format('create trigger aa_look_only before insert or update or delete on public.%I
                    for each statement execute function public.hub_block_look_only()', t.relname);
  end loop;
end $do$;
drop trigger if exists aa_look_only on public.profiles;
create trigger aa_look_only before insert or update or delete on public.profiles
  for each row execute function public.hub_block_look_only_profile();

drop policy if exists "Look only: no new files" on storage.objects;
create policy "Look only: no new files" on storage.objects as restrictive for insert to authenticated
  with check (not (select public.hub_is_look_only()));
drop policy if exists "Look only: no file changes" on storage.objects;
create policy "Look only: no file changes" on storage.objects as restrictive for update to authenticated
  using (not (select public.hub_is_look_only()));
drop policy if exists "Look only: no file deletes" on storage.objects;
create policy "Look only: no file deletes" on storage.objects as restrictive for delete to authenticated
  using (not (select public.hub_is_look_only()));

-- 3. HR, money and backups: hidden.
drop policy if exists "Look only: no HR or finance files" on storage.objects;
create policy "Look only: no HR or finance files" on storage.objects as restrictive for select to authenticated
  using (not (bucket_id = 'attachments' and split_part(name, '/', 1) in ('staff-file', 'leave', 'leave-proof', 'pd-cert', 'finance-receipts'))
         or not (select public.hub_is_look_only()));

do $do$
declare t text;
begin
  foreach t in array array['staff_appraisals','staff_attendance','staff_attendance_attempts','staff_attendance_audit','staff_checkin_people',
    'staff_contracts','staff_documents','staff_file_entries','staff_file_status','staff_onboarding','staff_signatures','leave_requests',
    'pd_answers','pd_course_progress','pd_participants','pd_questions','pd_team_notes','pd_workshops',
    'payroll_advances','payroll_lines','payroll_people','payroll_runs','payroll_settings','payroll_suggestions','advance_requests','salary_claims',
    'fee_schedule','tuition_families','tuition_family_students','tuition_payments','tuition_receipts','tuition_receipt_files','tuition_schedule',
    'hub_data_backups','audit_log'] loop
    execute format('drop policy if exists "Look only: hidden" on public.%I', t);
    execute format('create policy "Look only: hidden" on public.%I as restrictive for select to authenticated using (not (select public.hub_is_look_only()))', t);
  end loop;
end $do$;

do $do$
declare f record; d text;
begin
  for f in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosrc like '%hub_my_role()%' and p.proname in
             ('appraisal_facts','appraisal_people','appraisal_open','hr_leave_taken','hr_payroll_month','hr_signatures','partner_fee_summary',
              'pd_is_office','pd_staff_names','staff_attendance_day','staff_attendance_history','staff_attendance_month','staff_checkin_status','staff_file_people') loop
    d := replace(replace(pg_get_functiondef(f.oid), 'public.hub_my_role()', 'public.hub_hr_role()'), ' hub_my_role()', ' public.hub_hr_role()');
    d := replace(d, '(hub_my_role()', '(public.hub_hr_role()');
    execute d;
  end loop;
end $do$;

-- Leadership summary: no fees, staff or professional development figures.
do $do$
begin
  if to_regprocedure('public.hub_leadership_summary_full()') is null then
    alter function public.hub_leadership_summary() rename to hub_leadership_summary_full;
  end if;
end $do$;
revoke all on function public.hub_leadership_summary_full() from public, anon, authenticated;
create or replace function public.hub_leadership_summary()
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare s jsonb := public.hub_leadership_summary_full();
begin
  if public.hub_is_look_only() then s := s - 'staff' - 'pd'; end if;
  if public.tuition_is_office() then return s; end if;
  s := s - 'fees';
  if jsonb_typeof(s->'trends') = 'array' then
    s := jsonb_set(s, '{trends}', coalesce((select jsonb_agg(case when public.hub_is_look_only() then e - 'feesCollected' - 'staffLate' else e - 'feesCollected' end order by o)
      from jsonb_array_elements(s->'trends') with ordinality t(e, o)), '[]'::jsonb));
  end if;
  return s;
end $fn$;
revoke all on function public.hub_leadership_summary() from public, anon;
grant execute on function public.hub_leadership_summary() to authenticated;

-- The shared school record: no billing or fees; staff as names and classes only.
do $do$
declare d text := pg_get_functiondef('public.get_hub_data()'::regprocedure); a text := '  if r is not null and r not in (''parent'', ''student'') then return v; end if;';
begin
  if d not like '%hub_is_look_only%' then
    if position(a in d) = 0 then raise exception 'get_hub_data has changed'; end if;
    execute replace(d, a, $x$  if public.hub_is_look_only() then
    d := (v::jsonb) - 'billing' - 'feeSchedule' - 'activityLog';
    return (d || jsonb_build_object('billing', '[]'::jsonb, 'feeSchedule', '[]'::jsonb, 'activityLog', '[]'::jsonb,
      'staff', coalesce((select jsonb_agg(e - 'notes' - 'phone' - 'startDate' - 'email' order by o)
        from jsonb_array_elements(case when jsonb_typeof(d->'staff') = 'array' then d->'staff' else '[]'::jsonb end) with ordinality t(e, o)), '[]'::jsonb)))::text;
  end if;
$x$ || a);
  end if;
end $do$;

-- 4. Reading rules that look at the role directly.
create or replace function public.my_role() returns text language sql stable security definer set search_path to 'public'
as $fn$ select public.hub_my_role() $fn$;
do $do$
declare n text; d text;
begin
  d := pg_get_functiondef('public.bus_is_staff()'::regprocedure);
  if d not like '%look_only%' then execute replace(d, 'select p.role in (''bus'', ''admin'')', 'select p.look_only or p.role in (''bus'', ''admin'')'); end if;
  d := pg_get_functiondef('public.gb_edit_grades()'::regprocedure);
  if d not like '%look_only%' then execute replace(d, 'if p->>''role'' = ''admin'' then', 'if p->>''role'' = ''admin'' or (p->>''look_only'')::boolean then'); end if;
  foreach n in array array['students','assessments','absence_notices','student_guardians'] loop
    execute format('drop policy if exists "Look only: read" on public.%I', n);
    execute format('create policy "Look only: read" on public.%I for select to authenticated using ((select public.hub_is_look_only()))', n);
  end loop;
end $do$;

drop policy if exists "Look only: hidden" on public.app_storage;
create policy "Look only: hidden" on public.app_storage as restrictive for select to authenticated
  using (key in ('brightsteps-hub-logo', 'brightsteps-hub-signature') or key like (auth.uid())::text || ':%' or not (select public.hub_is_look_only()));
drop policy if exists "Look only: hidden" on public.notifications;
create policy "Look only: hidden" on public.notifications as restrictive for select to authenticated
  using (kind not in ('staff_file', 'leave_request', 'absence_explanation', 'appraisal', 'pd_workshop', 'tuition', 'finance', 'payroll', 'advance')
         or not (select public.hub_is_look_only()));

-- 5. The account. Stops unless exactly one active 'dsl' account is named Patrick.
do $do$
declare who uuid[];
begin
  select array_agg(id) into who from public.profiles where role = 'dsl' and full_name ilike '%patrick%' and deactivated_at is null;
  if coalesce(array_length(who, 1), 0) <> 1 then raise exception 'Expected one Patrick account, found %', coalesce(array_length(who, 1), 0); end if;
  delete from public.hub_hidden_students where profile_id = who[1]; -- Mila and Madeem show again
  update public.profiles set look_only = true where id = who[1];
end $do$;

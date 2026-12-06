-- Nightly permission checks (6 Dec 2026)
-- Every night the database logs in, one by one, as every parent, student, teacher and
-- learning assistant (and as a visitor who is not logged in) and counts what each one can
-- see that they should not. If anything is visible that should not be, every admin gets a
-- bell notice "Permission check failed" with the details. Nothing is changed or written
-- except the result row in hub_permission_runs.
--
-- Run by hand:   select public.hub_permission_check();          -- returns the problems (empty = all good)
-- Last results:  select * from hub_permission_runs order by ran_at desc limit 5;

create table if not exists public.hub_permission_runs (
  id bigserial primary key,
  ran_at timestamptz not null default now(),
  identities int not null,
  checks int not null,
  problems jsonb not null default '[]'::jsonb
);
alter table public.hub_permission_runs enable row level security;
revoke all on public.hub_permission_runs from anon, authenticated;

-- Runs one count as a given person. Any permission error counts as "nothing visible".
create or replace function public.hub_perm_count(p_uid uuid, p_sql text)
returns int language plpgsql set search_path = public as $$
declare n int := 0;
begin
  if p_uid is null then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    perform set_config('role', 'anon', true);
  else
    perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
  end if;
  begin
    execute p_sql into n;
  exception when insufficient_privilege then n := 0;
  end;
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  return coalesce(n, 0);
exception when others then
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  raise;
end $$;

create or replace function public.hub_permission_check()
returns jsonb language plpgsql set search_path = public as $$
declare
  staff_only text[] := array[
    'staff_contracts','staff_appraisals','staff_documents','staff_file_entries','leave_requests',
    'safeguarding_concerns','audit_log','client_errors','hub_data_backups','staff_attendance',
    'staff_attendance_audit','admission_applications','pd_answers','pd_team_notes','tuition_office',
    'hub_permission_runs'];
  fee_tables text[] := array['tuition_families','tuition_payments','tuition_receipts','tuition_schedule'];
  -- what a parent or student may see: their own children only (worked out before logging in as them)
  mine text;
  family_checks text[][] := array[
    array['another family''s child', 'select count(*) from students where not (id = any(%s))'],
    array['another family''s report card, or a draft', 'select count(*) from term_reports where status <> ''published'' or not (student_id = any(%s))'],
    array['another child''s medical record', 'select count(*) from student_medical where not (student_id = any(%s))'],
    array['another child''s incident', 'select count(*) from incidents where not (student_id = any(%s))'],
    array['another child''s grades', 'select count(*) from gb_marks where not (student_id = any(%s))'],
    array['another family''s payments', 'select count(*) from tuition_payments where not (student_id = any(%s))'],
    array['another family''s fees', 'select count(*) from tuition_families f where not exists (select 1 from tuition_family_students s where s.family_id = f.id and s.student_id = any(%s))'],
    array['someone else''s notifications', 'select count(*) from notifications where user_id <> auth.uid()'],
    array['the school record or another account''s saved data', 'select count(*) from app_storage where key <> ''brightsteps-hub-logo'' and key not like auth.uid()::text || '':%%'''],
    array['other parents'' accounts', 'select count(*) from profiles where role = ''parent'' and id <> auth.uid()']
  ];
  staff_checks text[][] := array[
    array['someone else''s contract', 'select count(*) from staff_contracts where staff_id <> auth.uid()'],
    array['someone else''s appraisal', 'select count(*) from staff_appraisals where staff_id <> auth.uid()'],
    array['someone else''s leave request', 'select count(*) from leave_requests where teacher_id <> auth.uid() and cover_teacher_id is distinct from auth.uid()'],
    array['safeguarding concerns', 'select count(*) from safeguarding_concerns'],
    array['the audit log', 'select count(*) from audit_log'],
    array['backups of the school record', 'select count(*) from hub_data_backups'],
    array['someone else''s notifications', 'select count(*) from notifications where user_id <> auth.uid()']
  ];
  problems jsonb := '[]'::jsonb;
  p record; t text; i int; n int; ids int := 0; checks int := 0;
  fee_staff boolean;
begin
  -- 1. Every table must have row-level security turned on.
  for t in select c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace
           where s.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity loop
    problems := problems || jsonb_build_object('who', 'everyone', 'what', 'Table ' || t || ' has no row-level security');
  end loop;
  checks := checks + 1;

  -- 2. Visitors who are not logged in.
  ids := ids + 1;
  foreach t in array staff_only || fee_tables || array['students','profiles','term_reports','student_medical','incidents','gb_marks','notifications','student_guardians'] loop
    n := hub_perm_count(null, format('select count(*) from public.%I', t)); checks := checks + 1;
    if n > 0 then problems := problems || jsonb_build_object('who', 'not logged in', 'what', t, 'rows', n); end if;
  end loop;
  n := hub_perm_count(null, 'select count(*) from app_storage where key <> ''brightsteps-hub-logo''');
  checks := checks + 1;
  if n > 0 then problems := problems || jsonb_build_object('who', 'not logged in', 'what', 'saved data', 'rows', n); end if;

  -- 3. Every active parent and student account.
  for p in select id, full_name, role, student_ids from profiles where role in ('parent','student') and deactivated_at is null loop
    ids := ids + 1;
    select quote_literal(coalesce(array_agg(distinct x)::text, '{}')) || '::uuid[]' into mine from (
      select student_id x from student_guardians where parent_id = p.id
      union select id from students where parent_id = p.id
      union select id from students where legacy_id = any(coalesce(p.student_ids, '{}'))) q;
    foreach t in array staff_only loop
      n := hub_perm_count(p.id, format('select count(*) from public.%I', t)); checks := checks + 1;
      if n > 0 then problems := problems || jsonb_build_object('who', p.role || ': ' || coalesce(p.full_name, p.id::text), 'what', t, 'rows', n); end if;
    end loop;
    for i in 1 .. array_length(family_checks, 1) loop
      n := hub_perm_count(p.id, format(family_checks[i][2], mine)); checks := checks + 1;
      if n > 0 then problems := problems || jsonb_build_object('who', p.role || ': ' || coalesce(p.full_name, p.id::text), 'what', family_checks[i][1], 'rows', n); end if;
    end loop;
  end loop;

  -- 4. Every active teacher and learning assistant.
  for p in select id, full_name, role from profiles where role in ('teacher','learning_assistant') and deactivated_at is null loop
    ids := ids + 1;
    for i in 1 .. array_length(staff_checks, 1) loop
      n := hub_perm_count(p.id, staff_checks[i][2]); checks := checks + 1;
      if n > 0 then problems := problems || jsonb_build_object('who', p.role || ': ' || coalesce(p.full_name, p.id::text), 'what', staff_checks[i][1], 'rows', n); end if;
    end loop;
    -- Fees: only staff the Hub gives fee access to (none of the teachers today) may see them.
    foreach t in array fee_tables loop
      n := hub_perm_count(p.id, format('select count(*) from public.%I', t)); checks := checks + 1;
      if n > 0 then problems := problems || jsonb_build_object('who', p.role || ': ' || coalesce(p.full_name, p.id::text), 'what', t, 'rows', n); end if;
    end loop;
  end loop;

  insert into hub_permission_runs (identities, checks, problems) values (ids, checks, problems);
  delete from hub_permission_runs where ran_at < now() - interval '90 days';
  return problems;
end $$;

revoke all on function public.hub_perm_count(uuid, text) from public, anon, authenticated;
revoke all on function public.hub_permission_check() from public, anon, authenticated;

-- Nightly run: bell notice to every admin if anything is open that should not be.
create or replace function public.hub_permission_check_nightly()
returns void language plpgsql set search_path = public as $$
declare problems jsonb; summary text;
begin
  problems := hub_permission_check();
  if jsonb_array_length(problems) = 0 then return; end if;
  select string_agg(coalesce(x->>'who','') || ' can see ' || coalesce(x->>'what','') || coalesce(' (' || (x->>'rows') || ')', ''), '; ')
    into summary from (select x from jsonb_array_elements(problems) x limit 8) q;
  insert into notifications (user_id, kind, title, title_fr, body, body_fr, group_key)
  select id, 'hub_errors',
         'Permission check failed: ' || jsonb_array_length(problems) || ' problem' || case when jsonb_array_length(problems) = 1 then '' else 's' end,
         'Vérification des accès : ' || jsonb_array_length(problems) || ' problème(s)',
         summary || '. Ask Claude to look at hub_permission_runs.',
         summary || '. Demandez à Claude de regarder hub_permission_runs.',
         'permission-check-' || current_date
  from profiles where role = 'admin' and deactivated_at is null;
end $$;
revoke all on function public.hub_permission_check_nightly() from public, anon, authenticated;

select cron.unschedule('hub-permission-check') where exists (select 1 from cron.job where jobname = 'hub-permission-check');
select cron.schedule('hub-permission-check', '15 2 * * *', 'select public.hub_permission_check_nightly()');

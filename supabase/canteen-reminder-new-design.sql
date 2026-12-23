-- BrightSteps Hub: canteen reminder, new email design (Myri, 23 Dec 2026)
-- 1. A term that starts after a break counts as paid for that month: Term 2 starts 11 January, and
--    families who paid it were still listed as unpaid because only 1 January was checked.
--    A day pass on the 1st no longer counts as the whole month.
create or replace function public.canteen_unpaid_for(p_month date)
returns table(student_id uuid, legacy_id text, full_name text, fname text, grade text)
language sql stable security definer set search_path to 'public' as $function$
  select s.id, s.legacy_id, s.full_name,
         coalesce(nullif(s.first_name, ''), split_part(s.full_name, ' ', 1)), s.grade
  from public.students s
  where s.withdrawn_on is null
    and not exists (select 1 from public.canteen_no_lunch n where n.student_id = s.id)
    and not exists (select 1 from public.canteen_daily_payers dp where dp.student_id = s.id)
    and not exists (select 1 from public.canteen_passes cp
                    where cp.student_id = s.id and cp.paid and cp.pass_type in ('month', 'term', 'year')
                      and cp.start_date <= p_month + 14 and cp.end_date >= p_month)
  order by s.grade, s.full_name
$function$;

-- 2. Months after a break: the day school resumes, for the email.
alter table public.canteen_reminder_dates add column if not exists resumes_on date;
update public.canteen_reminder_dates set resumes_on = '2027-01-11',
  note_en = ' School resumes on January 11, and all canteen payments must be received before then.'
where for_month = '2027-01-01';

-- 3. The reminder also returns the month, dates, child and grade the email needs.
do $do$
declare f text; r text[]; i int;
begin
  f := pg_get_functiondef('public.canteen_payment_reminder(date,boolean,text)'::regprocedure);
  if position('student_name' in f) > 0 then return; end if;
  r := array[
    'title_fr text, body text, body_fr text)' || chr(10) || ' LANGUAGE', 'title_fr text, body text, body_fr text, for_month date, due_on date, resumes_on date, student_name text, grade text)' || chr(10) || ' LANGUAGE',
    'body_fr text, student_legacy text) on commit drop', 'body_fr text, student_legacy text, student_name text, grade text) on commit drop',
    '      u.legacy_id' || chr(10), '      u.legacy_id, u.full_name, u.grade' || chr(10),
    '''aucun'') || ''.'',' || chr(10) || '      null' || chr(10), '''aucun'') || ''.'',' || chr(10) || '      null, null, null' || chr(10),
    'select o.user_id, o.email, o.parent_name, o.stage, o.title, o.title_fr, o.body, o.body_fr from _out o;', 'select o.user_id, o.email, o.parent_name, o.stage, o.title, o.title_fr, o.body, o.body_fr, m, coalesce(sp.due_on, m + 4), sp.resumes_on, o.student_name, o.grade from _out o order by o.email, o.student_name;'
  ];
  for i in 1..array_length(r, 1) / 2 loop
    if (length(f) - length(replace(f, r[2*i-1], ''))) / length(r[2*i-1]) <> 1 then raise exception 'canteen_payment_reminder changed (%)', i; end if;
    f := replace(f, r[2*i-1], r[2*i]);
  end loop;
  -- Dates the American way in English: January 8.
  f := replace(f, 'due by '' || due || '' '' || m_en', 'due by '' || m_en || '' '' || due');
  f := replace(f, '(due '' || due || '' '' || m_en ||', '(due '' || m_en || '' '' || due ||');
  drop function public.canteen_payment_reminder(date, boolean, text);
  execute f;
end $do$;
revoke all on function public.canteen_payment_reminder(date, boolean, text) from public, anon, authenticated;
grant execute on function public.canteen_payment_reminder(date, boolean, text) to service_role;

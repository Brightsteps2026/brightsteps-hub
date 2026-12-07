-- BrightSteps Hub: Finance, step 3: payroll (Dec 2026)
--
-- Rules calibrated on the school's DAF Expert payslip of September 2026 (every line
-- reproduced to the franc). See the project doc claude/payroll-rules.md.
--   * Employees get a payslip. Part-time specialists (music, PE, swimming, art) get a
--     statement of sessions, paid as service providers: nothing withheld (Myri, 7 Dec 2026).
--   * CMU: the employee only (Myri, 7 Dec 2026).
--   * Lateness and unapproved absences: the Hub suggests, Ms Myriam keeps or cancels (Myri, 7 Dec 2026).
-- Flow: Mr Kouamé prepares the month -> sends it to Ms Myriam -> she approves -> he marks it
-- paid -> each person sees their own payslip or statement in "My payslips".
-- All amounts are computed here in the database, never in the browser.

-- 1. Settings (rates) ----------------------------------------------------------------------

create table if not exists public.payroll_settings (
  id integer primary key default 1 check (id = 1),
  cnps_emp_rate numeric not null default 6.3,
  cnps_er_rate numeric not null default 7.7,
  cnps_ceiling bigint not null default 3375000,
  pf_rate numeric not null default 5.75,        -- family benefits + maternity, school only
  at_rate numeric not null default 3,           -- work accidents, school only
  small_ceiling bigint not null default 75000,  -- ceiling for family benefits and work accidents
  is_er_rate numeric not null default 1.2,      -- employer salary tax
  fdfp_ta_rate numeric not null default 0.4,
  fdfp_tfc_rate numeric not null default 0.6,
  cmu_emp bigint not null default 500,
  cmu_er bigint not null default 500,
  ricf_half_part bigint not null default 5500,  -- ITS tax credit per half part above 1 (max 5 parts)
  its_brackets jsonb not null default '[[75000,0],[240000,16],[800000,21],[2400000,24],[8000000,28],[null,32]]',
  days_basis integer not null default 30,
  hours_basis numeric not null default 173.33,
  salary_category_id uuid references public.finance_categories(id),
  updated_at timestamptz not null default now()
);
insert into public.payroll_settings (id, salary_category_id)
values (1, (select id from public.finance_categories where name = 'Salaries and CNPS' limit 1))
on conflict (id) do nothing;
alter table public.payroll_settings enable row level security;
drop policy if exists "payroll settings: office reads" on public.payroll_settings;
create policy "payroll settings: office reads" on public.payroll_settings for select to authenticated using (public.finance_is_office());
drop policy if exists "payroll settings: office changes" on public.payroll_settings;
create policy "payroll settings: office changes" on public.payroll_settings for update to authenticated using (public.finance_is_office()) with check (public.finance_is_office());

-- 2. People on the payroll -------------------------------------------------------------------

create table if not exists public.payroll_people (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles(id) on delete set null,
  full_name text not null check (length(trim(full_name)) between 1 and 120),
  kind text not null default 'employee' check (kind in ('employee', 'provider')),
  employee_no text,
  position text,
  category_label text,
  category_salary bigint not null default 0 check (category_salary >= 0),
  additional_salary bigint not null default 0 check (additional_salary >= 0),
  transport bigint not null default 30000 check (transport >= 0),
  other_allowance bigint not null default 0 check (other_allowance >= 0),
  other_allowance_label text,
  session_rate bigint not null default 0 check (session_rate >= 0),
  cnps_no text,
  family_parts numeric(3,1) not null default 1 check (family_parts between 1 and 5),
  contract_start date,
  pay_method text not null default 'bank' check (pay_method in ('bank', 'mobile_money', 'cash')),
  pay_account_id uuid references public.finance_accounts(id),
  pay_details text check (pay_details is null or length(pay_details) <= 120),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.payroll_people enable row level security;
drop policy if exists "payroll people: office reads" on public.payroll_people;
create policy "payroll people: office reads" on public.payroll_people for select to authenticated using (public.finance_is_office());
drop policy if exists "payroll people: office adds" on public.payroll_people;
create policy "payroll people: office adds" on public.payroll_people for insert to authenticated with check (public.finance_is_office());
drop policy if exists "payroll people: office changes" on public.payroll_people;
create policy "payroll people: office changes" on public.payroll_people for update to authenticated using (public.finance_is_office()) with check (public.finance_is_office());

-- Everyone on staff with a Hub account, to be completed by Mr Kouamé. Specialists are providers.
insert into public.payroll_people (profile_id, full_name, kind, position)
select p.id, p.full_name,
       case when coalesce(array_length(p.subjects, 1), 0) > 0 then 'provider' else 'employee' end,
       case when coalesce(array_length(p.subjects, 1), 0) > 0 then array_to_string(p.subjects, ', ')
            when p.role = 'learning_assistant' then 'Learning assistant'
            when p.role = 'accountant' then 'Accountant' else 'Teacher' end
from public.profiles p
where p.role in ('teacher', 'learning_assistant', 'accountant') and p.deactivated_at is null
on conflict (profile_id) do nothing;
update public.payroll_people set transport = 0 where kind = 'provider';

-- Ms Grace: from her DAF Expert payslip of September 2026.
update public.payroll_people
   set employee_no = coalesce(employee_no, '001'), position = 'Primary school teacher',
       category_label = coalesce(category_label, 'Agents de maîtrise 8 A'),
       category_salary = case when category_salary = 0 then 135942 else category_salary end,
       additional_salary = case when additional_salary = 0 then 334058 else additional_salary end,
       contract_start = coalesce(contract_start, '2026-09-07')
 where full_name = 'Thairy Ekellem';

-- 3. Salary advances -------------------------------------------------------------------------

create table if not exists public.payroll_advances (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.payroll_people(id) on delete cascade,
  given_on date not null default current_date,
  amount bigint not null check (amount > 0),
  account_id uuid references public.finance_accounts(id),
  note text check (note is null or length(note) <= 300),
  created_by uuid default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now()
);
alter table public.payroll_advances enable row level security;
drop policy if exists "payroll advances: office" on public.payroll_advances;
create policy "payroll advances: office" on public.payroll_advances for all to authenticated
  using (public.finance_is_office()) with check (public.finance_is_office());

-- 4. Monthly runs and their lines ------------------------------------------------------------

create table if not exists public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  period date not null unique check (extract(day from period) = 1),
  status text not null default 'draft' check (status in ('draft', 'review', 'approved', 'paid')),
  pay_date date,
  note text check (note is null or length(note) <= 500),
  created_by uuid default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  paid_by uuid references public.profiles(id),
  paid_at timestamptz
);
alter table public.payroll_runs enable row level security;

create table if not exists public.payroll_lines (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.payroll_runs(id) on delete cascade,
  person_id uuid not null references public.payroll_people(id),
  profile_id uuid references public.profiles(id),
  -- copied from the person when the month is prepared
  full_name text not null,
  kind text not null check (kind in ('employee', 'provider')),
  employee_no text, position text, category_label text, cnps_no text,
  family_parts numeric(3,1) not null default 1,
  contract_start date,
  pay_method text not null default 'bank',
  pay_account_id uuid references public.finance_accounts(id),
  -- inputs (Mr Kouamé)
  days_worked numeric(4,1) not null default 30 check (days_worked between 0 and 31),
  absence_days numeric(4,1) not null default 0 check (absence_days >= 0),  -- from kept suggestions
  category_salary bigint not null default 0,
  additional_salary bigint not null default 0,
  transport bigint not null default 0,
  other_allowance bigint not null default 0,
  other_allowance_label text,
  sessions integer not null default 0 check (sessions >= 0),
  session_rate bigint not null default 0,
  checkin_days integer not null default 0,
  late_deduction bigint not null default 0 check (late_deduction >= 0),     -- from kept suggestions
  advance_recovered bigint not null default 0 check (advance_recovered >= 0),
  other_deduction bigint not null default 0 check (other_deduction >= 0),
  other_deduction_label text,
  -- computed by payroll_line_compute()
  cat_paid bigint not null default 0, add_paid bigint not null default 0,
  transport_paid bigint not null default 0, other_paid bigint not null default 0,
  gross bigint not null default 0, taxable bigint not null default 0,
  its_gross bigint not null default 0, tax_credit bigint not null default 0, its bigint not null default 0,
  cnps_emp bigint not null default 0, cmu_emp bigint not null default 0,
  total_deductions bigint not null default 0, net bigint not null default 0,
  er_cnps bigint not null default 0, er_pf bigint not null default 0, er_at bigint not null default 0,
  er_is bigint not null default 0, er_ta bigint not null default 0, er_tfc bigint not null default 0,
  er_cmu bigint not null default 0, er_total bigint not null default 0,
  slip_no text,
  viewed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (run_id, person_id)
);
create index if not exists payroll_lines_profile on public.payroll_lines (profile_id);
alter table public.payroll_lines enable row level security;

create table if not exists public.payroll_suggestions (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.payroll_runs(id) on delete cascade,
  line_id uuid not null references public.payroll_lines(id) on delete cascade,
  kind text not null check (kind in ('late', 'absence')),
  work_date date,
  minutes integer,
  detail text,
  amount bigint not null default 0,
  days numeric(4,1) not null default 0,
  status text not null default 'suggested' check (status in ('suggested', 'kept', 'cancelled')),
  decided_by uuid references public.profiles(id),
  decided_at timestamptz
);
alter table public.payroll_suggestions enable row level security;

-- Staff see only their own line, and only once the month is paid.
drop policy if exists "payroll runs: office or own paid" on public.payroll_runs;
create policy "payroll runs: office or own paid" on public.payroll_runs for select to authenticated
  using (public.finance_is_office() or (status = 'paid' and exists (
    select 1 from public.payroll_lines l where l.run_id = payroll_runs.id and l.profile_id = auth.uid())));
drop policy if exists "payroll runs: office adds" on public.payroll_runs;
create policy "payroll runs: office adds" on public.payroll_runs for insert to authenticated with check (public.finance_is_office());
drop policy if exists "payroll runs: office changes" on public.payroll_runs;
create policy "payroll runs: office changes" on public.payroll_runs for update to authenticated using (public.finance_is_office()) with check (public.finance_is_office());
drop policy if exists "payroll runs: office deletes drafts" on public.payroll_runs;
create policy "payroll runs: office deletes drafts" on public.payroll_runs for delete to authenticated using (public.finance_is_office() and status = 'draft');

create or replace function public.payroll_run_is_paid(p_run uuid)
returns boolean language sql stable security definer set search_path = public as $fn$
  select exists (select 1 from public.payroll_runs where id = p_run and status = 'paid');
$fn$;
revoke all on function public.payroll_run_is_paid(uuid) from public, anon;
grant execute on function public.payroll_run_is_paid(uuid) to authenticated;

drop policy if exists "payroll lines: office or own paid" on public.payroll_lines;
create policy "payroll lines: office or own paid" on public.payroll_lines for select to authenticated
  using (public.finance_is_office() or (profile_id = auth.uid() and public.payroll_run_is_paid(run_id)));
drop policy if exists "payroll lines: office adds" on public.payroll_lines;
create policy "payroll lines: office adds" on public.payroll_lines for insert to authenticated with check (public.finance_is_office());
drop policy if exists "payroll lines: office changes" on public.payroll_lines;
create policy "payroll lines: office changes" on public.payroll_lines for update to authenticated using (public.finance_is_office()) with check (public.finance_is_office());
drop policy if exists "payroll lines: office deletes" on public.payroll_lines;
create policy "payroll lines: office deletes" on public.payroll_lines for delete to authenticated using (public.finance_is_office());

drop policy if exists "payroll suggestions: office reads" on public.payroll_suggestions;
create policy "payroll suggestions: office reads" on public.payroll_suggestions for select to authenticated using (public.finance_is_office());

-- 5. The calculation --------------------------------------------------------------------------

create or replace function public.payroll_its(p_taxable bigint)
returns numeric language plpgsql stable set search_path = public as $fn$
declare b jsonb := (select its_brackets from public.payroll_settings where id = 1);
  lo numeric := 0; hi numeric; rate numeric; tax numeric := 0; i int;
begin
  for i in 0 .. jsonb_array_length(b) - 1 loop
    hi := nullif(b -> i ->> 0, '')::numeric;
    rate := (b -> i ->> 1)::numeric;
    if p_taxable > lo then
      tax := tax + (least(p_taxable, coalesce(hi, p_taxable)) - lo) * rate / 100;
    end if;
    exit when hi is null;
    lo := hi;
  end loop;
  return tax;
end $fn$;

create or replace function public.payroll_line_compute()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  s public.payroll_settings;
  f numeric;
  run_status text := (select status from public.payroll_runs where id = new.run_id);
  base_cnps bigint; base_small bigint;
begin
  -- Approved or paid months are locked (decisions and the paid step go through the RPCs).
  if tg_op = 'UPDATE' and run_status in ('approved', 'paid') and coalesce(current_setting('payroll.system', true), '') <> 'yes' then
    raise exception 'This month is already approved. Ask Ms Myriam to reopen it first.';
  end if;
  if tg_op = 'INSERT' and run_status in ('approved', 'paid') then
    raise exception 'This month is already approved.';
  end if;
  select * into s from public.payroll_settings where id = 1;
  new.updated_at := now();

  if new.kind = 'provider' then
    new.cat_paid := 0; new.add_paid := 0; new.transport_paid := 0; new.other_paid := 0;
    new.gross := new.sessions * new.session_rate;
    new.taxable := 0; new.its_gross := 0; new.tax_credit := 0; new.its := 0;
    new.cnps_emp := 0; new.cmu_emp := 0;
    new.er_cnps := 0; new.er_pf := 0; new.er_at := 0; new.er_is := 0; new.er_ta := 0; new.er_tfc := 0; new.er_cmu := 0;
    new.late_deduction := 0; new.absence_days := 0;
  else
    f := greatest(0, least(1, (new.days_worked - new.absence_days) / s.days_basis));
    new.cat_paid := ceil(new.category_salary * f);
    new.add_paid := ceil(new.additional_salary * f);
    new.transport_paid := ceil(new.transport * f);
    new.other_paid := ceil(new.other_allowance * f);
    new.taxable := greatest(0, new.cat_paid + new.add_paid + new.other_paid - new.late_deduction);
    new.gross := new.taxable + new.transport_paid;
    new.its_gross := round(public.payroll_its(new.taxable));
    new.tax_credit := least(new.its_gross, ((least(new.family_parts, 5) - 1) * 2)::bigint * s.ricf_half_part);
    new.its := new.its_gross - new.tax_credit;
    base_cnps := least(new.taxable, s.cnps_ceiling);
    base_small := least(new.taxable, s.small_ceiling);
    new.cnps_emp := ceil(base_cnps * s.cnps_emp_rate / 100);
    new.cmu_emp := case when new.taxable > 0 then s.cmu_emp else 0 end;
    new.er_cnps := ceil(base_cnps * s.cnps_er_rate / 100);
    new.er_pf := ceil(base_small * s.pf_rate / 100);
    new.er_at := ceil(base_small * s.at_rate / 100);
    new.er_is := round(new.taxable * s.is_er_rate / 100);
    new.er_ta := ceil(new.taxable * s.fdfp_ta_rate / 100);
    new.er_tfc := ceil(new.taxable * s.fdfp_tfc_rate / 100);
    new.er_cmu := case when new.taxable > 0 then s.cmu_er else 0 end;
  end if;
  new.total_deductions := new.its + new.cnps_emp + new.cmu_emp + new.advance_recovered + new.other_deduction;
  new.net := new.gross - new.total_deductions;
  new.er_total := new.er_cnps + new.er_pf + new.er_at + new.er_is + new.er_ta + new.er_tfc + new.er_cmu;
  return new;
end $fn$;
drop trigger if exists payroll_line_compute on public.payroll_lines;
create trigger payroll_line_compute before insert or update on public.payroll_lines
  for each row execute function public.payroll_line_compute();

-- 6. Preparing a month -----------------------------------------------------------------------

create or replace function public.payroll_make_suggestions(p_run uuid)
returns void language plpgsql volatile security definer set search_path = public as $fn$
declare
  r public.payroll_runs := (select x from public.payroll_runs x where x.id = p_run);
  s public.payroll_settings := (select x from public.payroll_settings x where x.id = 1);
  m_end date;
begin
  m_end := (r.period + interval '1 month' - interval '1 day')::date;
  delete from public.payroll_suggestions where run_id = p_run and status = 'suggested';
  -- Lateness: one suggestion per person for the month.
  insert into public.payroll_suggestions (run_id, line_id, kind, minutes, detail, amount)
  select p_run, l.id, 'late', sum(a.minutes_late)::int,
         string_agg(to_char(a.work_date, 'Dy DD Mon') || ' (' || a.minutes_late || ' min)', ', ' order by a.work_date),
         round((l.category_salary + l.additional_salary + l.other_allowance) / s.hours_basis * sum(a.minutes_late) / 60)
  from public.payroll_lines l
  join public.staff_attendance a on a.staff_id = l.profile_id
  where l.run_id = p_run and l.kind = 'employee' and a.work_date between r.period and m_end
    and coalesce(a.minutes_late, 0) > 0
    and not exists (select 1 from public.payroll_suggestions x where x.line_id = l.id and x.kind = 'late' and x.status <> 'suggested')
  group by l.id, l.category_salary, l.additional_salary, l.other_allowance;
  -- Absences without approved leave: one suggestion per day.
  insert into public.payroll_suggestions (run_id, line_id, kind, work_date, detail, days)
  select p_run, l.id, 'absence', a.work_date, 'Absent, no approved leave', 1
  from public.payroll_lines l
  join public.staff_attendance a on a.staff_id = l.profile_id
  where l.run_id = p_run and l.kind = 'employee' and a.work_date between r.period and m_end and a.status = 'absent'
    and not exists (select 1 from public.leave_requests q where q.teacher_id = l.profile_id and q.status = 'approved'
                    and a.work_date between q.start_date and q.end_date)
    and not exists (select 1 from public.payroll_suggestions x where x.line_id = l.id and x.kind = 'absence' and x.work_date = a.work_date);
end $fn$;
revoke all on function public.payroll_make_suggestions(uuid) from public, anon, authenticated;

create or replace function public.payroll_create_run(p_period date)
returns uuid language plpgsql volatile security definer set search_path = public as $fn$
declare
  rid uuid;
  per date := date_trunc('month', p_period)::date;
  m_end date := (date_trunc('month', p_period) + interval '1 month' - interval '1 day')::date;
begin
  if not public.finance_is_office() then raise exception 'Not allowed'; end if;
  if exists (select 1 from public.payroll_runs where period = per) then raise exception 'This month already exists'; end if;
  insert into public.payroll_runs (period) values (per) returning id into rid;
  insert into public.payroll_lines (run_id, person_id, profile_id, full_name, kind, employee_no, position, category_label,
    cnps_no, family_parts, contract_start, pay_method, pay_account_id, days_worked, category_salary, additional_salary,
    transport, other_allowance, other_allowance_label, session_rate, checkin_days, sessions)
  select rid, p.id, p.profile_id, p.full_name, p.kind, p.employee_no, p.position, p.category_label,
    p.cnps_no, p.family_parts, p.contract_start, p.pay_method, p.pay_account_id,
    -- Started during the month: days from the start date (30-day month).
    case when p.contract_start > per and p.contract_start <= m_end then greatest(0, 30 - extract(day from p.contract_start)::int + 1) else 30 end,
    p.category_salary, p.additional_salary, p.transport, p.other_allowance, p.other_allowance_label, p.session_rate,
    coalesce(ci.days, 0), case when p.kind = 'provider' then coalesce(ci.days, 0) else 0 end
  from public.payroll_people p
  left join lateral (
    select count(distinct a.work_date)::int as days from public.staff_attendance a
    where a.staff_id = p.profile_id and a.work_date between per and m_end and a.check_in_at is not null
  ) ci on true
  where p.active and (p.contract_start is null or p.contract_start <= m_end);
  perform public.payroll_make_suggestions(rid);
  return rid;
end $fn$;
revoke all on function public.payroll_create_run(date) from public, anon;
grant execute on function public.payroll_create_run(date) to authenticated;

-- Copy changes made to people's pay settings into a month that is still being prepared.
create or replace function public.payroll_refresh_run(p_run uuid)
returns void language plpgsql volatile security definer set search_path = public as $fn$
begin
  if not public.finance_is_office() then raise exception 'Not allowed'; end if;
  if (select status from public.payroll_runs where id = p_run) not in ('draft', 'review') then raise exception 'This month is already approved'; end if;
  update public.payroll_lines l set
    full_name = p.full_name, kind = p.kind, employee_no = p.employee_no, position = p.position, category_label = p.category_label,
    cnps_no = p.cnps_no, family_parts = p.family_parts, contract_start = p.contract_start, pay_method = p.pay_method,
    pay_account_id = p.pay_account_id, category_salary = p.category_salary, additional_salary = p.additional_salary,
    transport = p.transport, other_allowance = p.other_allowance, other_allowance_label = p.other_allowance_label,
    session_rate = p.session_rate
  from public.payroll_people p where l.run_id = p_run and l.person_id = p.id;
  perform public.payroll_make_suggestions(p_run);
end $fn$;
revoke all on function public.payroll_refresh_run(uuid) from public, anon;
grant execute on function public.payroll_refresh_run(uuid) to authenticated;

-- 7. Deciding suggestions (Ms Myriam) ---------------------------------------------------------

create or replace function public.payroll_decide_suggestion(p_id uuid, p_keep boolean, p_amount bigint default null)
returns void language plpgsql volatile security definer set search_path = public as $fn$
declare sg public.payroll_suggestions; st text;
begin
  if not public.finance_is_approver() then raise exception 'Only Ms Myriam decides deductions'; end if;
  select * into sg from public.payroll_suggestions where id = p_id;
  if not found then raise exception 'Not found'; end if;
  select status into st from public.payroll_runs where id = sg.run_id;
  if st not in ('draft', 'review') then raise exception 'This month is already approved'; end if;
  update public.payroll_suggestions
     set status = case when p_keep then 'kept' else 'cancelled' end,
         amount = case when p_keep and sg.kind = 'late' and p_amount is not null then greatest(0, p_amount) else amount end,
         decided_by = auth.uid(), decided_at = now()
   where id = p_id;
  update public.payroll_lines l set
    late_deduction = coalesce((select sum(amount) from public.payroll_suggestions where line_id = l.id and kind = 'late' and status = 'kept'), 0),
    absence_days = coalesce((select sum(days) from public.payroll_suggestions where line_id = l.id and kind = 'absence' and status = 'kept'), 0)
  where l.id = sg.line_id;
end $fn$;
revoke all on function public.payroll_decide_suggestion(uuid, boolean, bigint) from public, anon;
grant execute on function public.payroll_decide_suggestion(uuid, boolean, bigint) to authenticated;

-- 8. Moving a month along ---------------------------------------------------------------------

create or replace function public.payroll_set_status(p_run uuid, p_action text, p_pay_date date default null)
returns void language plpgsql volatile security definer set search_path = public as $fn$
declare r public.payroll_runs; open_count int; per_label text; n int := 0; ln record;
begin
  if not public.finance_is_office() then raise exception 'Not allowed'; end if;
  select * into r from public.payroll_runs where id = p_run for update;
  if not found then raise exception 'Not found'; end if;
  per_label := to_char(r.period, 'FMMonth YYYY');
  perform set_config('payroll.system', 'yes', true);

  if p_action = 'send' then
    if r.status <> 'draft' then raise exception 'Only a month being prepared can be sent'; end if;
    update public.payroll_runs set status = 'review', sent_at = now() where id = p_run;
    insert into public.notifications (user_id, kind, title, body)
    select f.user_id, 'finance', 'Payroll to approve: ' || per_label,
           'Mr Kouamé has prepared the ' || per_label || ' payroll. Open Finance > Payroll to review the suggested deductions and approve it.'
    from public.finance_office f where f.approver and f.user_id is distinct from auth.uid();

  elsif p_action = 'approve' then
    if not public.finance_is_approver() then raise exception 'Only Ms Myriam approves the payroll'; end if;
    if r.status not in ('draft', 'review') then raise exception 'Already approved'; end if;
    select count(*) into open_count from public.payroll_suggestions where run_id = p_run and status = 'suggested';
    if open_count > 0 then raise exception 'Keep or cancel the % suggested deduction(s) first', open_count; end if;
    update public.payroll_runs set status = 'approved', approved_by = auth.uid(), approved_at = now() where id = p_run;
    insert into public.notifications (user_id, kind, title, body)
    select f.user_id, 'finance', 'Payroll approved: ' || per_label,
           'Ms Myriam approved the ' || per_label || ' payroll. Pay it, then mark it paid in Finance > Payroll so payslips reach staff.'
    from public.finance_office f where not f.approver;

  elsif p_action = 'reopen' then
    if not public.finance_is_approver() then raise exception 'Only Ms Myriam can reopen the payroll'; end if;
    if r.status <> 'approved' then raise exception 'Only an approved, unpaid month can be reopened'; end if;
    update public.payroll_runs set status = 'draft', approved_by = null, approved_at = null where id = p_run;

  elsif p_action = 'paid' then
    if r.status <> 'approved' then raise exception 'Ms Myriam must approve the payroll first'; end if;
    update public.payroll_runs set status = 'paid', pay_date = coalesce(p_pay_date, current_date), paid_by = auth.uid(), paid_at = now() where id = p_run;
    for ln in select id from public.payroll_lines where run_id = p_run order by kind, full_name loop
      n := n + 1;
      update public.payroll_lines set slip_no = to_char(r.period, 'YYYY-MM') || '-' || lpad(n::text, 2, '0') where id = ln.id;
    end loop;
    insert into public.notifications (user_id, kind, title, body)
    select l.profile_id, 'payslip',
           case when l.kind = 'provider' then 'Your statement for ' else 'Your payslip for ' end || per_label,
           case when l.kind = 'provider' then 'Your statement of sessions' else 'Your payslip' end || ' for ' || per_label || ' is ready. Open My payslips on the Hub to see or print it.'
    from public.payroll_lines l where l.run_id = p_run and l.profile_id is not null;
  else
    raise exception 'Unknown action';
  end if;
  perform set_config('payroll.system', '', true);
end $fn$;
revoke all on function public.payroll_set_status(uuid, text, date) from public, anon;
grant execute on function public.payroll_set_status(uuid, text, date) to authenticated;

-- Staff mark their own payslip as seen.
create or replace function public.payroll_mark_viewed(p_line uuid)
returns void language plpgsql volatile security definer set search_path = public as $fn$
begin
  perform set_config('payroll.system', 'yes', true);
  update public.payroll_lines set viewed_at = coalesce(viewed_at, now())
   where id = p_line and profile_id = auth.uid() and public.payroll_run_is_paid(run_id);
  perform set_config('payroll.system', '', true);
end $fn$;
revoke all on function public.payroll_mark_viewed(uuid) from public, anon;
grant execute on function public.payroll_mark_viewed(uuid) to authenticated;

-- Year-to-date totals for one payslip (the person sees their own, the office sees all).
create or replace function public.payroll_ytd(p_line uuid)
returns table (gross bigint, taxable bigint, its bigint, cnps_emp bigint, cmu_emp bigint, er_total bigint, net bigint)
language sql stable security definer set search_path = public as $fn$
  with me as (
    select l.person_id, r.period from public.payroll_lines l join public.payroll_runs r on r.id = l.run_id
    where l.id = p_line and (public.finance_is_office() or (l.profile_id = auth.uid() and r.status = 'paid'))
  )
  select sum(l.gross)::bigint, sum(l.taxable)::bigint, sum(l.its)::bigint, sum(l.cnps_emp)::bigint,
         sum(l.cmu_emp)::bigint, sum(l.er_total)::bigint, sum(l.net)::bigint
  from public.payroll_lines l join public.payroll_runs r on r.id = l.run_id, me
  where l.person_id = me.person_id and r.status = 'paid'
    and r.period between date_trunc('year', me.period)::date and me.period;
$fn$;
revoke all on function public.payroll_ytd(uuid) from public, anon;
grant execute on function public.payroll_ytd(uuid) to authenticated;

-- Advance balances: given minus recovered in paid months.
create or replace function public.payroll_advance_balances()
returns table (person_id uuid, given bigint, recovered bigint, outstanding bigint)
language sql stable security definer set search_path = public as $fn$
  select p.id, coalesce(g.total, 0)::bigint, coalesce(rc.total, 0)::bigint, (coalesce(g.total, 0) - coalesce(rc.total, 0))::bigint
  from public.payroll_people p
  left join (select person_id, sum(amount) total from public.payroll_advances group by person_id) g on g.person_id = p.id
  left join (select l.person_id, sum(l.advance_recovered) total from public.payroll_lines l
             join public.payroll_runs r on r.id = l.run_id and r.status = 'paid' group by l.person_id) rc on rc.person_id = p.id
  where public.finance_is_office() and (g.total is not null or rc.total is not null);
$fn$;
revoke all on function public.payroll_advance_balances() from public, anon;
grant execute on function public.payroll_advance_balances() to authenticated;

-- 9. Salaries in the Finance totals and the budget --------------------------------------------
-- Paid months count as spending on their pay date: gross pay plus the school's charges.

create or replace function public.finance_spent_by_category(p_from date, p_to date)
returns table (category_id uuid, amount bigint)
language sql stable security definer set search_path = public as $fn$
  select x.category_id, sum(x.amount)::bigint from (
    select e.category_id, e.amount from public.finance_expenses e
    where e.expense_date between p_from and p_to and e.status in ('recorded', 'approved')
    union all
    select (select salary_category_id from public.payroll_settings where id = 1), (l.gross + l.er_total)
    from public.payroll_lines l join public.payroll_runs r on r.id = l.run_id
    where r.status = 'paid' and r.pay_date between p_from and p_to
  ) x
  where public.finance_is_office() and x.category_id is not null
  group by x.category_id;
$fn$;
revoke all on function public.finance_spent_by_category(date, date) from public, anon;
grant execute on function public.finance_spent_by_category(date, date) to authenticated;

create or replace function public.finance_money_out(p_from date, p_to date)
returns table (month text, category_id uuid, amount bigint)
language sql stable security definer set search_path = public as $fn$
  select to_char(x.d, 'YYYY-MM'), x.category_id, sum(x.amount)::bigint from (
    select e.expense_date as d, e.category_id, e.amount from public.finance_expenses e
    where e.expense_date between p_from and p_to and e.status in ('recorded', 'approved')
    union all
    select r.pay_date, (select salary_category_id from public.payroll_settings where id = 1), (l.gross + l.er_total)
    from public.payroll_lines l join public.payroll_runs r on r.id = l.run_id
    where r.status = 'paid' and r.pay_date between p_from and p_to
  ) x
  where public.finance_is_office()
  group by 1, 2;
$fn$;
revoke all on function public.finance_money_out(date, date) from public, anon;
grant execute on function public.finance_money_out(date, date) to authenticated;

-- Guards: a month's status only changes through payroll_set_status; lines of an approved
-- or paid month cannot be deleted.
create or replace function public.payroll_run_guard()
returns trigger language plpgsql security definer set search_path = public as $fn$
begin
  if tg_op = 'UPDATE' and coalesce(current_setting('payroll.system', true), '') <> 'yes'
     and (new.status, new.approved_by, new.approved_at, new.paid_by, new.paid_at, new.pay_date, new.period)
         is distinct from (old.status, old.approved_by, old.approved_at, old.paid_by, old.paid_at, old.pay_date, old.period) then
    raise exception 'Use the buttons on the payroll month to change its status';
  end if;
  if tg_op = 'INSERT' then
    new.status := 'draft'; new.approved_by := null; new.approved_at := null; new.paid_by := null; new.paid_at := null;
  end if;
  return new;
end $fn$;
drop trigger if exists payroll_run_guard on public.payroll_runs;
create trigger payroll_run_guard before insert or update on public.payroll_runs
  for each row execute function public.payroll_run_guard();

create or replace function public.payroll_line_delete_guard()
returns trigger language plpgsql security definer set search_path = public as $fn$
begin
  if (select status from public.payroll_runs where id = old.run_id) in ('approved', 'paid') then
    raise exception 'This month is already approved';
  end if;
  return old;
end $fn$;
drop trigger if exists payroll_line_delete_guard on public.payroll_lines;
create trigger payroll_line_delete_guard before delete on public.payroll_lines
  for each row execute function public.payroll_line_delete_guard();

-- 10. History and private trigger functions ---------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['payroll_people', 'payroll_runs', 'payroll_advances', 'payroll_settings'] loop
    execute format('drop trigger if exists finance_log_change on public.%I', t);
  end loop;
  foreach t in array array['payroll_people', 'payroll_runs', 'payroll_advances'] loop
    execute format('create trigger finance_log_change after insert or update or delete on public.%I for each row execute function public.finance_log_change()', t);
  end loop;
end $$;

revoke all on function public.payroll_line_compute() from public, anon, authenticated;
revoke all on function public.payroll_run_guard() from public, anon, authenticated;
revoke all on function public.payroll_line_delete_guard() from public, anon, authenticated;
revoke all on function public.payroll_its(bigint) from public, anon;

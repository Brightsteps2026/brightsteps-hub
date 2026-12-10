-- BrightSteps Hub: payroll that Mr Kouamé can shape himself (10 Dec 2026)
-- Myri: "Mr Kouamé should be able to enter, remove, edit, do whatever he wants" on payroll and the payslip.
--  * Rates: all editable in Payroll > Rates and payslip (payroll_settings, office can already update).
--  * Extra lines: any number of lines, each an earning (taxed or not), a deduction, or a school charge.
--      - regular ones on the person (payroll_people.extras), copied into each month,
--      - one-month ones on the month's line (payroll_lines.extras).
--  * Overrides: any calculated amount can be replaced by hand for one month (payroll_lines.overrides).
--  * Payslip layout: what is shown (calculation column, school charges, year to date, signature lines, a note).
--    Staff read these options through payroll_slip_options() to print their own payslip.
-- Line extras format: [{"label": "Bonus", "type": "earning_taxed" | "earning_untaxed" | "deduction" | "school", "amount": 10000}]

alter table public.payroll_settings add column if not exists slip_show_how boolean not null default false;
alter table public.payroll_settings add column if not exists slip_show_school boolean not null default false;
alter table public.payroll_settings add column if not exists slip_show_ytd boolean not null default true;
alter table public.payroll_settings add column if not exists slip_show_signatures boolean not null default false;
alter table public.payroll_settings add column if not exists slip_note text;

alter table public.payroll_people add column if not exists extras jsonb not null default '[]'::jsonb;
alter table public.payroll_lines add column if not exists person_extras jsonb not null default '[]'::jsonb;
alter table public.payroll_lines add column if not exists extras jsonb not null default '[]'::jsonb;
alter table public.payroll_lines add column if not exists overrides jsonb not null default '{}'::jsonb;

create or replace function public.payroll_slip_options()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('show_how', slip_show_how, 'show_school', slip_show_school, 'show_ytd', slip_show_ytd,
    'show_signatures', slip_show_signatures, 'note', slip_note) from public.payroll_settings where id = 1;
$$;
grant execute on function public.payroll_slip_options() to authenticated;

-- Sum of extra lines of one type.
create or replace function public.payroll_extras_sum(p_a jsonb, p_b jsonb, p_type text)
returns bigint language sql immutable as $$
  select coalesce(sum(round((x->>'amount')::numeric)), 0)::bigint
  from jsonb_array_elements(coalesce(p_a, '[]'::jsonb) || coalesce(p_b, '[]'::jsonb)) x
  where x->>'type' = p_type and (x->>'amount') ~ '^-?[0-9]+(\.[0-9]+)?$';
$$;

create or replace function public.payroll_line_compute()
returns trigger language plpgsql security definer set search_path = public as $function$
declare
  s public.payroll_settings;
  f numeric;
  run_status text := (select status from public.payroll_runs where id = new.run_id);
  base_cnps bigint; base_small bigint;
  o jsonb := coalesce(new.overrides, '{}'::jsonb);
  e_tax bigint; e_untax bigint; e_ded bigint; e_school bigint;
begin
  if tg_op = 'UPDATE' and run_status in ('approved', 'paid') and coalesce(current_setting('payroll.system', true), '') <> 'yes' then
    raise exception 'This month is already approved. Ask Ms Myriam to reopen it first.';
  end if;
  if tg_op = 'INSERT' and run_status in ('approved', 'paid') then
    raise exception 'This month is already approved.';
  end if;
  select * into s from public.payroll_settings where id = 1;
  new.updated_at := now();
  e_tax := public.payroll_extras_sum(new.person_extras, new.extras, 'earning_taxed');
  e_untax := public.payroll_extras_sum(new.person_extras, new.extras, 'earning_untaxed');
  e_ded := public.payroll_extras_sum(new.person_extras, new.extras, 'deduction');
  e_school := public.payroll_extras_sum(new.person_extras, new.extras, 'school');

  if new.kind = 'provider' then
    new.cat_paid := 0; new.add_paid := 0; new.transport_paid := 0; new.other_paid := 0;
    new.gross := coalesce((o->>'gross')::bigint, new.sessions * new.session_rate + e_tax + e_untax);
    new.taxable := 0; new.its_gross := 0; new.tax_credit := 0; new.its := 0;
    new.cnps_emp := 0; new.cmu_emp := 0;
    new.er_cnps := 0; new.er_pf := 0; new.er_at := 0; new.er_is := 0; new.er_ta := 0; new.er_tfc := 0; new.er_cmu := 0;
    new.late_deduction := 0; new.absence_days := 0;
  else
    f := greatest(0, least(1, (new.days_worked - new.absence_days) / s.days_basis));
    new.cat_paid := coalesce((o->>'cat_paid')::bigint, ceil(new.category_salary * f));
    new.add_paid := coalesce((o->>'add_paid')::bigint, ceil(new.additional_salary * f));
    new.transport_paid := coalesce((o->>'transport_paid')::bigint, ceil(new.transport * f));
    new.other_paid := coalesce((o->>'other_paid')::bigint, ceil(new.other_allowance * f));
    new.taxable := coalesce((o->>'taxable')::bigint, greatest(0, new.cat_paid + new.add_paid + new.other_paid + e_tax - new.late_deduction));
    new.gross := coalesce((o->>'gross')::bigint, new.taxable + new.transport_paid + e_untax);
    new.its_gross := coalesce((o->>'its_gross')::bigint, round(public.payroll_its(new.taxable)));
    new.tax_credit := coalesce((o->>'tax_credit')::bigint, least(new.its_gross, ((least(new.family_parts, 5) - 1) * 2)::bigint * s.ricf_half_part));
    new.its := new.its_gross - new.tax_credit;
    base_cnps := least(new.taxable, s.cnps_ceiling);
    base_small := least(new.taxable, s.small_ceiling);
    new.cnps_emp := coalesce((o->>'cnps_emp')::bigint, ceil(base_cnps * s.cnps_emp_rate / 100));
    new.cmu_emp := coalesce((o->>'cmu_emp')::bigint, case when new.taxable > 0 then s.cmu_emp else 0 end);
    new.er_cnps := coalesce((o->>'er_cnps')::bigint, ceil(base_cnps * s.cnps_er_rate / 100));
    new.er_pf := coalesce((o->>'er_pf')::bigint, ceil(base_small * s.pf_rate / 100));
    new.er_at := coalesce((o->>'er_at')::bigint, ceil(base_small * s.at_rate / 100));
    new.er_is := coalesce((o->>'er_is')::bigint, round(new.taxable * s.is_er_rate / 100));
    new.er_ta := coalesce((o->>'er_ta')::bigint, ceil(new.taxable * s.fdfp_ta_rate / 100));
    new.er_tfc := coalesce((o->>'er_tfc')::bigint, ceil(new.taxable * s.fdfp_tfc_rate / 100));
    new.er_cmu := coalesce((o->>'er_cmu')::bigint, case when new.taxable > 0 then s.cmu_er else 0 end);
  end if;
  new.total_deductions := new.its + new.cnps_emp + new.cmu_emp + new.advance_recovered + new.other_deduction + e_ded;
  new.net := new.gross - new.total_deductions;
  new.er_total := new.er_cnps + new.er_pf + new.er_at + new.er_is + new.er_ta + new.er_tfc + new.er_cmu + e_school;
  return new;
end $function$;

-- Regular extra lines go into each new month, and are refreshed with "Update".
create or replace function public.payroll_create_run(p_period date)
returns uuid language plpgsql security definer set search_path = public as $function$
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
    transport, other_allowance, other_allowance_label, session_rate, checkin_days, sessions, person_extras)
  select rid, p.id, p.profile_id, p.full_name, p.kind, p.employee_no, p.position, p.category_label,
    p.cnps_no, p.family_parts, p.contract_start, p.pay_method, p.pay_account_id,
    case when p.contract_start > per and p.contract_start <= m_end then greatest(0, 30 - extract(day from p.contract_start)::int + 1) else 30 end,
    p.category_salary, p.additional_salary, p.transport, p.other_allowance, p.other_allowance_label, p.session_rate,
    coalesce(ci.days, 0), case when p.kind = 'provider' then coalesce(ci.days, 0) else 0 end, coalesce(p.extras, '[]'::jsonb)
  from public.payroll_people p
  left join lateral (
    select count(distinct a.work_date)::int as days from public.staff_attendance a
    where a.staff_id = p.profile_id and a.work_date between per and m_end and a.check_in_at is not null
  ) ci on true
  where p.active and (p.contract_start is null or p.contract_start <= m_end);
  perform public.payroll_make_suggestions(rid);
  return rid;
end $function$;

create or replace function public.payroll_refresh_run(p_run uuid)
returns void language plpgsql security definer set search_path = public as $function$
begin
  if not public.finance_is_office() then raise exception 'Not allowed'; end if;
  if (select status from public.payroll_runs where id = p_run) not in ('draft', 'review') then raise exception 'This month is already approved'; end if;
  update public.payroll_lines l set
    full_name = p.full_name, kind = p.kind, employee_no = p.employee_no, position = p.position, category_label = p.category_label,
    cnps_no = p.cnps_no, family_parts = p.family_parts, contract_start = p.contract_start, pay_method = p.pay_method,
    pay_account_id = p.pay_account_id, category_salary = p.category_salary, additional_salary = p.additional_salary,
    transport = p.transport, other_allowance = p.other_allowance, other_allowance_label = p.other_allowance_label,
    session_rate = p.session_rate, person_extras = coalesce(p.extras, '[]'::jsonb)
  from public.payroll_people p where l.run_id = p_run and l.person_id = p.id;
  perform public.payroll_make_suggestions(p_run);
end $function$;

-- BrightSteps Hub: Finance, step 4: the books (Dec 2026)
--
-- Double-entry books on the SYSCOHADA chart, built from what is already on the Hub:
--   * expenses (recorded or approved)             Debit expense account / Credit money account
--   * School fees receipts, Canteen and bus payments Debit money account / Credit income account
--   * paid payroll months                           salaries, charges, withholdings, net paid
--   * salary advances                               Debit 421 / Credit money account
--   * manual entries by Mr Kouamé (opening balances, transfers, bank fees, corrections)
-- Account numbers are to be confirmed by Mr Kouamé (editable in Books > Chart of accounts).
-- A closed month cannot be changed; only Ms Myriam can reopen it, with a reason.

-- 1. Chart of accounts ------------------------------------------------------------------------

create table if not exists public.finance_chart (
  code text primary key check (code ~ '^[0-9]{2,8}$'),
  name text not null check (length(trim(name)) between 1 and 120),
  active boolean not null default true
);
alter table public.finance_chart enable row level security;
drop policy if exists "chart: office" on public.finance_chart;
create policy "chart: office" on public.finance_chart for all to authenticated
  using (public.finance_is_office()) with check (public.finance_is_office());

insert into public.finance_chart (code, name) values
  ('101', 'Share capital'), ('121', 'Retained earnings'),
  ('401', 'Suppliers'), ('411', 'Families (customers)'),
  ('421', 'Staff, advances'), ('422', 'Staff, salaries to pay'),
  ('431', 'CNPS (social security)'), ('447', 'State, taxes withheld on salaries'),
  ('471', 'Suspense: to allocate'),
  ('521', 'Bank'), ('571', 'Cash'),
  ('601', 'Purchases of goods'), ('604', 'Consumable supplies'),
  ('6051', 'Water'), ('6052', 'Electricity'), ('6053', 'Other energy (fuel)'), ('6055', 'Office supplies'),
  ('622', 'Rent and rental charges'), ('6222', 'Building rent'),
  ('624', 'Maintenance and repairs'), ('628', 'Telecommunications'),
  ('631', 'Bank fees'), ('632', 'Fees paid to service providers'), ('633', 'Staff training'),
  ('641', 'Taxes on salaries (employer)'),
  ('661', 'Salaries, national staff'), ('663', 'Flat-rate allowances (transport)'), ('664', 'Social charges (employer)'),
  ('701', 'Sales of goods (uniforms)'), ('706', 'Services sold (tuition, canteen, transport)'), ('707', 'Other income')
on conflict (code) do nothing;

-- 2. Where money in is posted -------------------------------------------------------------------

-- Income source -> income account.
create table if not exists public.finance_income_map (
  source text primary key,
  account_code text references public.finance_chart(code)
);
insert into public.finance_income_map (source, account_code) values
  ('Tuition', '706'), ('Registration', '706'), ('Canteen', '706'), ('Transport', '706'), ('Uniforms', '701'), ('Other', '707')
on conflict (source) do nothing;

-- How money came in -> which money account. Payment methods on School fees receipts, plus
-- 'Canteen passes' and 'School bus payments', which have no method on the Hub.
create table if not exists public.finance_method_map (
  method text primary key,
  account_id uuid references public.finance_accounts(id)
);
insert into public.finance_method_map (method, account_id)
select m, (select id from public.finance_accounts where name = a limit 1)
from (values ('Cash', 'Cash box'), ('Wave', 'Wave'), ('Orange Money', 'Orange Money'), ('Bank transfer', 'Bank account'),
             ('Cheque', 'Bank account'), ('Canteen passes', 'Cash box'), ('School bus payments', 'Cash box')) v(m, a)
on conflict (method) do nothing;

alter table public.finance_income_map enable row level security;
alter table public.finance_method_map enable row level security;
drop policy if exists "income map: office" on public.finance_income_map;
create policy "income map: office" on public.finance_income_map for all to authenticated using (public.finance_is_office()) with check (public.finance_is_office());
drop policy if exists "method map: office" on public.finance_method_map;
create policy "method map: office" on public.finance_method_map for all to authenticated using (public.finance_is_office()) with check (public.finance_is_office());

-- 3. Manual journal entries -----------------------------------------------------------------------

create table if not exists public.finance_journal_entries (
  id uuid primary key default gen_random_uuid(),
  entry_date date not null,
  journal text not null default 'Miscellaneous' check (journal in ('Opening', 'Bank', 'Cash', 'Mobile money', 'Miscellaneous')),
  description text not null check (length(trim(description)) between 1 and 200),
  created_by uuid default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now()
);
create table if not exists public.finance_journal_lines (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.finance_journal_entries(id) on delete cascade,
  account_code text references public.finance_chart(code),
  money_account_id uuid references public.finance_accounts(id),
  debit bigint not null default 0 check (debit >= 0),
  credit bigint not null default 0 check (credit >= 0),
  check ((account_code is null) <> (money_account_id is null)),
  check ((debit > 0) <> (credit > 0))
);
alter table public.finance_journal_entries enable row level security;
alter table public.finance_journal_lines enable row level security;
drop policy if exists "journal: office reads" on public.finance_journal_entries;
create policy "journal: office reads" on public.finance_journal_entries for select to authenticated using (public.finance_is_office());
drop policy if exists "journal: office deletes" on public.finance_journal_entries;
create policy "journal: office deletes" on public.finance_journal_entries for delete to authenticated using (public.finance_is_office());
drop policy if exists "journal lines: office reads" on public.finance_journal_lines;
create policy "journal lines: office reads" on public.finance_journal_lines for select to authenticated using (public.finance_is_office());
-- Entries are written only through finance_save_entry, which checks that they balance.

-- 4. Closed months ---------------------------------------------------------------------------------

create table if not exists public.finance_closed_months (
  month date primary key check (extract(day from month) = 1),
  closed_by uuid references public.profiles(id),
  closed_at timestamptz not null default now(),
  reopened_by uuid references public.profiles(id),
  reopened_at timestamptz,
  reopen_reason text
);
alter table public.finance_closed_months enable row level security;
drop policy if exists "closed months: office reads" on public.finance_closed_months;
create policy "closed months: office reads" on public.finance_closed_months for select to authenticated using (public.finance_is_office());

create or replace function public.finance_is_closed(p_date date)
returns boolean language sql stable security definer set search_path = public as $fn$
  select p_date is not null and exists (select 1 from public.finance_closed_months
    where month = date_trunc('month', p_date)::date and reopened_at is null);
$fn$;
revoke all on function public.finance_is_closed(date) from public, anon;
grant execute on function public.finance_is_closed(date) to authenticated;

create or replace function public.finance_close_month(p_month date, p_close boolean, p_reason text default null)
returns void language plpgsql volatile security definer set search_path = public as $fn$
declare m date := date_trunc('month', p_month)::date;
begin
  if not public.finance_is_office() then raise exception 'Not allowed'; end if;
  if p_close then
    insert into public.finance_closed_months (month, closed_by) values (m, auth.uid())
    on conflict (month) do update set closed_by = auth.uid(), closed_at = now(), reopened_by = null, reopened_at = null, reopen_reason = null;
  else
    if not public.finance_is_approver() then raise exception 'Only Ms Myriam can reopen a closed month'; end if;
    if coalesce(trim(p_reason), '') = '' then raise exception 'Give a reason for reopening'; end if;
    update public.finance_closed_months set reopened_by = auth.uid(), reopened_at = now(), reopen_reason = left(trim(p_reason), 300)
     where month = m and reopened_at is null;
    if not found then raise exception 'This month is not closed'; end if;
  end if;
end $fn$;
revoke all on function public.finance_close_month(date, boolean, text) from public, anon;
grant execute on function public.finance_close_month(date, boolean, text) to authenticated;

drop trigger if exists finance_log_change on public.finance_closed_months;

-- Guard: nothing dated in a closed month can be added, changed or deleted.
create or replace function public.finance_closed_guard()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare d_old date; d_new date;
begin
  if tg_table_name = 'finance_expenses' then
    d_old := case when tg_op <> 'INSERT' then old.expense_date end; d_new := case when tg_op <> 'DELETE' then new.expense_date end;
  elsif tg_table_name = 'finance_journal_entries' then
    d_old := case when tg_op <> 'INSERT' then old.entry_date end; d_new := case when tg_op <> 'DELETE' then new.entry_date end;
  elsif tg_table_name = 'payroll_advances' then
    d_old := case when tg_op <> 'INSERT' then old.given_on end; d_new := case when tg_op <> 'DELETE' then new.given_on end;
  elsif tg_table_name = 'payroll_runs' then
    d_old := case when tg_op <> 'INSERT' then old.pay_date end; d_new := case when tg_op <> 'DELETE' then new.pay_date end;
  end if;
  if public.finance_is_closed(d_old) or public.finance_is_closed(d_new) then
    raise exception 'This month is closed in the books. Ms Myriam can reopen it with a reason.';
  end if;
  return coalesce(new, old);
end $fn$;
revoke all on function public.finance_closed_guard() from public, anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array['finance_expenses', 'finance_journal_entries', 'payroll_advances', 'payroll_runs'] loop
    execute format('drop trigger if exists finance_closed_guard on public.%I', t);
    execute format('create trigger finance_closed_guard before insert or update or delete on public.%I for each row execute function public.finance_closed_guard()', t);
  end loop;
end $$;

-- 5. Saving a manual entry (must balance) ---------------------------------------------------------
-- p_lines: [{"account_code": "631"} or {"money_account_id": "..."}, "debit": 0, "credit": 0}, ...]

create or replace function public.finance_save_entry(p_date date, p_journal text, p_description text, p_lines jsonb)
returns uuid language plpgsql volatile security definer set search_path = public as $fn$
declare eid uuid; d bigint; c bigint; x jsonb;
begin
  if not public.finance_is_office() then raise exception 'Not allowed'; end if;
  if jsonb_array_length(coalesce(p_lines, '[]'::jsonb)) < 2 then raise exception 'An entry needs at least two lines'; end if;
  select coalesce(sum((v->>'debit')::bigint), 0), coalesce(sum((v->>'credit')::bigint), 0) into d, c from jsonb_array_elements(p_lines) v;
  if d <> c or d = 0 then raise exception 'Debits (%) and credits (%) must be equal', d, c; end if;
  insert into public.finance_journal_entries (entry_date, journal, description) values (p_date, p_journal, trim(p_description)) returning id into eid;
  for x in select * from jsonb_array_elements(p_lines) loop
    insert into public.finance_journal_lines (entry_id, account_code, money_account_id, debit, credit)
    values (eid, nullif(x->>'account_code', ''), nullif(x->>'money_account_id', '')::uuid,
            coalesce((x->>'debit')::bigint, 0), coalesce((x->>'credit')::bigint, 0));
  end loop;
  return eid;
end $fn$;
revoke all on function public.finance_save_entry(date, text, text, jsonb) from public, anon;
grant execute on function public.finance_save_entry(date, text, text, jsonb) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['finance_journal_entries', 'finance_chart'] loop
    execute format('drop trigger if exists finance_log_change on public.%I', t);
  end loop;
  execute 'create trigger finance_log_change after insert or update or delete on public.finance_journal_entries for each row execute function public.finance_log_change()';
end $$;

-- 6. The ledger: every line of the books for a period ---------------------------------------------

create or replace function public.finance_ledger(p_from date, p_to date)
returns table (entry_date date, journal text, source text, ref text, description text,
               account_code text, account_name text, debit bigint, credit bigint)
language plpgsql stable security definer set search_path = public as $fn$
begin
  if not public.finance_is_office() then raise exception 'Not allowed'; end if;
  return query
  with money_acc as (
    select a.id, coalesce(a.account_code, '') as code, a.name from public.finance_accounts a
  ), chart as (select c.code, c.name from public.finance_chart c),
  suspense as (select '471'::text as code, 'Suspense: to allocate'::text as name),
  -- money account for a School fees payment method
  rec as (
    select t.id, t.receipt_no::text as no, t.payment_date as d, coalesce(t.method, '') as method,
           t.registration, t.tuition, t.uniform, t.canteen, t.other, t.total
    from public.tuition_receipts t where t.payment_date between p_from and p_to
  ),
  rec_money as (
    select r.*, ma.id as acc_id from rec r
    left join public.finance_method_map mm on mm.method = r.method
    left join money_acc ma on ma.id = mm.account_id
  ),
  lines as (
    -- Expenses
    select e.expense_date as d, case a.kind when 'bank' then 'Bank' when 'cash' then 'Cash' else 'Mobile money' end as j,
           'Expense' as src, null::text as rf, e.description as descr,
           coalesce(nullif(c.account_code, ''), '') as code, coalesce(ch.name, c.name) as nm, e.amount as dr, 0::bigint as cr
    from public.finance_expenses e join public.finance_categories c on c.id = e.category_id
    join public.finance_accounts a on a.id = e.account_id left join chart ch on ch.code = c.account_code
    where e.expense_date between p_from and p_to and e.status in ('recorded', 'approved')
    union all
    select e.expense_date, case a.kind when 'bank' then 'Bank' when 'cash' then 'Cash' else 'Mobile money' end,
           'Expense', null, e.description, coalesce(a.account_code, ''), a.name, 0, e.amount
    from public.finance_expenses e join public.finance_accounts a on a.id = e.account_id
    where e.expense_date between p_from and p_to and e.status in ('recorded', 'approved')

    -- School fees receipts: one debit to the money account, one credit per income part
    union all
    select r.d, 'Sales', 'School fees', r.no, 'Receipt ' || r.no || coalesce(' · ' || nullif(r.method, ''), ''),
           coalesce(ma.code, s.code), coalesce(ma.name, s.name || ' (' || coalesce(nullif(r.method, ''), 'no method') || ')'), r.total::bigint, 0
    from rec_money r left join money_acc ma on ma.id = r.acc_id cross join suspense s
    where r.total <> 0
    union all
    select r.d, 'Sales', 'School fees', r.no, 'Receipt ' || r.no, coalesce(im.account_code, ''), coalesce(ch.name, x.src), 0, x.amt::bigint
    from rec r
    cross join lateral (values ('Registration', r.registration), ('Tuition', r.tuition), ('Uniforms', r.uniform), ('Canteen', r.canteen), ('Other', r.other)) x(src, amt)
    left join public.finance_income_map im on im.source = x.src left join chart ch on ch.code = im.account_code
    where coalesce(x.amt, 0) <> 0

    -- Canteen passes and School bus payments
    union all
    select v.d, 'Sales', v.src, v.no, v.src || ' payment', coalesce(ma.code, s.code), coalesce(ma.name, s.name), v.amt, 0
    from (
      select coalesce(cp.paid_at, cp.created_at)::date d, 'Canteen' src, cp.receipt_no::text no, cp.amount::bigint amt, 'Canteen passes' m
      from public.canteen_passes cp where cp.paid and coalesce(cp.paid_at, cp.created_at)::date between p_from and p_to
      union all
      select bp.paid_at::date, 'Transport', null, bp.amount::bigint, 'School bus payments'
      from public.bus_payments bp where bp.paid and bp.paid_at::date between p_from and p_to
    ) v
    left join public.finance_method_map mm on mm.method = v.m left join money_acc ma on ma.id = mm.account_id cross join suspense s
    union all
    select v.d, 'Sales', v.src, v.no, v.src || ' payment', coalesce(im.account_code, ''), coalesce(ch.name, v.src), 0, v.amt
    from (
      select coalesce(cp.paid_at, cp.created_at)::date d, 'Canteen' src, cp.receipt_no::text no, cp.amount::bigint amt
      from public.canteen_passes cp where cp.paid and coalesce(cp.paid_at, cp.created_at)::date between p_from and p_to
      union all
      select bp.paid_at::date, 'Transport', null, bp.amount::bigint
      from public.bus_payments bp where bp.paid and bp.paid_at::date between p_from and p_to
    ) v
    left join public.finance_income_map im on im.source = v.src left join chart ch on ch.code = im.account_code

    -- Paid payroll, one entry per month
    union all
    select r.pay_date, 'Payroll', 'Payroll', to_char(r.period, 'YYYY-MM'), 'Payroll ' || to_char(r.period, 'FMMonth YYYY'),
           p.code, ch.name, p.dr, p.cr
    from public.payroll_runs r
    cross join lateral (
      select '661' code, sum(l.taxable) dr, 0::numeric cr from public.payroll_lines l where l.run_id = r.id and l.kind = 'employee'
      union all select '663', sum(l.transport_paid), 0 from public.payroll_lines l where l.run_id = r.id and l.kind = 'employee'
      union all select '664', sum(l.er_cnps + l.er_pf + l.er_at + l.er_cmu), 0 from public.payroll_lines l where l.run_id = r.id
      union all select '641', sum(l.er_is + l.er_ta + l.er_tfc), 0 from public.payroll_lines l where l.run_id = r.id
      union all select '632', sum(l.gross), 0 from public.payroll_lines l where l.run_id = r.id and l.kind = 'provider'
      union all select '431', 0, sum(l.cnps_emp + l.cmu_emp + l.er_cnps + l.er_pf + l.er_at + l.er_cmu) from public.payroll_lines l where l.run_id = r.id
      union all select '447', 0, sum(l.its + l.er_is + l.er_ta + l.er_tfc) from public.payroll_lines l where l.run_id = r.id
      union all select '421', 0, sum(l.advance_recovered) from public.payroll_lines l where l.run_id = r.id
      union all select '422', 0, sum(l.other_deduction) from public.payroll_lines l where l.run_id = r.id
    ) p0
    cross join lateral (select p0.code, coalesce(p0.dr, 0)::bigint dr, coalesce(p0.cr, 0)::bigint cr) p
    left join chart ch on ch.code = p.code
    where r.status = 'paid' and r.pay_date between p_from and p_to and (p.dr <> 0 or p.cr <> 0)
    union all
    -- net paid, from each money account (or 422 if no account chosen)
    select r.pay_date, 'Payroll', 'Payroll', to_char(r.period, 'YYYY-MM'), 'Payroll ' || to_char(r.period, 'FMMonth YYYY') || ', net paid',
           coalesce(ma.code, '422'), coalesce(ma.name, 'Staff, salaries to pay'), 0, sum(l.net)::bigint
    from public.payroll_runs r join public.payroll_lines l on l.run_id = r.id
    left join money_acc ma on ma.id = l.pay_account_id
    where r.status = 'paid' and r.pay_date between p_from and p_to
    group by r.pay_date, r.period, ma.code, ma.name

    -- Salary advances
    union all
    select a.given_on, 'Miscellaneous', 'Advance', null, 'Salary advance: ' || p.full_name, '421', 'Staff, advances', a.amount, 0
    from public.payroll_advances a join public.payroll_people p on p.id = a.person_id
    where a.given_on between p_from and p_to
    union all
    select a.given_on, 'Miscellaneous', 'Advance', null, 'Salary advance: ' || p.full_name, coalesce(ma.code, s.code), coalesce(ma.name, s.name), 0, a.amount
    from public.payroll_advances a join public.payroll_people p on p.id = a.person_id
    left join money_acc ma on ma.id = a.account_id cross join suspense s
    where a.given_on between p_from and p_to

    -- Manual entries
    union all
    select je.entry_date, je.journal, 'Manual entry', null, je.description,
           coalesce(jl.account_code, ma.code, ''), coalesce(ch.name, ma.name, ''), jl.debit, jl.credit
    from public.finance_journal_entries je join public.finance_journal_lines jl on jl.entry_id = je.id
    left join chart ch on ch.code = jl.account_code left join money_acc ma on ma.id = jl.money_account_id
    where je.entry_date between p_from and p_to
  )
  select l.d, l.j, l.src, l.rf, l.descr, l.code, l.nm, l.dr::bigint, l.cr::bigint from lines l
  order by l.d, l.src, l.rf nulls last, l.dr desc;
end $fn$;
revoke all on function public.finance_ledger(date, date) from public, anon;
grant execute on function public.finance_ledger(date, date) to authenticated;

-- BrightSteps Hub: Finance, step 2: the yearly budget (Dec 2026)
-- Ms Myriam sets the budget line by line; Mr Kouamé reads it. The school year runs
-- from 1 September to 31 August. Spending lines follow the expense categories;
-- income lines follow the sources the Hub already records (School fees, Canteen, bus).

create table if not exists public.finance_budget_lines (
  id uuid primary key default gen_random_uuid(),
  school_year text not null check (school_year ~ '^\d{4}-\d{4}$'),
  kind text not null check (kind in ('expense', 'income')),
  category_id uuid references public.finance_categories(id),
  income_source text check (income_source in ('Tuition', 'Registration', 'Canteen', 'Transport', 'Uniforms', 'Other')),
  amount bigint not null default 0 check (amount >= 0),
  note text check (note is null or length(note) <= 300),
  updated_at timestamptz not null default now(),
  check ((kind = 'expense' and category_id is not null and income_source is null)
      or (kind = 'income' and income_source is not null and category_id is null))
);
create unique index if not exists finance_budget_expense_unique on public.finance_budget_lines (school_year, category_id) where kind = 'expense';
create unique index if not exists finance_budget_income_unique on public.finance_budget_lines (school_year, income_source) where kind = 'income';
alter table public.finance_budget_lines enable row level security;

drop policy if exists "budget: office reads" on public.finance_budget_lines;
create policy "budget: office reads" on public.finance_budget_lines
  for select to authenticated using (public.finance_is_office());
drop policy if exists "budget: approver adds" on public.finance_budget_lines;
create policy "budget: approver adds" on public.finance_budget_lines
  for insert to authenticated with check (public.finance_is_approver());
drop policy if exists "budget: approver changes" on public.finance_budget_lines;
create policy "budget: approver changes" on public.finance_budget_lines
  for update to authenticated using (public.finance_is_approver()) with check (public.finance_is_approver());
drop policy if exists "budget: approver deletes" on public.finance_budget_lines;
create policy "budget: approver deletes" on public.finance_budget_lines
  for delete to authenticated using (public.finance_is_approver());

drop trigger if exists finance_log_change on public.finance_budget_lines;
create trigger finance_log_change after insert or update or delete on public.finance_budget_lines
  for each row execute function public.finance_log_change();

-- Spending by category over a period: recorded and approved expenses
-- (payroll is added in step 3 once runs are marked paid).
create or replace function public.finance_spent_by_category(p_from date, p_to date)
returns table (category_id uuid, amount bigint)
language sql stable security definer set search_path = public as $fn$
  select e.category_id, sum(e.amount)::bigint
  from public.finance_expenses e
  where public.finance_is_office() and e.expense_date between p_from and p_to and e.status in ('recorded', 'approved')
  group by e.category_id;
$fn$;
revoke all on function public.finance_spent_by_category(date, date) from public, anon;
grant execute on function public.finance_spent_by_category(date, date) to authenticated;

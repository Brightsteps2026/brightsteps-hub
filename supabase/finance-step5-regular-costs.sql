-- BrightSteps Hub: regular costs in Finance > Expenses (10 Dec 2026)
--  * finance_recurring: fixed monthly costs set by Ms Myriam (Internet 35,000 · Gardener 50,000 · Security 300,000).
--    Each month the office presses "Mark as paid": it records a normal expense linked to the fixed cost.
--    A fixed cost paid at its set amount is already agreed by Ms Myriam, so it does not wait for approval.
--  * week_of on finance_expenses: the money sent to the chef each week for the canteen (amount changes with the menu).

insert into public.finance_categories (name, sort)
select v.name, v.sort from (values ('Security', 16), ('Gardening', 17)) v(name, sort)
where not exists (select 1 from public.finance_categories c where lower(c.name) = lower(v.name));

create table if not exists public.finance_recurring (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category_id uuid not null references public.finance_categories(id),
  amount bigint not null check (amount > 0),
  account_id uuid references public.finance_accounts(id),
  supplier text,
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.finance_recurring enable row level security;
drop policy if exists "finance recurring: office reads" on public.finance_recurring;
create policy "finance recurring: office reads" on public.finance_recurring for select using (public.finance_is_office());
drop policy if exists "finance recurring: Ms Myriam sets" on public.finance_recurring;
create policy "finance recurring: Ms Myriam sets" on public.finance_recurring for all using (public.finance_is_approver()) with check (public.finance_is_approver());
drop trigger if exists finance_log_change on public.finance_recurring;
create trigger finance_log_change after insert or update or delete on public.finance_recurring for each row execute function public.finance_log_change();

alter table public.finance_expenses add column if not exists recurring_id uuid references public.finance_recurring(id) on delete set null;
alter table public.finance_expenses add column if not exists week_of date;
create index if not exists finance_expenses_recurring_idx on public.finance_expenses (recurring_id, expense_date);
create index if not exists finance_expenses_week_idx on public.finance_expenses (week_of) where week_of is not null;

-- A fixed cost paid at (or under) its set amount is recorded without waiting for approval.
do $do$
declare def text; anchor text := '    new.decided_by := null; new.decided_at := null; new.decision_note := null;
';
begin
  def := pg_get_functiondef('public.finance_expense_rules()'::regprocedure);
  if position('recurring_id' in def) = 0 then
    if position(anchor in def) = 0 then raise exception 'finance_expense_rules: anchor not found'; end if;
    def := replace(def, anchor, anchor || '    if new.recurring_id is not null and new.amount <= coalesce((select r.amount from public.finance_recurring r where r.id = new.recurring_id), 0) then
      new.status := ''recorded'';
      return new;
    end if;
');
    execute def;
  end if;
end $do$;

insert into public.finance_recurring (name, category_id, amount, sort)
select v.name, (select id from public.finance_categories where name = v.cat), v.amount, v.sort
from (values ('Internet', 'Internet and phone', 35000, 1), ('Gardener', 'Gardening', 50000, 2), ('School security', 'Security', 300000, 3)) v(name, cat, amount, sort)
where not exists (select 1 from public.finance_recurring r where r.name = v.name);

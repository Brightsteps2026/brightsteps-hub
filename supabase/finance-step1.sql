-- BrightSteps Hub: Finance, step 1 (Dec 2026)
-- Money accounts (bank, cash box, mobile money), expenses with receipts and approval,
-- balance checks, and a monthly summary of money in from Tuition, Canteen and the bus.
--
-- Who sees Finance (Myri, 7 Dec 2026): only the people in finance_office:
--   Ms Myriam (approver) and Mr Kouamé (records). Not Mr Patrick, not the viewer,
--   no teacher or parent.
-- Approval (Myri, 7 Dec 2026): an expense over the approval limit (100,000 FCFA) waits
--   for Ms Myriam. Smaller ones are recorded directly.
-- Every change to accounts, categories, balance checks and expenses is kept in finance_history.

-- 1. Who is in the finance office ------------------------------------------------------

create table if not exists public.finance_office (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  approver boolean not null default false,
  added_at timestamptz not null default now()
);
alter table public.finance_office enable row level security;

create or replace function public.finance_is_office()
returns boolean language sql stable security definer set search_path = public as $fn$
  select exists (select 1 from public.finance_office where user_id = auth.uid());
$fn$;
create or replace function public.finance_is_approver()
returns boolean language sql stable security definer set search_path = public as $fn$
  select exists (select 1 from public.finance_office where user_id = auth.uid() and approver);
$fn$;
revoke all on function public.finance_is_office() from public, anon;
revoke all on function public.finance_is_approver() from public, anon;
grant execute on function public.finance_is_office() to authenticated;
grant execute on function public.finance_is_approver() to authenticated;

drop policy if exists "finance office: own row" on public.finance_office;
create policy "finance office: own row" on public.finance_office
  for select to authenticated using (user_id = auth.uid() or public.finance_is_office());

insert into public.finance_office (user_id, approver)
select id, true from public.profiles where id = 'c7938eac-08fb-4ac9-933d-0cb24d27082b' -- Ms Myriam
on conflict (user_id) do update set approver = true;
insert into public.finance_office (user_id, approver)
select id, false from public.profiles where id = 'b12514e8-0595-442d-a806-1f538ef11b62' -- Mr Kouamé
on conflict (user_id) do nothing;

-- 2. Settings ---------------------------------------------------------------------------

create table if not exists public.finance_settings (
  id integer primary key default 1 check (id = 1),
  approval_limit bigint not null default 100000 check (approval_limit >= 0),
  updated_at timestamptz not null default now()
);
insert into public.finance_settings (id) values (1) on conflict (id) do nothing;
alter table public.finance_settings enable row level security;
drop policy if exists "finance settings: office reads" on public.finance_settings;
create policy "finance settings: office reads" on public.finance_settings
  for select to authenticated using (public.finance_is_office());
drop policy if exists "finance settings: approver changes" on public.finance_settings;
create policy "finance settings: approver changes" on public.finance_settings
  for update to authenticated using (public.finance_is_approver()) with check (public.finance_is_approver());

-- 3. Money accounts and balance checks ----------------------------------------------------

create table if not exists public.finance_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  kind text not null check (kind in ('bank', 'cash', 'mobile_money')),
  account_code text,               -- SYSCOHADA account, confirmed by Mr Kouamé
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.finance_accounts enable row level security;

insert into public.finance_accounts (name, kind, account_code, sort)
select v.name, v.kind, v.code, v.sort
from (values ('Bank account', 'bank', '521', 1), ('Cash box', 'cash', '571', 2),
             ('Wave', 'mobile_money', null, 3), ('Orange Money', 'mobile_money', null, 4)) as v(name, kind, code, sort)
where not exists (select 1 from public.finance_accounts);

create table if not exists public.finance_balance_checks (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.finance_accounts(id) on delete cascade,
  checked_on date not null default current_date,
  balance bigint not null,
  note text check (note is null or length(note) <= 500),
  created_by uuid default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists finance_balance_checks_account on public.finance_balance_checks (account_id, checked_on desc);
alter table public.finance_balance_checks enable row level security;

-- 4. Expense categories -------------------------------------------------------------------

create table if not exists public.finance_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  account_code text,               -- SYSCOHADA account, confirmed by Mr Kouamé
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.finance_categories enable row level security;

insert into public.finance_categories (name, account_code, sort)
select v.name, v.code, v.sort
from (values ('Salaries and CNPS', '661', 1), ('Rent', '6222', 2), ('Canteen food', null, 3),
             ('Bus fuel', '6053', 4), ('Bus maintenance', '624', 5), ('Electricity', '6052', 6),
             ('Water', '6051', 7), ('Internet and phone', null, 8), ('Teaching supplies and books', null, 9),
             ('Office supplies', null, 10), ('Maintenance and repairs', '624', 11), ('Cleaning', null, 12),
             ('Staff training', null, 13), ('Bank fees', null, 14), ('Other', null, 15)) as v(name, code, sort)
where not exists (select 1 from public.finance_categories);

-- 5. Expenses -----------------------------------------------------------------------------

create table if not exists public.finance_expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null default current_date,
  description text not null check (length(trim(description)) between 1 and 300),
  category_id uuid not null references public.finance_categories(id),
  account_id uuid not null references public.finance_accounts(id),
  amount bigint not null check (amount > 0),
  supplier text check (supplier is null or length(supplier) <= 120),
  receipt_path text,
  receipt_name text,
  status text not null default 'recorded' check (status in ('recorded', 'pending', 'approved', 'rejected', 'query')),
  decision_note text check (decision_note is null or length(decision_note) <= 500),
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  created_by uuid default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists finance_expenses_date on public.finance_expenses (expense_date desc);
alter table public.finance_expenses enable row level security;

-- Sets the status: over the limit -> waits for the approver (unless the approver records it).
-- A decided expense cannot be changed by anyone but the approver, except adding a missing receipt.
create or replace function public.finance_expense_rules()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  lim bigint := coalesce((select approval_limit from public.finance_settings where id = 1), 100000);
  approver boolean := public.finance_is_approver();
  money_changed boolean;
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.decided_by := null; new.decided_at := null; new.decision_note := null;
    if new.amount > lim then
      if approver then
        new.status := 'approved'; new.decided_by := auth.uid(); new.decided_at := now();
      else
        new.status := 'pending';
      end if;
    else
      new.status := 'recorded';
    end if;
    return new;
  end if;

  new.created_by := old.created_by;
  money_changed := new.amount is distinct from old.amount or new.account_id is distinct from old.account_id
    or new.category_id is distinct from old.category_id or new.expense_date is distinct from old.expense_date
    or new.description is distinct from old.description or new.supplier is distinct from old.supplier;

  -- Decisions go through finance_decide_expense only.
  if (new.status, new.decided_by, new.decided_at, new.decision_note) is distinct from (old.status, old.decided_by, old.decided_at, old.decision_note)
     and coalesce(current_setting('finance.deciding', true), '') <> 'yes' then
    raise exception 'Use Approve or Ask on the expense to decide it';
  end if;

  if old.status in ('approved', 'rejected') and money_changed and not approver then
    raise exception 'This expense was already decided by Ms Myriam. Ask her to change it.';
  end if;

  if money_changed and coalesce(current_setting('finance.deciding', true), '') <> 'yes' then
    if new.amount > lim and not approver then
      new.status := 'pending'; new.decided_by := null; new.decided_at := null;
    elsif new.amount <= lim and old.status in ('pending', 'query') then
      new.status := 'recorded'; new.decided_by := null; new.decided_at := null;
    end if;
  end if;
  return new;
end $fn$;

drop trigger if exists finance_expense_rules on public.finance_expenses;
create trigger finance_expense_rules before insert or update on public.finance_expenses
  for each row execute function public.finance_expense_rules();

-- The approver decides: approve, reject or ask a question.
create or replace function public.finance_decide_expense(p_id uuid, p_decision text, p_note text default null)
returns void language plpgsql volatile security definer set search_path = public as $fn$
begin
  if not public.finance_is_approver() then raise exception 'Only Ms Myriam can decide expenses'; end if;
  if p_decision not in ('approved', 'rejected', 'query') then raise exception 'Unknown decision'; end if;
  if p_decision in ('rejected', 'query') and coalesce(trim(p_note), '') = '' then
    raise exception 'Write a short note for Mr Kouamé';
  end if;
  perform set_config('finance.deciding', 'yes', true);
  update public.finance_expenses
     set status = p_decision, decision_note = nullif(trim(coalesce(p_note, '')), ''),
         decided_by = auth.uid(), decided_at = now()
   where id = p_id;
  if not found then raise exception 'Expense not found'; end if;
  perform set_config('finance.deciding', '', true);
end $fn$;
revoke all on function public.finance_decide_expense(uuid, text, text) from public, anon;
grant execute on function public.finance_decide_expense(uuid, text, text) to authenticated;

-- After an answer to a question, Mr Kouamé sends it back for approval.
create or replace function public.finance_resubmit_expense(p_id uuid, p_note text)
returns void language plpgsql volatile security definer set search_path = public as $fn$
begin
  if not public.finance_is_office() then raise exception 'Not allowed'; end if;
  perform set_config('finance.deciding', 'yes', true);
  update public.finance_expenses
     set status = 'pending', decision_note = left('Answer: ' || coalesce(trim(p_note), ''), 500),
         decided_by = null, decided_at = null
   where id = p_id and status = 'query';
  if not found then raise exception 'This expense is not waiting for an answer'; end if;
  perform set_config('finance.deciding', '', true);
end $fn$;
revoke all on function public.finance_resubmit_expense(uuid, text) from public, anon;
grant execute on function public.finance_resubmit_expense(uuid, text) to authenticated;

-- Bell notices: the approver when an expense waits; the recorder when it is decided.
create or replace function public.finance_expense_notify()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  amt text := to_char(new.amount, 'FM999G999G999G990') || ' FCFA';
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status is distinct from 'pending') then
    insert into public.notifications (user_id, kind, title, body)
    select f.user_id, 'finance', 'Expense to approve: ' || amt,
           left(new.description, 200) || ' (' || amt || '). Open Finance > Expenses to approve it or ask a question.'
    from public.finance_office f where f.approver and f.user_id is distinct from auth.uid();
  elsif tg_op = 'UPDATE' and new.status in ('approved', 'rejected', 'query') and old.status is distinct from new.status
        and new.created_by is not null and new.created_by is distinct from auth.uid() then
    insert into public.notifications (user_id, kind, title, body)
    values (new.created_by, 'finance',
            case new.status when 'approved' then 'Expense approved: ' when 'rejected' then 'Expense not approved: ' else 'Question on an expense: ' end || amt,
            left(new.description, 200) || case when new.decision_note is not null then '. Ms Myriam: ' || left(new.decision_note, 300) else '' end);
  end if;
  return new;
end $fn$;
drop trigger if exists finance_expense_notify on public.finance_expenses;
create trigger finance_expense_notify after insert or update on public.finance_expenses
  for each row execute function public.finance_expense_notify();

-- 6. History of every change ---------------------------------------------------------------

create table if not exists public.finance_history (
  id bigint generated always as identity primary key,
  table_name text not null,
  row_id uuid,
  action text not null,
  old_row jsonb,
  new_row jsonb,
  changed_by uuid,
  changed_at timestamptz not null default now()
);
alter table public.finance_history enable row level security;
drop policy if exists "finance history: office reads" on public.finance_history;
create policy "finance history: office reads" on public.finance_history
  for select to authenticated using (public.finance_is_office());

create or replace function public.finance_log_change()
returns trigger language plpgsql security definer set search_path = public as $fn$
begin
  insert into public.finance_history (table_name, row_id, action, old_row, new_row, changed_by)
  values (tg_table_name, coalesce(new.id, old.id), lower(tg_op),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end, auth.uid());
  return coalesce(new, old);
end $fn$;

do $$
declare t text;
begin
  foreach t in array array['finance_accounts', 'finance_balance_checks', 'finance_categories', 'finance_expenses'] loop
    execute format('drop trigger if exists finance_log_change on public.%I', t);
    execute format('create trigger finance_log_change after insert or update or delete on public.%I for each row execute function public.finance_log_change()', t);
  end loop;
end $$;

-- 7. Access rules: finance office only ---------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['finance_accounts', 'finance_balance_checks', 'finance_categories'] loop
    execute format('drop policy if exists "finance: office reads" on public.%I', t);
    execute format('create policy "finance: office reads" on public.%I for select to authenticated using (public.finance_is_office())', t);
    execute format('drop policy if exists "finance: office adds" on public.%I', t);
    execute format('create policy "finance: office adds" on public.%I for insert to authenticated with check (public.finance_is_office())', t);
    execute format('drop policy if exists "finance: office changes" on public.%I', t);
    execute format('create policy "finance: office changes" on public.%I for update to authenticated using (public.finance_is_office()) with check (public.finance_is_office())', t);
  end loop;
end $$;
-- Only balance checks can be deleted (a mistaken entry); accounts and categories are switched off instead.
drop policy if exists "finance: office deletes checks" on public.finance_balance_checks;
create policy "finance: office deletes checks" on public.finance_balance_checks
  for delete to authenticated using (public.finance_is_office());

drop policy if exists "finance expenses: office reads" on public.finance_expenses;
create policy "finance expenses: office reads" on public.finance_expenses
  for select to authenticated using (public.finance_is_office());
drop policy if exists "finance expenses: office adds" on public.finance_expenses;
create policy "finance expenses: office adds" on public.finance_expenses
  for insert to authenticated with check (public.finance_is_office());
drop policy if exists "finance expenses: office changes" on public.finance_expenses;
create policy "finance expenses: office changes" on public.finance_expenses
  for update to authenticated using (public.finance_is_office()) with check (public.finance_is_office());
-- An approved expense can only be deleted by the approver.
drop policy if exists "finance expenses: delete" on public.finance_expenses;
create policy "finance expenses: delete" on public.finance_expenses
  for delete to authenticated using (public.finance_is_office() and (status <> 'approved' or public.finance_is_approver()));

-- 8. Receipt files: finance office only ----------------------------------------------------------

drop policy if exists "Finance receipts: office only" on storage.objects;
create policy "Finance receipts: office only" on storage.objects
  as restrictive for all to authenticated
  using (bucket_id <> 'attachments' or name not like 'finance-receipts/%' or public.finance_is_office())
  with check (bucket_id <> 'attachments' or name not like 'finance-receipts/%' or public.finance_is_office());

-- 9. Money in, by month and source (from Tuition, Canteen and School bus) -------------------------

create or replace function public.finance_money_in(p_from date, p_to date)
returns table (month text, source text, amount bigint)
language plpgsql stable security definer set search_path = public as $fn$
begin
  if not public.finance_is_office() then raise exception 'Not allowed'; end if;
  return query
  with r as (
    select payment_date as d, registration, tuition, uniform, canteen, other
    from public.tuition_receipts where payment_date is not null
  ), rows as (
    select d, 'Registration' as src, registration::bigint as amt from r
    union all select d, 'Tuition', tuition::bigint from r
    union all select d, 'Uniforms', uniform::bigint from r
    union all select d, 'Canteen', canteen::bigint from r
    union all select d, 'Other', other::bigint from r
    union all select coalesce(cp.paid_at, cp.created_at)::date, 'Canteen', cp.amount::bigint from public.canteen_passes cp where cp.paid
    union all select bp.paid_at::date, 'Transport', bp.amount::bigint from public.bus_payments bp where bp.paid and bp.paid_at is not null
  )
  select to_char(x.d, 'YYYY-MM'), x.src, sum(x.amt)::bigint
  from rows x where x.d between p_from and p_to and coalesce(x.amt, 0) <> 0
  group by 1, 2 order by 1, 2;
  -- School fees receipts with no payment date cannot be put in a month: reported apart
  -- (month 'undated', source = how many, amount = their total).
  return query
  select 'undated'::text, count(*)::text, coalesce(sum(t.total), 0)::bigint
  from public.tuition_receipts t where t.payment_date is null having count(*) > 0;
end $fn$;
revoke all on function public.finance_money_in(date, date) from public, anon;
grant execute on function public.finance_money_in(date, date) to authenticated;

-- 10. Trigger functions are only run by the database, never called from the app ---------------

revoke all on function public.finance_expense_rules() from public, anon, authenticated;
revoke all on function public.finance_expense_notify() from public, anon, authenticated;
revoke all on function public.finance_log_change() from public, anon, authenticated;

-- BrightSteps Hub: uniform sales and receipts (Myri, 23 Dec 2026)
-- One row = one sale for one student, with its items. Receipt numbers BIS-U-0001, ...
-- The database sets the prices and the total. An issued receipt is never changed, only cancelled.
create table if not exists public.uniform_sales (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id),
  items jsonb not null,               -- [{item, color, size, qty, price}]
  total integer not null default 0,
  method text not null check (method in ('Cash','Wave','Orange Money','Cheque','Bank transfer','Direct deposit')),
  payer_name text check (length(payer_name) <= 120),
  paid_on date not null default current_date,
  receipt_no integer unique,
  receipt_emailed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index if not exists uniform_sales_student on public.uniform_sales(student_id);
create index if not exists uniform_sales_paid_on on public.uniform_sales(paid_on);
create sequence if not exists public.uniform_receipt_seq;
revoke all on sequence public.uniform_receipt_seq from anon, authenticated;

create or replace function public.uniform_set_receipt() returns trigger
language plpgsql security definer set search_path = public as $$
declare it jsonb; q int; p int; t int := 0; clean jsonb := '[]'::jsonb;
begin
  if tg_op = 'UPDATE' then
    -- An issued receipt keeps its content; only "emailed" and "cancelled" can change.
    new.student_id := old.student_id; new.items := old.items; new.total := old.total;
    new.method := old.method; new.payer_name := old.payer_name; new.paid_on := old.paid_on;
    new.receipt_no := old.receipt_no; new.created_at := old.created_at; new.created_by := old.created_by;
    return new;
  end if;
  if jsonb_typeof(new.items) is distinct from 'array' or jsonb_array_length(new.items) not between 1 and 20 then
    raise exception 'Add at least one item';
  end if;
  for it in select * from jsonb_array_elements(new.items) loop
    p := case it->>'item' when 'polo' then 10000 when 'jersey' then 12000 end;
    if p is null then raise exception 'Unknown item'; end if;
    if it->>'item' = 'polo' and coalesce(it->>'color','') not in ('white','maroon','navy','mustard') then raise exception 'Choose the polo color'; end if;
    if coalesce(it->>'size','') not in ('4','6','8','10','12','14','16','S','M') then raise exception 'Choose a size'; end if;
    if coalesce(it->>'qty','') !~ '^[0-9]{1,2}$' or (it->>'qty')::int < 1 then raise exception 'Check the quantity'; end if;
    q := (it->>'qty')::int; t := t + q * p;
    clean := clean || jsonb_strip_nulls(jsonb_build_object('item', it->>'item',
      'color', case when it->>'item' = 'polo' then it->>'color' end, 'size', it->>'size', 'qty', q, 'price', p));
  end loop;
  new.items := clean; new.total := t; new.payer_name := nullif(btrim(new.payer_name), '');
  new.receipt_no := nextval('public.uniform_receipt_seq');
  new.receipt_emailed_at := null; new.cancelled_at := null;
  return new;
end $$;
revoke all on function public.uniform_set_receipt() from public, anon, authenticated;

drop trigger if exists aa_look_only on public.uniform_sales;
create trigger aa_look_only before insert or update or delete on public.uniform_sales
  for each statement execute function public.hub_block_look_only();
drop trigger if exists uniform_set_receipt on public.uniform_sales;
create trigger uniform_set_receipt before insert or update on public.uniform_sales
  for each row execute function public.uniform_set_receipt();

alter table public.uniform_sales enable row level security;
revoke all on public.uniform_sales from anon, authenticated;
grant select, insert, update on public.uniform_sales to authenticated;
create policy "Admin reads uniform sales" on public.uniform_sales for select to authenticated using (public.hub_my_role() = 'admin');
create policy "Admin records uniform sales" on public.uniform_sales for insert to authenticated with check (public.hub_my_role() = 'admin');
create policy "Admin cancels uniform sales" on public.uniform_sales for update to authenticated using (public.hub_my_role() = 'admin') with check (public.hub_my_role() = 'admin');
create policy "Parents see their own children's uniform receipts" on public.uniform_sales for select to authenticated using (cancelled_at is null and public.is_my_child(student_id));
create policy "Look only: hidden" on public.uniform_sales as restrictive for select to authenticated using (not (select public.hub_is_look_only()));

-- Finance: uniform sales count as "Uniforms" income, in the month they were paid.
do $do$
declare f text; n text; a text;
begin
  f := pg_get_functiondef('public.finance_money_in(date,date)'::regprocedure);
  if position('uniform_sales' in f) = 0 then
    a := 'from public.bus_payments bp where bp.paid and bp.paid_at is not null';
    if position(a in f) = 0 then raise exception 'finance_money_in changed'; end if;
    execute replace(f, a, a || E'\n    union all select us.paid_on, ''Uniforms'', us.total::bigint from public.uniform_sales us where us.cancelled_at is null');
  end if;
  f := pg_get_functiondef('public.finance_ledger(date,date)'::regprocedure);
  if position('uniform_sales' in f) = 0 then
    a := $a$select bp.paid_at::date, 'Transport', null, bp.amount::bigint, 'School bus payments'
      from public.bus_payments bp where bp.paid and bp.paid_at::date between p_from and p_to$a$;
    if position(a in f) = 0 then raise exception 'finance_ledger changed (1)'; end if;
    n := replace(f, a, a || E'\n      union all\n      select us.paid_on, ''Uniforms'', ''BIS-U-'' || lpad(us.receipt_no::text, 4, ''0''), us.total::bigint, us.method\n      from public.uniform_sales us where us.cancelled_at is null and us.paid_on between p_from and p_to');
    a := $a$select bp.paid_at::date, 'Transport', null, bp.amount::bigint
      from public.bus_payments bp where bp.paid and bp.paid_at::date between p_from and p_to$a$;
    if position(a in n) = 0 then raise exception 'finance_ledger changed (2)'; end if;
    n := replace(n, a, a || E'\n      union all\n      select us.paid_on, ''Uniforms'', ''BIS-U-'' || lpad(us.receipt_no::text, 4, ''0''), us.total::bigint\n      from public.uniform_sales us where us.cancelled_at is null and us.paid_on between p_from and p_to');
    execute n;
  end if;
end $do$;

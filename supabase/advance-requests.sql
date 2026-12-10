-- BrightSteps Hub: staff ask for a salary advance on the Hub (10 Dec 2026)
-- Myri's rules: up to 75,000 FCFA and never more than half the person's net salary; one advance a
-- month; no new one until the last is repaid; repaid in full from the NEXT payslip (not over 2 months).
-- Flow: staff send (HR > Salary advance) -> Ms Myriam approves or refuses -> Mr Kouamé pays and marks
-- paid (it becomes a payroll_advances record) -> the next payroll month takes it back automatically.

alter table public.payroll_settings add column if not exists advance_max bigint not null default 75000;
alter table public.payroll_settings add column if not exists advance_max_pct numeric not null default 50;

create table if not exists public.advance_requests (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.payroll_people(id),
  profile_id uuid not null,
  amount bigint not null check (amount > 0),
  reason text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'refused', 'paid', 'cancelled')),
  decided_by uuid, decided_at timestamptz, decision_note text,
  paid_at timestamptz, advance_id uuid references public.payroll_advances(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists advance_requests_person_idx on public.advance_requests (person_id, created_at desc);
alter table public.advance_requests enable row level security;
drop policy if exists advance_requests_read on public.advance_requests;
create policy advance_requests_read on public.advance_requests for select using (profile_id = auth.uid() or public.finance_is_office());
-- All changes go through the functions below.

-- What the signed-in staff member may ask for now.
create or replace function public.advance_request_info()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  p public.payroll_people; s public.payroll_settings; net bigint; cap bigint; outstanding bigint; this_month int; why text;
begin
  select * into p from public.payroll_people where profile_id = auth.uid() and active and kind = 'employee' limit 1;
  if p.id is null then return jsonb_build_object('on_payroll', false); end if;
  select * into s from public.payroll_settings where id = 1;
  -- Net salary: the last payslip if there is one, otherwise 80% of the monthly pay as an estimate.
  select l.net into net from public.payroll_lines l join public.payroll_runs r on r.id = l.run_id
   where l.person_id = p.id order by r.period desc limit 1;
  if coalesce(net, 0) <= 0 then net := round((p.category_salary + p.additional_salary + p.other_allowance + p.transport) * 0.8); end if;
  cap := least(s.advance_max, floor(net * s.advance_max_pct / 100 / 1000) * 1000);
  select coalesce(sum(a.amount), 0) - coalesce((select sum(l.advance_recovered) from public.payroll_lines l join public.payroll_runs r on r.id = l.run_id and r.status = 'paid' where l.person_id = p.id), 0)
    into outstanding from public.payroll_advances a where a.person_id = p.id;
  select count(*) into this_month from public.advance_requests
   where person_id = p.id and status in ('pending', 'approved', 'paid') and date_trunc('month', created_at) = date_trunc('month', now());
  why := case
    when cap <= 0 then 'no_salary'
    when this_month > 0 then 'this_month'
    when exists (select 1 from public.advance_requests where person_id = p.id and status in ('pending', 'approved')) then 'open'
    when outstanding > 0 then 'outstanding'
  end;
  return jsonb_build_object('on_payroll', true, 'max', greatest(cap, 0), 'cap', s.advance_max, 'pct', s.advance_max_pct,
    'can_ask', why is null, 'why', why, 'outstanding', greatest(outstanding, 0));
end $$;

create or replace function public.advance_request_create(p_amount bigint, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare info jsonb := public.advance_request_info(); p public.payroll_people; rid uuid; who text;
begin
  if not coalesce((info->>'on_payroll')::boolean, false) then raise exception 'You are not on the payroll yet. Ask Mr Kouamé.'; end if;
  if not (info->>'can_ask')::boolean then
    raise exception '%', case info->>'why'
      when 'no_salary' then 'Your salary is not set on the Hub yet. Ask Mr Kouamé.'
      when 'this_month' then 'You already asked for an advance this month.'
      when 'open' then 'Your last request is still being handled.'
      else 'Your last advance is not fully repaid yet.' end;
  end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Enter the amount.'; end if;
  if p_amount > (info->>'max')::bigint then raise exception 'The most you can ask for is % FCFA.', to_char((info->>'max')::bigint, 'FM999G999G999'); end if;
  select * into p from public.payroll_people where profile_id = auth.uid() and active and kind = 'employee' limit 1;
  insert into public.advance_requests (person_id, profile_id, amount, reason) values (p.id, auth.uid(), p_amount, left(nullif(trim(p_reason), ''), 300)) returning id into rid;
  who := p.full_name;
  insert into public.notifications (user_id, kind, title, body, title_fr, body_fr)
  select f.user_id, 'finance', 'Salary advance request: ' || who,
         who || ' asks for ' || to_char(p_amount, 'FM999G999G999') || ' FCFA' || coalesce(' (' || left(nullif(trim(p_reason), ''), 120) || ')', '') || '. Open Finance > Payroll > Salary advances to decide.',
         'Demande d''avance : ' || who,
         who || ' demande ' || to_char(p_amount, 'FM999G999G999') || ' FCFA' || coalesce(' (' || left(nullif(trim(p_reason), ''), 120) || ')', '') || '. Ouvrez Finances > Paie > Avances sur salaire.'
  from public.finance_office f where f.approver;
  return rid;
end $$;

create or replace function public.advance_request_cancel(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.advance_requests set status = 'cancelled' where id = p_id and profile_id = auth.uid() and status = 'pending';
  if not found then raise exception 'Only a request still waiting can be cancelled.'; end if;
end $$;

create or replace function public.advance_request_decide(p_id uuid, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.advance_requests; who text;
begin
  if not public.finance_is_approver() then raise exception 'Only Ms Myriam decides advances.'; end if;
  update public.advance_requests set status = case when p_approve then 'approved' else 'refused' end,
    decided_by = auth.uid(), decided_at = now(), decision_note = left(nullif(trim(p_note), ''), 300)
  where id = p_id and status = 'pending' returning * into r;
  if r.id is null then raise exception 'This request was already decided.'; end if;
  select full_name into who from public.payroll_people where id = r.person_id;
  insert into public.notifications (user_id, kind, title, body)
  values (r.profile_id, 'payslip',
    case when p_approve then 'Salary advance approved' else 'Salary advance not approved' end,
    'Your request for ' || to_char(r.amount, 'FM999G999G999') || ' FCFA was ' || case when p_approve then 'approved. Mr Kouamé will pay it, and it will be taken from your next payslip.' else 'not approved.' end
      || coalesce(' Ms Myriam: ' || r.decision_note, ''));
  if p_approve then
    insert into public.notifications (user_id, kind, title, body, title_fr, body_fr)
    select f.user_id, 'finance', 'Advance to pay: ' || who, 'Ms Myriam approved ' || to_char(r.amount, 'FM999G999G999') || ' FCFA for ' || who || '. Pay it, then mark it paid in Finance > Payroll > Salary advances.',
           'Avance à payer : ' || who, 'Mme Myriam a approuvé ' || to_char(r.amount, 'FM999G999G999') || ' FCFA pour ' || who || '. Payez-la, puis marquez-la comme payée dans Finances > Paie > Avances sur salaire.'
    from public.finance_office f where not f.approver;
  end if;
end $$;

create or replace function public.advance_request_pay(p_id uuid, p_account uuid, p_date date)
returns void language plpgsql security definer set search_path = public as $$
declare r public.advance_requests; aid uuid;
begin
  if not public.finance_is_office() then raise exception 'Not allowed'; end if;
  select * into r from public.advance_requests where id = p_id for update;
  if r.status <> 'approved' then raise exception 'Ms Myriam must approve the advance first.'; end if;
  insert into public.payroll_advances (person_id, given_on, amount, account_id, note, created_by)
  values (r.person_id, coalesce(p_date, current_date), r.amount, p_account, 'Requested on the Hub' || coalesce(': ' || r.reason, ''), auth.uid())
  returning id into aid;
  update public.advance_requests set status = 'paid', paid_at = now(), advance_id = aid where id = p_id;
  insert into public.notifications (user_id, kind, title, body)
  values (r.profile_id, 'payslip', 'Salary advance paid', 'Your advance of ' || to_char(r.amount, 'FM999G999G999') || ' FCFA has been paid. It will be taken from your next payslip.');
end $$;

revoke all on function public.advance_request_info() from public;
revoke all on function public.advance_request_create(bigint, text) from public;
revoke all on function public.advance_request_cancel(uuid) from public;
revoke all on function public.advance_request_decide(uuid, boolean, text) from public;
revoke all on function public.advance_request_pay(uuid, uuid, date) from public;
grant execute on function public.advance_request_info() to authenticated;
grant execute on function public.advance_request_create(bigint, text) to authenticated;
grant execute on function public.advance_request_cancel(uuid) to authenticated;
grant execute on function public.advance_request_decide(uuid, boolean, text) to authenticated;
grant execute on function public.advance_request_pay(uuid, uuid, date) to authenticated;

-- The next payroll month takes back everything still owed, automatically (Mr Kouamé can still change it).
do $do$
declare def text; anchor text := '  perform public.payroll_make_suggestions(rid);';
begin
  def := pg_get_functiondef('public.payroll_create_run(date)'::regprocedure);
  if position('advance_recovered = ' in def) = 0 then
    if position(anchor in def) = 0 then raise exception 'anchor not found'; end if;
    def := replace(def, anchor, '  update public.payroll_lines l set advance_recovered = least(b.outstanding, greatest(l.gross, 0))
    from (select a.person_id, sum(a.amount) - coalesce((select sum(x.advance_recovered) from public.payroll_lines x
            join public.payroll_runs y on y.id = x.run_id and y.status = ''paid'' where x.person_id = a.person_id), 0) as outstanding
          from public.payroll_advances a group by a.person_id) b
    where l.run_id = rid and l.person_id = b.person_id and b.outstanding > 0;
' || anchor);
    execute def;
  end if;
end $do$;

-- Partner (bank) account: school-fee totals only (15 Dec 2026, Myri)
--
-- A "partner" is someone outside the school, such as our bank contact, who
-- needs to see how much in school fees is still to be collected from
-- parents. They see only totals in CFA: no student names, no family names,
-- no student count. They get nothing else in the Hub, because every table's
-- read policy names the roles allowed and "partner" is in none of them.

-- 1. Allow the new role.
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role = any (array[
  'admin','teacher','learning_assistant','parent','student','accountant','viewer','bus','former_staff','partner'
]));

-- 2. Calendar feed links: staff links were readable by every role except
--    parents and students. Keep partners out too.
drop policy if exists "calendar feeds: read own link" on public.calendar_feeds;
create policy "calendar feeds: read own link" on public.calendar_feeds
  for select to authenticated
  using ((audience = 'everyone') or (hub_my_role() <> all (array['parent','student','partner'])));

-- 3. The only thing a partner can read: fee totals, all in CFA.
create or replace function public.partner_fee_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if coalesce(hub_my_role(), '') not in ('partner', 'admin') then
    raise exception 'not allowed';
  end if;

  select jsonb_build_object(
    'as_of', current_date,
    'total_billed', coalesce((select sum(total_due) from tuition_family_status), 0),
    'collected',    coalesce((select sum(paid)      from tuition_family_status), 0),
    'remaining',    coalesce((select sum(balance)   from tuition_family_status), 0),
    'overdue',      coalesce((select sum(past_due)  from tuition_family_status), 0),
    'by_month', coalesce((
      select jsonb_agg(m order by m->>'month')
      from (
        select jsonb_build_object(
          'month',     to_char(date_trunc('month', due_date), 'YYYY-MM'),
          'due',       sum(amount),
          'collected', sum(coalesce(received, 0)),
          'remaining', sum(greatest(amount - coalesce(received, 0), 0))
        ) m
        from tuition_schedule
        group by date_trunc('month', due_date)
      ) x
    ), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

revoke all on function public.partner_fee_summary() from public, anon;
grant execute on function public.partner_fee_summary() to authenticated;

-- 4. Update the same day (Myri): the partner sees the full School fees tab,
--    read only, exactly like the accountant: every family, balance, schedule
--    and receipt. Read policies only; a partner can change nothing.
create policy tf_partner_read  on public.tuition_families        for select to authenticated using (hub_my_role() = 'partner');
create policy tfs_partner_read on public.tuition_family_students for select to authenticated using (hub_my_role() = 'partner');
create policy tr_partner_read  on public.tuition_receipts        for select to authenticated using (hub_my_role() = 'partner');
create policy trf_partner_read on public.tuition_receipt_files   for select to authenticated using (hub_my_role() = 'partner');
create policy ts_partner_read  on public.tuition_schedule        for select to authenticated using (hub_my_role() = 'partner');

-- Children's first names and grades next to each family (as the accountant sees them).
create or replace function public.tuition_family_kids()
returns table(family_id text, full_name text, grade text)
language sql stable security definer set search_path to 'public'
as $function$
  select x.family_id, s.full_name, s.grade
  from public.tuition_family_students x join public.students s on s.id = x.student_id
  where public.tuition_is_office() or public.hub_my_role() in ('accountant', 'partner');
$function$;

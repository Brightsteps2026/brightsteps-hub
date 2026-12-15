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

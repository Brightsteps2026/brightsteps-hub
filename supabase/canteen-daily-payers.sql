-- BrightSteps Hub: canteen children who eat on set weekdays and pay by the day (Myri, 8 Dec 2026).
-- e.g. Michele Budd eats on Fridays, Maeva Budd on Tuesdays and Thursdays; their mother pays each meal.
-- They are not "unpaid" for the month, get no monthly canteen reminder, and are counted in the
-- kitchen count on their days. Days: 1 = Monday ... 5 = Friday.

create table if not exists public.canteen_daily_payers (
  student_id uuid primary key references public.students(id) on delete cascade,
  days smallint[] not null default '{}' check (days <@ array[1,2,3,4,5]::smallint[]),
  added_by uuid default auth.uid(),
  added_at timestamptz not null default now()
);
alter table public.canteen_daily_payers enable row level security;

drop policy if exists "Office reads daily payers" on public.canteen_daily_payers;
drop policy if exists "Office edits daily payers" on public.canteen_daily_payers;
create policy "Office reads daily payers" on public.canteen_daily_payers for select to authenticated
  using (public.hub_my_role() = any (array['admin','accountant','viewer']));
create policy "Office edits daily payers" on public.canteen_daily_payers for all to authenticated
  using (public.hub_my_role() = any (array['admin','accountant']))
  with check (public.hub_my_role() = any (array['admin','accountant']));

-- Monthly reminders and the "not paid" list leave out children who pay by the day.
create or replace function public.canteen_unpaid_for(p_month date)
returns table(student_id uuid, legacy_id text, full_name text, fname text, grade text)
language sql stable security definer set search_path to 'public' as $function$
  select s.id, s.legacy_id, s.full_name,
         coalesce(nullif(s.first_name, ''), split_part(s.full_name, ' ', 1)), s.grade
  from public.students s
  where s.withdrawn_on is null
    and not exists (select 1 from public.canteen_no_lunch n where n.student_id = s.id)
    and not exists (select 1 from public.canteen_daily_payers dp where dp.student_id = s.id)
    and not exists (select 1 from public.canteen_passes cp
                    where cp.student_id = s.id and cp.paid
                      and cp.start_date <= p_month and cp.end_date >= p_month)
  order by s.grade, s.full_name
$function$;

-- Professional development: save course progress to the staff member's account (Myri, 6 Dec 2026)
-- The BrightSteps courses (/pd/*.html) used to keep progress only in the browser.
-- Now modules read, self-check answers and the last section reached are saved here,
-- so a staff member can stop and continue later on any phone or computer.
-- Each person reads and writes only their own rows; admins and the accountant can read all.

create table if not exists public.pd_course_progress (
  staff_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  course text not null check (course ~ '^[a-z0-9-]{1,60}$'),
  state jsonb not null default '{}'::jsonb check (pg_column_size(state) < 20000),
  updated_at timestamptz not null default now(),
  primary key (staff_id, course)
);

alter table public.pd_course_progress enable row level security;

drop policy if exists pdcp_read on public.pd_course_progress;
create policy pdcp_read on public.pd_course_progress for select to authenticated
  using (staff_id = auth.uid() or public.hub_my_role() in ('admin','accountant'));
drop policy if exists pdcp_insert on public.pd_course_progress;
create policy pdcp_insert on public.pd_course_progress for insert to authenticated
  with check (staff_id = auth.uid() and public.hub_my_role() in ('teacher','learning_assistant','admin','accountant'));
drop policy if exists pdcp_update on public.pd_course_progress;
create policy pdcp_update on public.pd_course_progress for update to authenticated
  using (staff_id = auth.uid()) with check (staff_id = auth.uid());

revoke all on public.pd_course_progress from anon;
grant select, insert, update on public.pd_course_progress to authenticated;

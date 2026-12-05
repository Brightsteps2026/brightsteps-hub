-- BrightSteps Hub: the register moves out of the shared school record (Dec 2026), PART 1.
-- Applied to the live database on Sat 5 Dec 2026 (backup #53 taken just before).
-- Why: every tap on the register used to save the whole school record, so at 8:00 teachers'
-- saves collided (4 Dec: 26 of 75 saves rejected between 7:45 and 8:30).
-- Now: one row per child per day in attendance_marks. Nothing here changes what anyone sees.

create table if not exists public.attendance_marks (
  day date not null,
  student_id text not null,               -- the Hub student id (students.legacy_id)
  status text check (status in ('present', 'absent', 'late', 'excused')),
  late_info jsonb,                        -- { "time": "08:12", "bus": false } for late children
  excused_reason text,                    -- reason entered by the school ("Sick"...)
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (day, student_id)
);
create index if not exists attendance_marks_student on public.attendance_marks (student_id, day);

-- Only reached through the functions below (they apply the same rules as before).
alter table public.attendance_marks enable row level security;
revoke all on public.attendance_marks from anon, authenticated;

-- Copy everything from the shared record (register, late arrivals, school excuse reasons).
with b as (select value::jsonb v from public.app_storage where key = 'brightsteps-hub-data' and shared = true),
att as (
  select d.key::date as day, s.key as sid, s.value #>> '{}' as status
  from b, jsonb_each(public.hub_obj(b.v->'attendance')) d, jsonb_each(public.hub_obj(d.value)) s
  where d.key ~ '^\d{4}-\d{2}-\d{2}$' and s.value #>> '{}' in ('present', 'absent', 'late', 'excused')),
late as (
  select d.key::date as day, s.key as sid, s.value as info
  from b, jsonb_each(public.hub_obj(b.v->'lateArrivals')) d, jsonb_each(public.hub_obj(d.value)) s
  where d.key ~ '^\d{4}-\d{2}-\d{2}$' and jsonb_typeof(s.value) = 'object'),
exc as (
  select d.key::date as day, s.key as sid, s.value #>> '{}' as reason
  from b, jsonb_each(public.hub_obj(b.v->'excusedReasons')) d, jsonb_each(public.hub_obj(d.value)) s
  where d.key ~ '^\d{4}-\d{2}-\d{2}$' and coalesce(s.value #>> '{}', '') <> ''),
keys as (select day, sid from att union select day, sid from late union select day, sid from exc)
insert into public.attendance_marks (day, student_id, status, late_info, excused_reason, updated_by)
select k.day, k.sid, a.status, l.info, e.reason, null
from keys k
left join att a using (day, sid)
left join late l using (day, sid)
left join exc e using (day, sid)
on conflict (day, student_id) do nothing;

-- The register in the shape the Hub screens already use:
-- { attendance: {day: {id: status}}, lateArrivals: {day: {id: {time, bus}}}, excusedReasons: {day: {id: reason}} }
create or replace function public.hub_attendance_maps()
returns jsonb language sql stable security definer set search_path = public as $fn$
  select jsonb_build_object(
    'attendance', coalesce((select jsonb_object_agg(day::text, m) from (
        select day, jsonb_object_agg(student_id, status) m from public.attendance_marks where status is not null group by day) x), '{}'::jsonb),
    'lateArrivals', coalesce((select jsonb_object_agg(day::text, m) from (
        select day, jsonb_object_agg(student_id, late_info) m from public.attendance_marks where late_info is not null group by day) x), '{}'::jsonb),
    'excusedReasons', coalesce((select jsonb_object_agg(day::text, m) from (
        select day, jsonb_object_agg(student_id, excused_reason) m from public.attendance_marks where excused_reason is not null group by day) x), '{}'::jsonb))
$fn$;
revoke all on function public.hub_attendance_maps() from public, anon, authenticated;

-- May the signed-in person mark this child? Admin: everyone. Teachers and assistants: their grades.
create or replace function public.hub_can_mark_attendance(p_student text)
returns boolean language plpgsql stable security definer set search_path = public as $fn$
declare r text := public.hub_my_role(); g text;
begin
  if r = 'admin' then return true; end if;
  if r not in ('teacher', 'learning_assistant') then return false; end if;
  select grade into g from public.students where legacy_id = p_student;
  return g is not null and public.hub_my_grades() ? g;
end $fn$;
revoke all on function public.hub_can_mark_attendance(text) from public, anon, authenticated;

-- What the new register screen calls. p_marks: [{ "id": "...", "status": "late", "late": {"time":"08:12","bus":false}, "reason": "Sick" }]
-- Only the keys present are changed; null clears. One call can mark a whole class ("Mark all present").
create or replace function public.set_attendance(p_day date, p_marks jsonb)
returns integer language plpgsql volatile security definer set search_path = public as $fn$
declare
  m jsonb;
  sid text;
  n integer := 0;
  is_admin boolean := public.hub_my_role() = 'admin';
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if p_day is null or jsonb_typeof(p_marks) is distinct from 'array' then raise exception 'Bad register data'; end if;
  if jsonb_array_length(p_marks) > 200 then raise exception 'Too many children at once'; end if;

  for m in select * from jsonb_array_elements(p_marks) loop
    sid := m->>'id';
    if sid is null or not public.hub_can_mark_attendance(sid) then
      raise exception 'You cannot mark the register for this child';
    end if;
    if m ? 'status' and m->>'status' is not null and m->>'status' not in ('present', 'absent', 'late', 'excused') then
      raise exception 'Unknown status';
    end if;
    if not is_admin and ((m->>'status') = 'excused' or (m ? 'reason' and m->>'reason' is not null)) then
      raise exception 'Only the office can mark an excused absence';
    end if;

    insert into public.attendance_marks as a (day, student_id, status, late_info, excused_reason, updated_by, updated_at)
    values (p_day, sid,
            case when m ? 'status' then m->>'status' end,
            case when m ? 'late' and jsonb_typeof(m->'late') = 'object' then m->'late' end,
            case when m ? 'reason' then nullif(m->>'reason', '') end,
            auth.uid(), now())
    on conflict (day, student_id) do update set
      status = case when m ? 'status' then excluded.status else a.status end,
      late_info = case when m ? 'late' then excluded.late_info else a.late_info end,
      excused_reason = case when m ? 'reason' then excluded.excused_reason else a.excused_reason end,
      updated_by = auth.uid(), updated_at = now();
    n := n + 1;
  end loop;

  delete from public.attendance_marks
  where day = p_day and status is null and late_info is null and excused_reason is null
    and student_id in (select x->>'id' from jsonb_array_elements(p_marks) x);
  return n;
end $fn$;
revoke all on function public.set_attendance(date, jsonb) from public, anon;
grant execute on function public.set_attendance(date, jsonb) to authenticated;

-- Bridge for Hub pages still open on the old code: register changes that arrive inside a
-- save of the whole school record are written to attendance_marks (only children the
-- person may mark, only values that differ). Same rules the old save applied.
create or replace function public.hub_attendance_bridge(old_d jsonb, new_d jsonb, r text)
returns void language plpgsql volatile security definer set search_path = public as $fn$
declare
  ids jsonb;
begin
  if r not in ('admin', 'teacher', 'learning_assistant') or jsonb_typeof(new_d) is distinct from 'object' then return; end if;
  if not (new_d ? 'attendance' or new_d ? 'lateArrivals' or new_d ? 'excusedReasons') then return; end if;
  ids := case when r = 'admin' then null else public.hub_ids_in_grades(old_d->'students', public.hub_my_grades()) end;

  -- Status
  insert into public.attendance_marks as a (day, student_id, status, late_info, excused_reason, updated_by, updated_at)
  select d.key::date, s.key, s.value #>> '{}', null, null, auth.uid(), now()
  from jsonb_each(public.hub_obj(new_d->'attendance')) d, jsonb_each(public.hub_obj(d.value)) s
  where d.key ~ '^\d{4}-\d{2}-\d{2}$' and s.value #>> '{}' in ('present', 'absent', 'late', 'excused')
    and (ids is null or ids ? s.key)
    and (r = 'admin' or s.value #>> '{}' <> 'excused')
    and (s.value #>> '{}') is distinct from (select status from public.attendance_marks x where x.day = d.key::date and x.student_id = s.key)
  on conflict (day, student_id) do update set
    status = excluded.status,
    late_info = case when excluded.status = 'late' then a.late_info end,
    excused_reason = case when excluded.status = 'excused' then a.excused_reason end,
    updated_by = auth.uid(), updated_at = now();

  -- Late arrival time / school bus
  insert into public.attendance_marks as a (day, student_id, late_info, updated_by, updated_at)
  select d.key::date, s.key, s.value, auth.uid(), now()
  from jsonb_each(public.hub_obj(new_d->'lateArrivals')) d, jsonb_each(public.hub_obj(d.value)) s
  where d.key ~ '^\d{4}-\d{2}-\d{2}$' and jsonb_typeof(s.value) = 'object'
    and (ids is null or ids ? s.key)
    and s.value is distinct from (select late_info from public.attendance_marks x where x.day = d.key::date and x.student_id = s.key)
  on conflict (day, student_id) do update set late_info = excluded.late_info, updated_by = auth.uid(), updated_at = now();

  -- School excuse reasons (office only)
  if r = 'admin' then
    insert into public.attendance_marks as a (day, student_id, excused_reason, updated_by, updated_at)
    select d.key::date, s.key, s.value #>> '{}', auth.uid(), now()
    from jsonb_each(public.hub_obj(new_d->'excusedReasons')) d, jsonb_each(public.hub_obj(d.value)) s
    where d.key ~ '^\d{4}-\d{2}-\d{2}$' and coalesce(s.value #>> '{}', '') <> ''
      and (s.value #>> '{}') is distinct from (select excused_reason from public.attendance_marks x where x.day = d.key::date and x.student_id = s.key)
    on conflict (day, student_id) do update set excused_reason = excluded.excused_reason, updated_by = auth.uid(), updated_at = now();
  end if;
end $fn$;
revoke all on function public.hub_attendance_bridge(jsonb, jsonb, text) from public, anon, authenticated;

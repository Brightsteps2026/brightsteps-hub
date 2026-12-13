-- BrightSteps Hub: Transport conversation and bus alerts to families (13 Dec 2026)
-- Myri: when the bus has a problem (delay, breakdown, canceled trip) the families of
-- the children on that trip are contacted from the Transport page instead of WhatsApp.
--   * "Transport coordinator" is a job on the Hub (bus_settings.coordinator_ids). For now
--     it is the Director; she can hand it to other staff later. The Director can always
--     read and write every Transport conversation.
--   * A new message thread per child, "transport": the child's parents and the
--     coordinators. Teachers and other admins do not see it. Replies stay there.
--   * Coordinators send alerts: each family gets a phone alert and the Hub bell
--     (notification, kind 'bus'), the same text in their Transport conversation, and an
--     email "you have a new message" (notify-message).
--   * Nothing is sent while a practice trip is on (bus_parents_quiet()).
--   * The driver (Bus account) can report a problem: it alerts the coordinators only.
-- Safe to run again. Deletes nothing.

-- 0. Coordinators and the new thread --------------------------------------------------

alter table public.bus_settings add column if not exists coordinator_ids uuid[];
update public.bus_settings set coordinator_ids = array[public.hub_director_id()] where coordinator_ids is null;

create or replace function public.bus_coordinator_ids()
returns uuid[] language sql stable security definer set search_path = public as $fn$
  select coalesce((select coordinator_ids from public.bus_settings order by id limit 1), array[public.hub_director_id()])
$fn$;

create or replace function public.hub_is_transport_coord()
returns boolean language sql stable security definer set search_path = public as $fn$
  select auth.uid() is not null and (public.hub_is_director() or auth.uid() = any(public.bus_coordinator_ids()))
$fn$;

-- The coordinators (names), for the Transport page. Staff only.
create or replace function public.bus_coordinators()
returns table (id uuid, name text)
language sql stable security definer set search_path = public as $fn$
  select p.id, public.hub_author_name(p.id) from public.profiles p
  where public.hub_is_staff_role(public.hub_my_role()) and p.id = any(public.bus_coordinator_ids())
  order by 2
$fn$;

create or replace function public.bus_set_coordinators(p_ids uuid[])
returns void language plpgsql security definer set search_path = public as $fn$
begin
  if not public.hub_is_director() then raise exception 'Only the Director can choose the transport coordinator'; end if;
  if coalesce(array_length(p_ids, 1), 0) = 0 then raise exception 'Choose at least one person'; end if;
  if exists (select 1 from unnest(p_ids) x(i) left join public.profiles p on p.id = x.i
             where p.id is null or not public.hub_is_staff_role(p.role)) then
    raise exception 'Only staff can be transport coordinator';
  end if;
  update public.bus_settings set coordinator_ids = (select array_agg(distinct i) from unnest(p_ids) i);
end $fn$;

alter table public.hub_messages drop constraint if exists hub_messages_thread_check;
alter table public.hub_messages add constraint hub_messages_thread_check
  check (thread = any (array['family', 'student', 'office', 'director', 'staff', 'transport']));

create or replace function public.hub_msg_can_read(sid text, th text)
returns boolean language plpgsql stable security definer set search_path = public as $fn$
declare r text := public.hub_my_role();
begin
  if th = 'staff' then
    if not public.hub_staff_thread_ok(sid) then return false; end if;
    if public.hub_is_director() then return true; end if;
    return public.hub_is_staff_role(r) and auth.uid()::text = sid;
  end if;
  if th = 'transport' then
    if public.hub_is_transport_coord() then return true; end if;
    return r = 'parent' and public.hub_my_student_ids() ? sid;
  end if;
  if th = 'director' then
    if public.hub_is_director() then return true; end if;
    return r = 'parent' and public.hub_my_student_ids() ? sid;
  end if;
  if th = 'office' then
    if r = 'admin' then return true; end if;
    return r = 'parent' and public.hub_my_student_ids() ? sid;
  end if;
  if r = 'admin' then return true; end if;
  if r = 'teacher' then return public.hub_my_grades() ? coalesce(public.hub_msg_student_grade(sid), ''); end if;
  if r = 'learning_assistant' then
    return th = 'family' and public.hub_my_grades() ? coalesce(public.hub_msg_student_grade(sid), '');
  end if;
  if r = 'parent' then return th = 'family' and public.hub_my_student_ids() ? sid; end if;
  if r = 'student' then return th = 'student' and public.hub_my_student_ids() ? sid; end if;
  return false;
end $fn$;

create or replace function public.hub_msg_can_post(sid text, th text)
returns boolean language plpgsql stable security definer set search_path = public as $fn$
declare
  r text := public.hub_my_role();
  g text := public.hub_msg_student_grade(sid);
begin
  if th = 'staff' then return public.hub_msg_can_read(sid, th); end if;
  if th = 'transport' then
    if public.hub_is_transport_coord() then return true; end if;
    return r = 'parent' and public.hub_msg_can_read(sid, th);
  end if;
  if th = 'student' and coalesce(g, '') not in ('Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8') then
    return false;
  end if;
  if th in ('office', 'director') then
    if public.hub_is_director() then return true; end if;
    return r = 'parent' and public.hub_msg_can_read(sid, th);
  end if;
  if r in ('admin', 'teacher', 'parent', 'student') then return public.hub_msg_can_read(sid, th); end if;
  return false;
end $fn$;

-- Unread counts and inbox: coordinators count parents' Transport messages.
create or replace function public.my_unread_messages()
returns table (student_id text, thread text, unread integer)
language sql stable security definer set search_path = public as $fn$
  select m.student_id, m.thread, count(*)::int
  from public.hub_messages m
  left join public.hub_message_reads r
    on r.user_id = auth.uid() and r.student_id = m.student_id and r.thread = m.thread
  where m.deleted_at is null
    and m.created_at > coalesce(r.last_read, 'epoch'::timestamptz)
    and public.hub_msg_can_read(m.student_id, m.thread)
    and (case
           when m.thread = 'staff' then m.author_id is distinct from auth.uid()
           when public.hub_my_role() in ('parent', 'student') then m.author_role not in ('parent', 'student')
           when m.thread = 'transport' then public.hub_is_transport_coord() and m.author_role = 'parent'
           when public.hub_my_role() in ('admin', 'teacher') then m.author_role in ('parent', 'student')
           else false end)
  group by m.student_id, m.thread
$fn$;

create or replace function public.my_message_threads()
returns table (student_id text, thread text, last_body text, last_author_name text, last_author_role text, last_at timestamptz, unread integer)
language sql stable security definer set search_path = public as $fn$
  with mine as (
    select m.* from public.hub_messages m
    where m.deleted_at is null and public.hub_msg_can_read(m.student_id, m.thread)
  ), latest as (
    select distinct on (student_id, thread) student_id, thread, body, author_name, author_role, created_at
    from mine order by student_id, thread, created_at desc
  )
  select l.student_id, l.thread, left(l.body, 140), l.author_name, l.author_role, l.created_at,
    (select count(*)::int from mine x
       left join public.hub_message_reads r on r.user_id = auth.uid() and r.student_id = x.student_id and r.thread = x.thread
      where x.student_id = l.student_id and x.thread = l.thread
        and x.created_at > coalesce(r.last_read, 'epoch'::timestamptz)
        and (case when x.thread = 'staff' then x.author_id is distinct from auth.uid()
                  when x.thread = 'transport' then x.author_role = 'parent'
                  else public.hub_my_role() in ('admin', 'teacher') and x.author_role in ('parent', 'student') end))
  from latest l
  where public.hub_my_role() in ('admin', 'teacher', 'learning_assistant')
     or (l.thread = 'staff' and public.hub_my_role() = 'accountant')
     or (l.thread = 'transport' and public.hub_is_transport_coord())
  order by l.created_at desc
$fn$;

-- A parent's Transport message alerts the coordinators (not teachers or other admins).
create or replace function public.push_from_message()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  g text := public.hub_msg_student_grade(new.student_id);
  from_family boolean := new.author_role in ('parent', 'student');
  staff uuid[];
  family uuid[];
begin
  if new.legacy_id is not null then return new; end if;
  if new.thread = 'staff' then
    staff := case when new.author_id = public.hub_director_id()
                  then array[new.student_id::uuid]
                  else array[public.hub_director_id()] end;
    perform public.push_enqueue(staff, 'New message from ' || new.author_name, 'Open the Hub to read it.', '/');
    return new;
  end if;
  if from_family then
    if new.thread = 'transport' then
      staff := public.bus_coordinator_ids();
    elsif new.thread in ('office', 'director') then
      staff := array[public.hub_director_id()];
    else
      select array_agg(p.id) into staff from public.profiles p
      where p.id <> coalesce(new.author_id, '00000000-0000-0000-0000-000000000000'::uuid)
        and (p.role = 'admin'
             or (p.role = 'teacher' and g = any(p.grades_assigned))
             or (new.thread = 'family' and p.role = 'learning_assistant' and g = any(p.grades_assigned)));
    end if;
    perform public.push_enqueue(staff, 'New message from ' || new.author_name, 'Open the Hub to read it.', '/');
  else
    select array_agg(p.id) into family from public.profiles p
    where p.role = (case when new.thread = 'student' then 'student' else 'parent' end)
      and new.student_id = any(p.student_ids);
    perform public.push_enqueue(family,
      'New message from ' || new.author_name,
      case when new.thread = 'student' then 'Open the Hub to read it.' else 'Nouveau message de ' || new.author_name end,
      '/');
  end if;
  return new;
end $fn$;

revoke all on function public.bus_coordinator_ids(), public.hub_is_transport_coord(), public.bus_coordinators(), public.bus_set_coordinators(uuid[]) from public, anon;
grant execute on function public.bus_coordinator_ids(), public.hub_is_transport_coord(), public.bus_coordinators(), public.bus_set_coordinators(uuid[]) to authenticated;

-- 1. Alerts ---------------------------------------------------------------------------

create table if not exists public.bus_alerts (
  id uuid primary key default gen_random_uuid(),
  trip_date date not null default (public.bus_local_now())::date,
  trip text not null check (trip in ('morning', 'afternoon')),
  kind text not null check (kind in ('delay', 'breakdown', 'canceled', 'custom', 'all_clear')),
  body_en text not null,
  body_fr text not null,
  student_ids uuid[] not null default '{}',
  parent_ids uuid[] not null default '{}',
  reply_to uuid references public.bus_alerts(id) on delete set null,
  report_id uuid,
  sent_by uuid default auth.uid(),
  sent_at timestamptz not null default now()
);
create index if not exists bus_alerts_day on public.bus_alerts (trip_date, sent_at);

create table if not exists public.bus_problem_reports (
  id uuid primary key default gen_random_uuid(),
  trip_date date not null default (public.bus_local_now())::date,
  trip text not null check (trip in ('morning', 'afternoon')),
  kind text not null check (kind in ('delay', 'breakdown', 'accident', 'other')),
  note text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  handled_at timestamptz
);

alter table public.bus_alerts enable row level security;
alter table public.bus_problem_reports enable row level security;
drop policy if exists "director reads bus alerts" on public.bus_alerts;
create policy "director reads bus alerts" on public.bus_alerts for select to authenticated using (public.hub_is_transport_coord());
drop policy if exists "director reads bus reports" on public.bus_problem_reports;
create policy "director reads bus reports" on public.bus_problem_reports for select to authenticated using (public.hub_is_transport_coord());
revoke all on public.bus_alerts, public.bus_problem_reports from anon;
grant select on public.bus_alerts, public.bus_problem_reports to authenticated;

-- Children for one trip today, with whether they are on it and a family key
-- (siblings share their parents, so one message per family).
create or replace function public.bus_alert_targets(p_trip text)
returns table (student_id uuid, first_name text, route_order int, on_trip boolean, family text)
language plpgsql stable security definer set search_path = public as $fn$
declare d date := public.bus_local_now()::date;
begin
  if not public.hub_is_transport_coord() then raise exception 'Only the transport coordinator can send bus alerts'; end if;
  return query
  select s.id,
    coalesce(nullif(trim(s.first_name), ''), split_part(s.full_name, ' ', 1)),
    (case when p_trip = 'afternoon' then coalesce(r.afternoon_order, r.route_order) else r.route_order end)::int,
    not exists (select 1 from public.bus_skips k where k.student_id = s.id and k.skip_date = d and k.trip = p_trip),
    coalesce((select string_agg(g.parent_id::text, ',' order by g.parent_id) from public.student_guardians g where g.student_id = s.id), s.id::text)
  from public.bus_riders r join public.students s on s.id = r.student_id
  where r.active and s.withdrawn_on is null
  order by 3 nulls last, 2;
end $fn$;

create or replace function public.bus_alert_send(
  p_trip text, p_kind text, p_en text, p_fr text, p_students uuid[],
  p_reply_to uuid default null, p_report uuid default null)
returns jsonb
language plpgsql security definer set search_path = public as $fn$
declare
  aid uuid;
  t_en text; t_fr text;
  fam record;
  mids uuid[] := '{}';
  mid uuid;
  parents uuid[] := '{}';
  n int := 0;
  body text;
begin
  if not public.hub_is_transport_coord() then raise exception 'Only the transport coordinator can send bus alerts'; end if;
  if public.bus_parents_quiet() then
    raise exception 'A practice trip is on: parents get no bus notices. End the practice first.';
  end if;
  if coalesce(trim(p_en), '') = '' or coalesce(trim(p_fr), '') = '' then raise exception 'The message is empty'; end if;
  if coalesce(array_length(p_students, 1), 0) = 0 then raise exception 'Choose at least one family'; end if;

  t_en := case p_kind when 'breakdown' then 'URGENT: School bus problem'
                      when 'canceled' then 'URGENT: No school bus for this trip'
                      when 'delay' then 'School bus delay'
                      when 'all_clear' then 'School bus: all clear'
                      else 'School bus update' end;
  t_fr := case p_kind when 'breakdown' then 'URGENT : problème du car scolaire'
                      when 'canceled' then 'URGENT : pas de car scolaire pour ce trajet'
                      when 'delay' then 'Retard du car scolaire'
                      when 'all_clear' then 'Car scolaire : tout est rentré dans l''ordre'
                      else 'Information car scolaire' end;

  insert into public.bus_alerts (trip, kind, body_en, body_fr, student_ids, reply_to, report_id)
  values (p_trip, p_kind, trim(p_en), trim(p_fr), p_students, p_reply_to, p_report)
  returning id into aid;

  body := trim(p_en) || E'\n\n' || trim(p_fr);

  -- One message per family (Transport conversation), on the first child in route order.
  for fam in
    select fk, (array_agg(legacy_id order by ord nulls last))[1] legacy_id, array_agg(distinct pid) filter (where pid is not null) pids
    from (
      select s.legacy_id, r.route_order ord, g.parent_id pid,
        coalesce((select string_agg(g2.parent_id::text, ',' order by g2.parent_id) from public.student_guardians g2 where g2.student_id = s.id), s.id::text) fk
      from unnest(p_students) x(sid)
      join public.students s on s.id = x.sid
      left join public.bus_riders r on r.student_id = s.id
      left join public.student_guardians g on g.student_id = s.id
    ) q
    group by fk
  loop
    n := n + 1;
    if fam.legacy_id is not null then
      -- legacy_id set so push_from_message skips it: the notification below is the phone alert.
      insert into public.hub_messages (legacy_id, student_id, thread, author_id, author_name, author_role, body)
      values ('busalert:' || aid || ':' || n, fam.legacy_id, 'transport', auth.uid(), public.hub_author_name(auth.uid()), coalesce(public.hub_my_role(), 'admin'), body)
      returning id into mid;
      mids := mids || mid;
    end if;
    if fam.pids is not null then
      insert into public.notifications (user_id, student_id, kind, title, title_fr, body, body_fr, group_key)
      select pid, fam.legacy_id, 'bus', t_en, t_fr, trim(p_en), trim(p_fr), 'busalert:' || aid
      from unnest(fam.pids) pid;
      parents := parents || fam.pids;
    end if;
  end loop;

  update public.bus_alerts set parent_ids = parents where id = aid;
  if p_report is not null then
    update public.bus_problem_reports set handled_at = coalesce(handled_at, now()) where id = p_report;
  end if;
  return jsonb_build_object('alert_id', aid, 'message_ids', to_jsonb(mids), 'families', n, 'parents', coalesce(array_length(parents, 1), 0));
end $fn$;

-- Today's alerts (with how many parents have opened them) and the driver's reports.
create or replace function public.bus_alert_today()
returns jsonb
language plpgsql stable security definer set search_path = public as $fn$
declare d date := public.bus_local_now()::date;
begin
  if not public.hub_is_transport_coord() then return '{}'::jsonb; end if;
  return jsonb_build_object(
    'alerts', coalesce((select jsonb_agg(jsonb_build_object(
        'id', a.id, 'trip', a.trip, 'kind', a.kind, 'body_en', a.body_en, 'sent_at', a.sent_at,
        'student_ids', a.student_ids, 'reply_to', a.reply_to,
        'parents', coalesce(array_length(a.parent_ids, 1), 0),
        'seen', (select count(distinct nn.user_id) from public.notifications nn where nn.group_key = 'busalert:' || a.id and nn.read_at is not null)
      ) order by a.sent_at desc) from public.bus_alerts a where a.trip_date = d), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(jsonb_build_object(
        'id', r.id, 'trip', r.trip, 'kind', r.kind, 'note', r.note, 'created_at', r.created_at, 'handled_at', r.handled_at
      ) order by r.created_at desc) from public.bus_problem_reports r where r.trip_date = d), '[]'::jsonb)
  );
end $fn$;

-- The driver (or a bus helper) reports a problem. Alerts the transport coordinators only.
create or replace function public.bus_problem_report(p_trip text, p_kind text, p_note text default null)
returns uuid
language plpgsql security definer set search_path = public as $fn$
declare rid uuid; what text;
begin
  if not public.bus_is_staff() then raise exception 'Not allowed'; end if;
  insert into public.bus_problem_reports (trip, kind, note) values (p_trip, p_kind, nullif(trim(coalesce(p_note, '')), ''))
  returning id into rid;
  what := case p_kind when 'delay' then 'Delay' when 'breakdown' then 'Breakdown' when 'accident' then 'Accident' else 'Problem' end;
  insert into public.notifications (user_id, kind, title, title_fr, body, body_fr)
  select c, 'bus', 'URGENT: Bus driver reports a problem', 'URGENT : le chauffeur signale un problème',
    what || ' (' || p_trip || ' trip)' || coalesce(': ' || nullif(trim(coalesce(p_note, '')), ''), '') || '. Open Transport to alert the families.',
    what || ' (trajet du ' || case when p_trip = 'morning' then 'matin' else 'après-midi' end || ')' || coalesce(' : ' || nullif(trim(coalesce(p_note, '')), ''), '') || '.'
  from unnest(public.bus_coordinator_ids()) c;
  return rid;
end $fn$;

revoke all on function public.bus_alert_targets(text), public.bus_alert_send(text, text, text, text, uuid[], uuid, uuid),
  public.bus_alert_today(), public.bus_problem_report(text, text, text) from public, anon;
grant execute on function public.bus_alert_targets(text), public.bus_alert_send(text, text, text, text, uuid[], uuid, uuid),
  public.bus_alert_today(), public.bus_problem_report(text, text, text) to authenticated;

-- Phone alert text for a bus alert: the message itself, English then French
-- (other notifications keep their usual text).
create or replace function public.push_from_notification()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare r text := (select role from public.profiles where id = new.user_id);
begin
  perform public.push_enqueue(array[new.user_id],
    coalesce(new.title, 'BrightSteps Hub'),
    case when new.group_key like 'busalert:%' then left(new.body, 160) || E'\n' || left(coalesce(new.body_fr, ''), 160)
         when r = 'parent' then coalesce(new.title_fr, left(new.body, 160))
         else left(new.body, 160) end,
    case when new.kind = 'bus' and (new.title ilike '%5 minutes%' or new.title ilike 'The bus is a%your home%' or new.title ilike 'URGENT%') then '/?alert=bus'
         when new.group_key is not null then '/?t=' || left(md5(new.group_key), 12)
         else '/' end);
  return new;
end $fn$;
grant execute on function public.bus_coordinator_ids() to service_role;

-- Whether the Transport conversation should show for this child: the caller can read it,
-- and the child rides the school bus or the conversation already has messages.
create or replace function public.hub_msg_has_transport(p_student text)
returns boolean language sql stable security definer set search_path = public as $fn$
  select public.hub_msg_can_read(p_student, 'transport') and (
    exists (select 1 from public.students s join public.bus_riders r on r.student_id = s.id
            where s.legacy_id = p_student and r.active)
    or exists (select 1 from public.hub_messages m where m.student_id = p_student and m.thread = 'transport' and m.deleted_at is null))
$fn$;
revoke all on function public.hub_msg_has_transport(text) from public, anon;
grant execute on function public.hub_msg_has_transport(text) to authenticated;

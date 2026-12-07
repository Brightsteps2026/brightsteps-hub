-- Pick-up (Myri, 7 Dec 2026). Goes live for families in August 2027 (switched off until then;
-- the admin can see and test it).
--  * Parents keep the list of adults who may collect their child (photo optional).
--  * One-day permission: someone else collects today; parents send it before 12:00.
--  * Anyone working at the school can do dismissal: they see every child and record who collected.
--    Parents get a notice with the name and time.
--  * Someone not on the list: staff record the refused attempt; parents and the Director are told.
--  * "Must not collect" (court order) can only be set by the admin.

create table if not exists public.pickup_settings (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default false
);
insert into public.pickup_settings (id) values (1) on conflict do nothing;
alter table public.pickup_settings enable row level security;
drop policy if exists pickup_settings_read on public.pickup_settings;
create policy pickup_settings_read on public.pickup_settings for select to authenticated using (true);
drop policy if exists pickup_settings_admin on public.pickup_settings;
create policy pickup_settings_admin on public.pickup_settings for update to authenticated
  using (public.hub_my_role() = 'admin') with check (public.hub_my_role() = 'admin');
revoke all on public.pickup_settings from anon;
grant select, update on public.pickup_settings to authenticated;

create table if not exists public.pickup_people (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  kind text not null default 'allowed' check (kind in ('allowed','not_allowed')),
  full_name text not null,
  relationship text,
  phone text,
  id_number text,
  photo_path text,
  note text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists pickup_people_student on public.pickup_people (student_id);

create table if not exists public.pickup_today (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  pickup_date date not null,
  full_name text not null,
  phone text,
  id_number text,
  photo_path text,
  note text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists pickup_today_date on public.pickup_today (pickup_date);

create table if not exists public.pickup_log (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  pickup_date date not null default current_date,
  kind text not null check (kind in ('collected','refused')),
  person_id uuid references public.pickup_people(id) on delete set null,
  today_id uuid references public.pickup_today(id) on delete set null,
  collected_by text not null,
  note text,
  recorded_by uuid default auth.uid(),
  recorded_at timestamptz not null default now()
);
create unique index if not exists pickup_log_one_collect on public.pickup_log (student_id, pickup_date) where kind = 'collected';

alter table public.pickup_people enable row level security;
alter table public.pickup_today enable row level security;
alter table public.pickup_log enable row level security;
-- Everything goes through the functions below; direct reads: admin, and parents for their own child.
drop policy if exists pickup_people_read on public.pickup_people;
create policy pickup_people_read on public.pickup_people for select to authenticated
  using (public.hub_my_role() = 'admin' or (kind = 'allowed' and public.is_my_child(student_id)));
drop policy if exists pickup_today_read on public.pickup_today;
create policy pickup_today_read on public.pickup_today for select to authenticated
  using (public.hub_my_role() = 'admin' or public.is_my_child(student_id));
drop policy if exists pickup_log_read on public.pickup_log;
create policy pickup_log_read on public.pickup_log for select to authenticated
  using (public.hub_my_role() = 'admin' or public.is_my_child(student_id));
revoke all on public.pickup_people, public.pickup_today, public.pickup_log from anon;
grant select on public.pickup_people, public.pickup_today, public.pickup_log to authenticated;

create or replace function public.pickup_is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select public.hub_my_role() in ('admin','teacher','learning_assistant','accountant')
$$;

create or replace function public.pickup_on()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select enabled from public.pickup_settings where id = 1), false)
$$;

create or replace function public.pickup_child_name(p_student uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(trim(coalesce(first_name,'') || ' ' || coalesce(last_name,'')), ''), full_name) from public.students where id = p_student
$$;

-- Photos: parents see the photos for their own children; staff already see every attachment.
create or replace function public.pickup_my_photo_paths()
returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(p), '{}') from (
    select photo_path p from public.pickup_people where photo_path is not null and public.is_my_child(student_id)
    union all
    select photo_path from public.pickup_today where photo_path is not null and public.is_my_child(student_id)
  ) x
$$;
drop policy if exists "Pick-up photos: families" on storage.objects;
create policy "Pick-up photos: families" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and name like 'pickup/%' and name = any (coalesce((select public.pickup_my_photo_paths()), '{}')));

-- Parent: my children, their list, today's and coming one-day permissions, and the last pick-ups.
create or replace function public.pickup_my_children()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'student_id', s.id, 'name', public.pickup_child_name(s.id), 'grade', s.grade,
    'people', coalesce((select jsonb_agg(to_jsonb(p) - 'created_by' order by p.created_at) from public.pickup_people p where p.student_id = s.id and p.kind = 'allowed'), '[]'),
    'today', coalesce((select jsonb_agg(to_jsonb(t) - 'created_by' order by t.pickup_date) from public.pickup_today t where t.student_id = s.id and t.pickup_date >= current_date), '[]'),
    'log', coalesce((select jsonb_agg(jsonb_build_object('date', l.pickup_date, 'kind', l.kind, 'by', l.collected_by, 'at', l.recorded_at) order by l.recorded_at desc)
                     from (select * from public.pickup_log l2 where l2.student_id = s.id order by l2.recorded_at desc limit 10) l), '[]')
  ) order by s.grade), '[]')
  from public.students s
  where s.withdrawn_on is null and public.hub_my_role() = 'parent' and public.is_my_child(s.id)
$$;

-- Parent (own child, when switched on) or admin: add or change an allowed person.
create or replace function public.pickup_person_save(p jsonb)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare sid uuid := (p->>'student_id')::uuid; me text := public.hub_my_role(); pid uuid := nullif(p->>'id','')::uuid;
        k text := coalesce(nullif(p->>'kind',''), 'allowed'); cur public.pickup_people;
begin
  if me = 'parent' then
    if not public.is_my_child(sid) then raise exception 'Not allowed'; end if;
    if not public.pickup_on() then raise exception 'Pick-up is not open yet'; end if;
    k := 'allowed';
  elsif me <> 'admin' then raise exception 'Not allowed'; end if;
  if coalesce(trim(p->>'full_name'),'') = '' then raise exception 'Name needed'; end if;
  if nullif(p->>'photo_path','') is not null and p->>'photo_path' not like 'pickup/%' then raise exception 'Bad file'; end if;
  if pid is not null then
    select * into cur from public.pickup_people where id = pid and student_id = sid;
    if not found or (me = 'parent' and cur.kind <> 'allowed') then raise exception 'Not found'; end if;
    update public.pickup_people set full_name = left(trim(p->>'full_name'),120), relationship = nullif(left(trim(coalesce(p->>'relationship','')),60),''),
      phone = nullif(left(trim(coalesce(p->>'phone','')),40),''), id_number = nullif(left(trim(coalesce(p->>'id_number','')),60),''),
      photo_path = coalesce(nullif(p->>'photo_path',''), photo_path), note = nullif(left(trim(coalesce(p->>'note','')),300),''), kind = k
    where id = pid;
    return pid;
  end if;
  insert into public.pickup_people (student_id, kind, full_name, relationship, phone, id_number, photo_path, note)
  values (sid, k, left(trim(p->>'full_name'),120), nullif(left(trim(coalesce(p->>'relationship','')),60),''), nullif(left(trim(coalesce(p->>'phone','')),40),''),
          nullif(left(trim(coalesce(p->>'id_number','')),60),''), nullif(p->>'photo_path',''), nullif(left(trim(coalesce(p->>'note','')),300),''))
  returning id into pid;
  return pid;
end $$;

create or replace function public.pickup_person_delete(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare cur public.pickup_people;
begin
  select * into cur from public.pickup_people where id = p_id;
  if not found then return; end if;
  if public.hub_my_role() = 'admin' or (public.hub_my_role() = 'parent' and cur.kind = 'allowed' and public.is_my_child(cur.student_id) and public.pickup_on()) then
    delete from public.pickup_people where id = p_id;
  else raise exception 'Not allowed'; end if;
end $$;

-- Parent: someone else collects on a given day. Same day: before 12:00 (Abidjan time = UTC).
create or replace function public.pickup_today_add(p jsonb)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare sid uuid := (p->>'student_id')::uuid; me text := public.hub_my_role(); d date := coalesce(nullif(p->>'date','')::date, current_date); tid uuid;
begin
  if me = 'parent' then
    if not public.is_my_child(sid) then raise exception 'Not allowed'; end if;
    if not public.pickup_on() then raise exception 'Pick-up is not open yet'; end if;
    if d < current_date then raise exception 'Choose today or a later day'; end if;
    if d = current_date and (now() at time zone 'Africa/Abidjan')::time >= time '12:00' then raise exception 'TOO_LATE'; end if;
  elsif me <> 'admin' then raise exception 'Not allowed'; end if;
  if coalesce(trim(p->>'full_name'),'') = '' then raise exception 'Name needed'; end if;
  if nullif(p->>'photo_path','') is not null and p->>'photo_path' not like 'pickup/%' then raise exception 'Bad file'; end if;
  insert into public.pickup_today (student_id, pickup_date, full_name, phone, id_number, photo_path, note)
  values (sid, d, left(trim(p->>'full_name'),120), nullif(left(trim(coalesce(p->>'phone','')),40),''), nullif(left(trim(coalesce(p->>'id_number','')),60),''),
          nullif(p->>'photo_path',''), nullif(left(trim(coalesce(p->>'note','')),300),''))
  returning id into tid;
  return tid;
end $$;

create or replace function public.pickup_today_cancel(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare cur public.pickup_today;
begin
  select * into cur from public.pickup_today where id = p_id;
  if not found then return; end if;
  if public.hub_my_role() = 'admin' or (public.is_my_child(cur.student_id) and cur.pickup_date >= current_date) then
    delete from public.pickup_today where id = p_id;
  else raise exception 'Not allowed'; end if;
end $$;

-- Staff at dismissal: every child, who may collect them, today's permissions, bus riders, and what was recorded.
create or replace function public.pickup_gate_list(p_date date default current_date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.pickup_is_staff() then raise exception 'Not allowed'; end if;
  if not public.pickup_on() and public.hub_my_role() <> 'admin' then raise exception 'Pick-up is not open yet'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'student_id', s.id, 'name', public.pickup_child_name(s.id), 'grade', s.grade,
    'bus', exists (select 1 from public.bus_riders r where r.student_id = s.id and r.active)
           and not exists (select 1 from public.bus_skips k where k.student_id = s.id and k.skip_date = p_date and k.trip = 'afternoon'),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'kind', p.kind, 'full_name', p.full_name, 'relationship', p.relationship,
                         'phone', p.phone, 'id_number', p.id_number, 'photo_path', p.photo_path, 'note', p.note) order by p.kind, p.created_at)
                       from public.pickup_people p where p.student_id = s.id), '[]'),
    'today', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'full_name', t.full_name, 'phone', t.phone, 'id_number', t.id_number,
                         'photo_path', t.photo_path, 'note', t.note)) from public.pickup_today t where t.student_id = s.id and t.pickup_date = p_date), '[]'),
    'log', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'kind', l.kind, 'by', l.collected_by, 'at', l.recorded_at, 'note', l.note) order by l.recorded_at)
                     from public.pickup_log l where l.student_id = s.id and l.pickup_date = p_date), '[]')
  ) order by s.grade, public.pickup_child_name(s.id)) from public.students s where s.withdrawn_on is null), '[]');
end $$;

-- Staff: record who collected the child (one of the list, today's permission, or a parent/other with a note).
create or replace function public.pickup_record(p_student uuid, p_person uuid, p_today uuid, p_name text, p_note text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare nm text; who text; t text;
begin
  if not public.pickup_is_staff() then raise exception 'Not allowed'; end if;
  if not public.pickup_on() and public.hub_my_role() <> 'admin' then raise exception 'Pick-up is not open yet'; end if;
  if p_person is not null then
    select full_name || coalesce(' (' || relationship || ')', '') into who from public.pickup_people where id = p_person and student_id = p_student and kind = 'allowed';
    if who is null then raise exception 'This person may not collect this child'; end if;
  elsif p_today is not null then
    select full_name into who from public.pickup_today where id = p_today and student_id = p_student and pickup_date = current_date;
    if who is null then raise exception 'No permission for today'; end if;
  else
    who := nullif(trim(coalesce(p_name,'')), '');
    if who is null then raise exception 'Write who collected the child'; end if;
  end if;
  insert into public.pickup_log (student_id, kind, person_id, today_id, collected_by, note)
  values (p_student, 'collected', p_person, p_today, left(who,160), nullif(left(trim(coalesce(p_note,'')),300),''));
  if public.pickup_on() then
    nm := public.pickup_child_name(p_student);
    t := to_char(now() at time zone 'Africa/Abidjan', 'HH24:MI');
    insert into public.notifications (user_id, kind, title, body)
    select g.parent_id, 'pickup', left(coalesce(nm,'') || ' collected / récupéré(e)', 120),
           left(coalesce(nm,'') || ' was collected by ' || who || ' at ' || t || '. / ' || coalesce(nm,'') || ' a été récupéré(e) par ' || who || ' à ' || t || '.', 300)
    from public.student_guardians g where g.student_id = p_student;
  end if;
end $$;

-- Staff: someone not on the list tried to collect the child. Parents and the Director are told.
create or replace function public.pickup_refuse(p_student uuid, p_name text, p_note text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare nm text; t text;
begin
  if not public.pickup_is_staff() then raise exception 'Not allowed'; end if;
  if not public.pickup_on() and public.hub_my_role() <> 'admin' then raise exception 'Pick-up is not open yet'; end if;
  if coalesce(trim(p_name),'') = '' then raise exception 'Write the person''s name'; end if;
  insert into public.pickup_log (student_id, kind, collected_by, note)
  values (p_student, 'refused', left(trim(p_name),160), nullif(left(trim(coalesce(p_note,'')),300),''));
  nm := public.pickup_child_name(p_student);
  t := to_char(now() at time zone 'Africa/Abidjan', 'HH24:MI');
  insert into public.notifications (user_id, kind, title, body)
  values (public.hub_director_id(), 'pickup_refused', left('Pick-up refused: ' || coalesce(nm,''), 120),
          left(trim(p_name) || ' (not on the list) tried to collect ' || coalesce(nm,'') || ' at ' || t || '.' || coalesce(' ' || nullif(trim(p_note),''), ''), 300));
  if public.pickup_on() then
    insert into public.notifications (user_id, kind, title, body)
    select g.parent_id, 'pickup_refused', left('Pick-up refused / Récupération refusée', 120),
           left(trim(p_name) || ' asked to collect ' || coalesce(nm,'') || ' at ' || t || ' but is not on your list. The school kept your child and will call you. / '
                || trim(p_name) || ' a demandé à récupérer ' || coalesce(nm,'') || ' à ' || t || ' mais ne figure pas sur votre liste. L''école a gardé votre enfant et va vous appeler.', 300)
    from public.student_guardians g where g.student_id = p_student;
  end if;
end $$;

-- Staff: undo a mistake (same day only; admin any time).
create or replace function public.pickup_undo(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.pickup_is_staff() then raise exception 'Not allowed'; end if;
  delete from public.pickup_log where id = p_id and (pickup_date = current_date or public.hub_my_role() = 'admin');
end $$;

revoke all on function public.pickup_is_staff(), public.pickup_on(), public.pickup_child_name(uuid), public.pickup_my_photo_paths(),
  public.pickup_my_children(), public.pickup_person_save(jsonb), public.pickup_person_delete(uuid), public.pickup_today_add(jsonb),
  public.pickup_today_cancel(uuid), public.pickup_gate_list(date), public.pickup_record(uuid,uuid,uuid,text,text),
  public.pickup_refuse(uuid,text,text), public.pickup_undo(uuid) from public, anon;
grant execute on function public.pickup_on(), public.pickup_my_photo_paths(),
  public.pickup_my_children(), public.pickup_person_save(jsonb), public.pickup_person_delete(uuid), public.pickup_today_add(jsonb),
  public.pickup_today_cancel(uuid), public.pickup_gate_list(date), public.pickup_record(uuid,uuid,uuid,text,text),
  public.pickup_refuse(uuid,text,text), public.pickup_undo(uuid) to authenticated;

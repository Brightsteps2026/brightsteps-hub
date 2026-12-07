-- BrightSteps Hub: private messages between each staff member and the Director (7 Dec 2026)
-- Myri's choices: only the Director and that staff member see the conversation
-- (not Mr Patrick or any other admin); every staff account has one (teachers,
-- assistants, specialists, Mr Patrick, the accountant; not the bus, viewer or
-- former staff); new messages go out by phone notification and email.
--
-- Kept in hub_messages with thread = 'staff' and student_id = the staff member's
-- user id (as text). Safe to run again.

create or replace function public.hub_is_staff_role(r text)
returns boolean language sql immutable set search_path = public as $$
  select r in ('admin', 'teacher', 'learning_assistant', 'accountant')
$$;

-- The staff member a 'staff' thread belongs to, if that account is still staff.
create or replace function public.hub_staff_thread_ok(sid text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id::text = sid and public.hub_is_staff_role(p.role) and p.id <> public.hub_director_id())
$$;

create or replace function public.hub_msg_can_read(sid text, th text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare r text := public.hub_my_role();
begin
  if th = 'staff' then
    if not public.hub_staff_thread_ok(sid) then return false; end if;
    if public.hub_is_director() then return true; end if;
    return public.hub_is_staff_role(r) and auth.uid()::text = sid;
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
end $$;

create or replace function public.hub_msg_can_post(sid text, th text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  r text := public.hub_my_role();
  g text := public.hub_msg_student_grade(sid);
begin
  if th = 'staff' then return public.hub_msg_can_read(sid, th); end if;
  if th = 'student' and coalesce(g, '') not in ('Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8') then
    return false;
  end if;
  if th in ('office', 'director') then
    if public.hub_is_director() then return true; end if;
    return r = 'parent' and public.hub_msg_can_read(sid, th);
  end if;
  if r in ('admin', 'teacher', 'parent', 'student') then return public.hub_msg_can_read(sid, th); end if;
  return false;
end $$;

-- In a staff thread, "unread" means written by the other person.
create or replace function public.my_message_threads()
returns table(student_id text, thread text, last_body text, last_author_name text, last_author_role text, last_at timestamptz, unread integer)
language sql stable security definer set search_path = public as $$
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
                  else public.hub_my_role() in ('admin', 'teacher') and x.author_role in ('parent', 'student') end))
  from latest l
  where public.hub_my_role() in ('admin', 'teacher', 'learning_assistant')
     or (l.thread = 'staff' and public.hub_my_role() = 'accountant')
  order by l.created_at desc
$$;

create or replace function public.my_unread_messages()
returns table(student_id text, thread text, unread integer)
language sql stable security definer set search_path = public as $$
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
           when public.hub_my_role() in ('admin', 'teacher') then m.author_role in ('parent', 'student')
           else false end)
  group by m.student_id, m.thread
$$;

create or replace function public.mark_hub_thread_read(p_student text, p_thread text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.hub_msg_can_read(p_student, p_thread) then return; end if;
  if p_thread <> 'staff' and public.hub_my_role() in ('viewer', 'learning_assistant', 'accountant') then return; end if;
  insert into public.hub_message_reads (user_id, student_id, thread, last_read)
  values (auth.uid(), p_student, p_thread, now())
  on conflict (user_id, student_id, thread) do update set last_read = now();
end $$;

-- In a staff thread only the author or the Director can remove a message
-- (Mr Patrick, as admin, cannot remove the Director's messages in his own thread).
create or replace function public.remove_hub_message(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  update public.hub_messages set deleted_at = now(), deleted_by = auth.uid()
  where id = p_id and deleted_at is null
    and (author_id = auth.uid()
         or (thread = 'staff' and public.hub_is_director() and public.hub_msg_can_read(student_id, thread))
         or (thread <> 'staff' and public.hub_my_role() = 'admin' and public.hub_msg_can_post(student_id, thread)));
  if not found then raise exception 'You cannot remove this message'; end if;
end $$;

-- Names for the Director's "Write to a staff member" list and her inbox.
-- Everyone else gets nothing.
create or replace function public.hub_staff_people()
returns table(id uuid, name text, role text)
language sql stable security definer set search_path = public as $$
  select p.id, public.hub_author_name(p.id), p.role
  from public.profiles p
  where public.hub_is_director()
    and public.hub_is_staff_role(p.role) and p.id <> public.hub_director_id()
  order by 2
$$;
revoke all on function public.hub_staff_people() from anon, public;
grant execute on function public.hub_staff_people() to authenticated;

-- Phone notification: to the other person in the staff thread.
create or replace function public.push_from_message()
returns trigger language plpgsql security definer set search_path = public as $$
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
    if new.thread in ('office', 'director') then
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
end $$;

-- Allow the new thread name.
alter table public.hub_messages drop constraint if exists hub_messages_thread_check;
alter table public.hub_messages add constraint hub_messages_thread_check check (thread = any (array['family','student','office','director','staff']));
alter table public.hub_message_reads drop constraint if exists hub_message_reads_thread_check;
alter table public.hub_message_reads add constraint hub_message_reads_thread_check check (thread = any (array['family','student','office','director','staff']));

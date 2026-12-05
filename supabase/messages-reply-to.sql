-- BrightSteps Hub: reply to a specific message (Dec 2026). Already applied to the live database.
-- Everyone who can write in a thread can reply to a message of that same thread.
alter table public.hub_messages
  add column if not exists reply_to uuid references public.hub_messages(id) on delete set null;

-- New 4-argument version (the 3-argument one stays for Hub pages still open on old code).
create or replace function public.send_hub_message(p_student text, p_thread text, p_body text, p_reply_to uuid)
returns public.hub_messages language plpgsql volatile security definer set search_path = public as $fn$
declare
  b text := left(trim(coalesce(p_body, '')), 4000);
  row public.hub_messages;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if b = '' then raise exception 'The message is empty'; end if;
  if not public.hub_msg_can_post(p_student, p_thread) then raise exception 'You cannot write in this thread'; end if;
  if (select count(*) from public.hub_messages where author_id = auth.uid() and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'Too many messages, please wait a moment';
  end if;
  if p_reply_to is not null and not exists (
    select 1 from public.hub_messages
    where id = p_reply_to and student_id = p_student and thread = p_thread and deleted_at is null) then
    raise exception 'The message you are replying to is not in this thread';
  end if;

  insert into public.hub_messages (student_id, thread, author_id, author_name, author_role, body, reply_to)
  values (p_student, p_thread, auth.uid(), public.hub_author_name(auth.uid()), public.hub_my_role(), b, p_reply_to)
  returning * into row;

  insert into public.hub_message_reads (user_id, student_id, thread, last_read)
  values (auth.uid(), p_student, p_thread, row.created_at)
  on conflict (user_id, student_id, thread) do update set last_read = greatest(hub_message_reads.last_read, excluded.last_read);

  return row;
end $fn$;

revoke all on function public.send_hub_message(text, text, text, uuid) from public, anon;
grant execute on function public.send_hub_message(text, text, text, uuid) to authenticated;
notify pgrst, 'reload schema';

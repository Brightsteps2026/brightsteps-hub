-- BrightSteps Hub: report cards can be FINAL without being PUBLISHED (Myri, 14 Dec 2026)
-- Run once in Supabase > SQL Editor, BEFORE uploading the new code. Safe to run again.
-- Nothing is deleted and no report card changes status.
--
-- What it does:
--   * Adds a new status "final": the admin has approved the report card, but
--     families can't see it yet and nobody is notified or emailed.
--   * Only the admin can mark a report card final, reopen it or publish it.
--     Teachers can't change a final report card (same as a published one).
--   * Publishing a final report card later works exactly like today: bell notice
--     and email to the family at that moment.
--
-- Families still only ever see "published" report cards (policy "term reports: family read"),
-- and the bell notice (term_reports_notify) and email (notify-term-reports) still only fire on
-- "published", so they need no change.

-- 1. Allow the new status ---------------------------------------------------------------

alter table public.term_reports drop constraint if exists term_reports_status_check;
alter table public.term_reports add constraint term_reports_status_check
  check (status in ('draft', 'ready', 'changes', 'final', 'published'));

-- 2. Rules checked on every save (same as before, plus: final is locked for teachers) --

create or replace function public.term_reports_guard()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  me text := public.hub_my_role();
  gone date;
begin
  select st.grade, st.legacy_id, st.withdrawn_on into new.grade, new.hub_student_id, gone
  from public.students st where st.id = new.student_id;

  if new.grade is null then raise exception 'Student not found'; end if;

  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'INSERT' then new.emailed_at := null; else new.emailed_at := old.emailed_at; end if;

  if new.status = 'published' and gone is not null and (tg_op = 'INSERT' or old.status <> 'published') then
    raise exception 'This child has withdrawn: their report card is print only and cannot be published.';
  end if;

  if tg_op = 'INSERT' then
    if new.status not in ('draft', 'ready') and me is distinct from 'admin' then
      raise exception 'Only the admin can publish a report card';
    end if;
  else
    if old.status = 'published' and me is distinct from 'admin' then
      raise exception 'This report card is published. Ask the admin to unpublish it before changing it.';
    end if;
    if old.status = 'final' and me is distinct from 'admin' then
      raise exception 'This report card is final. Ask the admin to reopen it before changing it.';
    end if;
    -- Teachers: send for review (draft/changes -> ready) or take it back (ready -> draft). Everything else is the admin's.
    if new.status is distinct from old.status and me is distinct from 'admin'
       and not ((old.status in ('draft', 'changes') and new.status = 'ready') or (old.status = 'ready' and new.status = 'draft')) then
      raise exception 'Only the admin can publish or send back a report card';
    end if;
    -- Only the admin writes the review note.
    if me is distinct from 'admin' then new.review_note := old.review_note; end if;
  end if;

  if new.status = 'ready' and (tg_op = 'INSERT' or old.status is distinct from 'ready') then
    new.submitted_at := now(); new.submitted_by := auth.uid();
  end if;

  if new.status = 'final' then
    new.review_note := null;
  end if;

  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then
    new.published_at := now(); new.published_by := auth.uid();
    new.review_note := null;
  elsif new.status <> 'published' then
    new.published_at := null; new.published_by := null;
  end if;

  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $fn$;

-- 3. Review notices: reopening a final report card (final -> ready) is the admin's own
--    step, so it doesn't send the admin a "report cards to review" notice.

create or replace function public.term_reports_review_notify()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare child text := coalesce(new.content->'student'->>'name', 'a student');
begin
  if new.status = 'ready' and old.status is distinct from 'ready' and old.status is distinct from 'final' then
    insert into public.notifications (user_id, kind, title, body)
    select p.id, 'term_report_review', 'Report cards to review: ' || new.grade || ', Term ' || new.term,
           'A teacher sent report cards for your review. Open Report cards to read and approve them.'
    from public.profiles p
    where p.role = 'admin' and p.deactivated_at is null
      and not exists (select 1 from public.notifications n where n.user_id = p.id and n.kind = 'term_report_review'
                      and n.title = 'Report cards to review: ' || new.grade || ', Term ' || new.term and n.created_at > now() - interval '1 hour');
  elsif new.status = 'changes' and old.status is distinct from 'changes' and new.submitted_by is not null then
    insert into public.notifications (user_id, kind, title, body)
    values (new.submitted_by, 'term_report_review', 'Report card sent back: ' || child,
            coalesce('Review note: ' || nullif(new.review_note, ''), 'Please check it and send it for review again.'));
  end if;
  return new;
end $fn$;

-- 4. Check -------------------------------------------------------------------------------

select status, count(*) as report_cards from public.term_reports group by status order by status;

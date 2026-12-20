-- BrightSteps Hub: BrightPath, the student practice section (Myri, 20 Dec 2026).
-- Applied 20 Dec 2026. Safe to run again. Deletes nothing.
--
-- What it does:
--   * bp_skills: one row per standard or skill students practise (Math, ESL, Phonics), with
--     the grades it is for and the Common Core code (Math) so it lines up with Assessment.
--   * bp_items: the questions. Only questions Ms Myriam has approved reach students.
--     The correct answer never leaves the database before the student answers.
--   * bp_sessions: one practice set (a student working on one skill), with the photo of
--     the student's written work and the voice recordings (ESL speaking).
--   * bp_attempts: every answer, right or wrong, with whether a hint was used and the time spent.
--   * bp_assignments: practice a teacher (or Ms Myriam) sets for a grade, with a due date.
--   * bp_welcome_seen: a parent sees the BrightPath welcome screen once.
--   * bp_settings: families (parents and students) see BrightPath only once the admin turns it on.
--
-- Mastery (a "milestone"): at least 5 correct answers without a hint, on at least 2 different
-- days, and at least 80% correct over the last 8 answers. A mastered skill comes back for
-- review after 21 days without practice.
--
-- Who sees what:
--   admin: everything, edits and approves content, turns BrightPath on for families;
--   teachers and learning assistants: content (drafts included) and the progress of the
--     students in their grades; teachers set practice for their own grades;
--   a student: approved practice for their grade and their own progress (once turned on);
--   a parent: the same for their own children, and can run practice with a young child.

-- 1. Tables ---------------------------------------------------------------------------------

create table if not exists public.bp_settings (
  id smallint primary key default 1 check (id = 1),
  families_on boolean not null default false,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
insert into public.bp_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.bp_skills (
  id uuid primary key default gen_random_uuid(),
  subject text not null check (subject in ('math', 'esl', 'phonics')),
  grades text[] not null default '{}',
  code text not null,                 -- e.g. 3.NF.1 (Common Core, as in Assessment) or ESL.V.1
  title text not null,
  i_can text,                         -- "I can ..." shown to students
  strand text,                        -- e.g. Fractions, Vocabulary
  sort integer not null default 0,
  status text not null default 'draft' check (status in ('draft', 'approved')),
  approved_by uuid,
  approved_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (subject, code)
);

create table if not exists public.bp_items (
  id uuid primary key default gen_random_uuid(),
  skill_id uuid not null references public.bp_skills(id) on delete cascade,
  kind text not null check (kind in ('choice', 'number', 'text', 'listen', 'say')),
  -- choice: pick one of choices; number: type a number; text: type a word or short answer;
  -- listen: the device reads audio_text aloud, then pick one of choices;
  -- say: hear audio_text, record yourself saying it, compare (not marked right/wrong).
  prompt text not null,
  audio_text text,                    -- what the device reads aloud (ESL, Phonics)
  visual jsonb,                       -- optional simple picture: {"type":"bar","parts":4,"shaded":3}, {"type":"array","rows":3,"cols":4}...
  choices jsonb not null default '[]'::jsonb,   -- [{"id":"a","label":"3/4","icon":"Pencil"}]
  answer jsonb not null default '[]'::jsonb,    -- accepted answers: ["b"] for choice/listen, ["12"] for number, ["pencil"] for text
  hint text,
  explanation text,                   -- the worked steps, shown after answering
  difficulty smallint not null default 2 check (difficulty between 1 and 3),
  show_work boolean not null default true,
  source text not null default 'BrightSteps',
  sort integer not null default 0,
  status text not null default 'draft' check (status in ('draft', 'approved')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_by uuid,
  updated_at timestamptz not null default now()
);
create index if not exists bp_items_skill on public.bp_items (skill_id, status);

create table if not exists public.bp_assignments (
  id uuid primary key default gen_random_uuid(),
  skill_id uuid not null references public.bp_skills(id) on delete cascade,
  grades text[] not null default '{}',
  title text,
  due_date date,
  questions smallint not null default 8 check (questions between 3 and 20),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists bp_assignments_due on public.bp_assignments (due_date);

create table if not exists public.bp_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  hub_student_id text not null,
  skill_id uuid not null references public.bp_skills(id) on delete cascade,
  assignment_id uuid references public.bp_assignments(id) on delete set null,
  started_by uuid default auth.uid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  work_photos jsonb not null default '[]'::jsonb,   -- photos of the work on paper
  voice jsonb not null default '[]'::jsonb          -- [{"item_id":..., "path":..., "name":...}]
);
create index if not exists bp_sessions_student on public.bp_sessions (student_id, started_at desc);

create table if not exists public.bp_attempts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.bp_sessions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  skill_id uuid not null references public.bp_skills(id) on delete cascade,
  item_id uuid not null references public.bp_items(id) on delete cascade,
  answer text,
  correct boolean,                    -- null for "say" items (not marked)
  used_hint boolean not null default false,
  seconds integer not null default 0 check (seconds between 0 and 1800),
  answered_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists bp_attempts_student_skill on public.bp_attempts (student_id, skill_id, created_at desc);

create table if not exists public.bp_welcome_seen (
  user_id uuid primary key default auth.uid(),
  seen_at timestamptz not null default now()
);

alter table public.bp_settings enable row level security;
alter table public.bp_skills enable row level security;
alter table public.bp_items enable row level security;
alter table public.bp_assignments enable row level security;
alter table public.bp_sessions enable row level security;
alter table public.bp_attempts enable row level security;
alter table public.bp_welcome_seen enable row level security;

-- 2. Helpers --------------------------------------------------------------------------------

create or replace function public.bp_families_on()
returns boolean language sql stable security definer set search_path = public as $fn$
  select coalesce((select families_on from public.bp_settings where id = 1), false)
$fn$;

create or replace function public.bp_is_staff()
returns boolean language sql stable security definer set search_path = public as $fn$
  select coalesce(public.hub_my_role() in ('admin', 'teacher', 'learning_assistant'), false)
$fn$;

-- May the signed-in person see this student's BrightPath work?
create or replace function public.bp_can_see(p_student uuid)
returns boolean language sql stable security definer set search_path = public as $fn$
  select exists (
    select 1 from public.students st
    where st.id = p_student
      and (
        public.hub_my_role() = 'admin'
        or (public.hub_my_role() in ('teacher', 'learning_assistant') and st.grade = any (public.gb_view_grades()))
        or (public.hub_my_role() in ('parent', 'student') and public.bp_families_on()
            and public.hub_my_student_ids() ? st.legacy_id)
      )
  )
$fn$;

-- May the signed-in person practise for this student (student themself, a parent, or the admin trying it)?
create or replace function public.bp_can_practise(p_student uuid)
returns boolean language sql stable security definer set search_path = public as $fn$
  select exists (
    select 1 from public.students st
    where st.id = p_student
      and (
        public.hub_my_role() = 'admin'
        or (public.hub_my_role() in ('parent', 'student') and public.bp_families_on()
            and public.hub_my_student_ids() ? st.legacy_id)
      )
  )
$fn$;

create or replace function public.bp_student_uuid(p_hub_id text)
returns uuid language sql stable security definer set search_path = public as $fn$
  select id from public.students where legacy_id = p_hub_id
$fn$;

-- 3. Table rules ----------------------------------------------------------------------------
-- Families never read bp_items directly (answers stay hidden); they use the functions below.

drop policy if exists "bp settings read" on public.bp_settings;
create policy "bp settings read" on public.bp_settings for select to authenticated using (true);
drop policy if exists "bp settings write" on public.bp_settings;
create policy "bp settings write" on public.bp_settings for update to authenticated
  using (public.hub_my_role() = 'admin') with check (public.hub_my_role() = 'admin');

drop policy if exists "bp skills read" on public.bp_skills;
create policy "bp skills read" on public.bp_skills for select to authenticated
  using (public.bp_is_staff() or (status = 'approved' and public.bp_families_on() and public.hub_my_role() in ('parent', 'student')));
drop policy if exists "bp skills write" on public.bp_skills;
create policy "bp skills write" on public.bp_skills for all to authenticated
  using (public.hub_my_role() = 'admin') with check (public.hub_my_role() = 'admin');

drop policy if exists "bp items read" on public.bp_items;
create policy "bp items read" on public.bp_items for select to authenticated using (public.bp_is_staff());
drop policy if exists "bp items write" on public.bp_items;
create policy "bp items write" on public.bp_items for all to authenticated
  using (public.hub_my_role() = 'admin') with check (public.hub_my_role() = 'admin');

drop policy if exists "bp assignments read" on public.bp_assignments;
create policy "bp assignments read" on public.bp_assignments for select to authenticated
  using (
    public.hub_my_role() = 'admin'
    or (public.hub_my_role() in ('teacher', 'learning_assistant') and grades && public.gb_view_grades())
    or (public.hub_my_role() in ('parent', 'student') and public.bp_families_on() and grades && public.hw_child_grades())
  );
drop policy if exists "bp assignments write" on public.bp_assignments;
create policy "bp assignments write" on public.bp_assignments for all to authenticated
  using (public.hub_my_role() = 'admin' or (public.hub_my_role() = 'teacher' and cardinality(grades) > 0 and grades <@ public.gb_edit_grades()))
  with check (public.hub_my_role() = 'admin' or (public.hub_my_role() = 'teacher' and cardinality(grades) > 0 and grades <@ public.gb_edit_grades()));

drop policy if exists "bp sessions read" on public.bp_sessions;
create policy "bp sessions read" on public.bp_sessions for select to authenticated using (public.bp_can_see(student_id));

drop policy if exists "bp attempts read" on public.bp_attempts;
create policy "bp attempts read" on public.bp_attempts for select to authenticated using (public.bp_can_see(student_id));

drop policy if exists "bp welcome own" on public.bp_welcome_seen;
create policy "bp welcome own" on public.bp_welcome_seen for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select on public.bp_settings, public.bp_skills, public.bp_items, public.bp_assignments, public.bp_sessions, public.bp_attempts to authenticated;
grant update on public.bp_settings to authenticated;
grant insert, update, delete on public.bp_skills, public.bp_items, public.bp_assignments to authenticated;
grant select, insert, update, delete on public.bp_welcome_seen to authenticated;

-- Content edits keep who and when.
create or replace function public.bp_touch_item()
returns trigger language plpgsql set search_path = public as $fn$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $fn$;
drop trigger if exists bp_items_touch on public.bp_items;
create trigger bp_items_touch before insert or update on public.bp_items
  for each row execute function public.bp_touch_item();

-- 4. Progress -------------------------------------------------------------------------------

-- Status of one skill for one student: not_started | practicing | mastered | review.
create or replace function public.bp_skill_status(p_student uuid, p_skill uuid)
returns text language sql stable security definer set search_path = public as $fn$
  with a as (
    select correct, used_hint, created_at from public.bp_attempts
    where student_id = p_student and skill_id = p_skill and correct is not null
  ),
  last8 as (select correct from a order by created_at desc limit 8),
  clean as (select created_at from a where correct and not used_hint)
  select case
    when not exists (select 1 from a) then 'not_started'
    when (select count(*) from clean) >= 5
     and (select count(distinct (created_at at time zone 'Africa/Abidjan')::date) from clean) >= 2
     and (select avg(case when correct then 1.0 else 0 end) from last8) >= 0.8
    then case when (select max(created_at) from a) < now() - interval '21 days' then 'review' else 'mastered' end
    else 'practicing'
  end
$fn$;

-- Everything one student's BrightPath home needs.
create or replace function public.bp_student_overview(p_hub_student text)
returns jsonb language plpgsql stable security definer set search_path = public as $fn$
declare
  sid uuid := public.bp_student_uuid(p_hub_student);
  g text;
  staff boolean := public.bp_is_staff();
begin
  if sid is null or not public.bp_can_see(sid) then raise exception 'Not allowed'; end if;
  select grade into g from public.students where id = sid;
  return jsonb_build_object(
    'grade', g,
    'skills', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'subject', s.subject, 'code', s.code, 'title', s.title, 'i_can', s.i_can, 'strand', s.strand,
        'status', public.bp_skill_status(sid, s.id),
        'questions', (select count(*) from public.bp_items i where i.skill_id = s.id and i.status = 'approved'),
        'answered', (select count(*) from public.bp_attempts t where t.student_id = sid and t.skill_id = s.id),
        'correct', (select count(*) from public.bp_attempts t where t.student_id = sid and t.skill_id = s.id and t.correct),
        'last_at', (select max(created_at) from public.bp_attempts t where t.student_id = sid and t.skill_id = s.id)
      ) order by s.subject, s.sort, s.code)
      from public.bp_skills s
      where g = any (s.grades) and (s.status = 'approved' or staff)
        and exists (select 1 from public.bp_items i where i.skill_id = s.id and (i.status = 'approved' or staff))
    ), '[]'::jsonb),
    'week', jsonb_build_object(
      'answered', (select count(*) from public.bp_attempts t where t.student_id = sid and t.created_at > now() - interval '7 days' and t.correct is not null),
      'first_try', (select count(*) from public.bp_attempts t where t.student_id = sid and t.created_at > now() - interval '7 days' and t.correct and not t.used_hint),
      'seconds', (select coalesce(sum(seconds), 0) from public.bp_attempts t where t.student_id = sid and t.created_at > now() - interval '7 days'),
      'days', (select count(distinct (created_at at time zone 'Africa/Abidjan')::date) from public.bp_attempts t where t.student_id = sid and t.created_at > now() - interval '7 days')
    ),
    'assignments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'skill_id', a.skill_id, 'title', coalesce(a.title, s.title), 'subject', s.subject, 'code', s.code,
        'due_date', a.due_date, 'questions', a.questions,
        'by', (select full_name from public.profiles p where p.id = a.created_by),
        'done', (select count(*) from public.bp_attempts t join public.bp_sessions se on se.id = t.session_id
                 where se.assignment_id = a.id and t.student_id = sid)
      ) order by a.due_date nulls last)
      from public.bp_assignments a join public.bp_skills s on s.id = a.skill_id
      where g = any (a.grades) and (a.due_date is null or a.due_date >= (now() at time zone 'Africa/Abidjan')::date - 7)
    ), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(x order by x->>'started_at' desc) from (
        select jsonb_build_object(
          'id', se.id, 'skill', s.title, 'subject', s.subject, 'code', s.code, 'started_at', se.started_at,
          'answered', (select count(*) from public.bp_attempts t where t.session_id = se.id and t.correct is not null),
          'correct', (select count(*) from public.bp_attempts t where t.session_id = se.id and t.correct),
          'work_photos', se.work_photos, 'voice', se.voice
        ) as x
        from public.bp_sessions se join public.bp_skills s on s.id = se.skill_id
        where se.student_id = sid order by se.started_at desc limit 12
      ) r
    ), '[]'::jsonb)
  );
end $fn$;

-- Start a practice set: returns the session and the questions WITHOUT answers.
-- Questions the student has not yet got right come first, then a mix.
create or replace function public.bp_start(p_hub_student text, p_skill uuid, p_count int default 8, p_assignment uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  sid uuid := public.bp_student_uuid(p_hub_student);
  ses uuid;
  staff_preview boolean := public.hub_my_role() = 'admin';
  n int := greatest(3, least(coalesce(p_count, 8), 20));
begin
  if sid is null or not public.bp_can_practise(sid) then raise exception 'Not allowed'; end if;
  if not exists (select 1 from public.bp_skills s join public.students st on st.id = sid
                 where s.id = p_skill and st.grade = any (s.grades) and (s.status = 'approved' or staff_preview)) then
    raise exception 'This practice is not for this grade';
  end if;
  insert into public.bp_sessions (student_id, hub_student_id, skill_id, assignment_id)
    values (sid, p_hub_student, p_skill, p_assignment) returning id into ses;
  return jsonb_build_object('session_id', ses, 'items', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', i.id, 'kind', i.kind, 'prompt', i.prompt, 'audio_text', i.audio_text, 'visual', i.visual,
      'choices', (select coalesce(jsonb_agg(c order by random()), '[]'::jsonb) from jsonb_array_elements(i.choices) c),
      'hint', i.hint is not null, 'show_work', i.show_work, 'difficulty', i.difficulty
    ) order by q.rank)
    from (
      select i.id, row_number() over (order by
        exists (select 1 from public.bp_attempts t where t.student_id = sid and t.item_id = i.id and t.correct),
        i.difficulty, random()) as rank
      from public.bp_items i where i.skill_id = p_skill and (i.status = 'approved' or staff_preview)
    ) q join public.bp_items i on i.id = q.id
    where q.rank <= n
  ), '[]'::jsonb));
end $fn$;

-- The hint for one question (counts as "used a hint" on the next answer).
create or replace function public.bp_hint(p_session uuid, p_item uuid)
returns text language plpgsql stable security definer set search_path = public as $fn$
declare se public.bp_sessions;
begin
  select * into se from public.bp_sessions where id = p_session;
  if se.id is null or not public.bp_can_practise(se.student_id) then raise exception 'Not allowed'; end if;
  return (select hint from public.bp_items where id = p_item and skill_id = se.skill_id);
end $fn$;

-- Check one answer: records it and returns whether it is right, the right answer and the steps.
create or replace function public.bp_answer(p_session uuid, p_item uuid, p_answer text, p_used_hint boolean default false, p_seconds int default 0)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  se public.bp_sessions;
  it public.bp_items;
  given text := lower(btrim(coalesce(p_answer, '')));
  ok boolean;
begin
  select * into se from public.bp_sessions where id = p_session;
  if se.id is null or not public.bp_can_practise(se.student_id) then raise exception 'Not allowed'; end if;
  select * into it from public.bp_items where id = p_item and skill_id = se.skill_id;
  if it.id is null then raise exception 'Question not found'; end if;
  if it.kind = 'say' then
    ok := null;
  elsif it.kind = 'number' then
    ok := exists (select 1 from jsonb_array_elements_text(it.answer) a
                  where regexp_replace(lower(a), '[\s,]', '', 'g') = regexp_replace(given, '[\s,]', '', 'g'));
  else
    ok := exists (select 1 from jsonb_array_elements_text(it.answer) a
                  where lower(btrim(a)) = given);
  end if;
  insert into public.bp_attempts (session_id, student_id, skill_id, item_id, answer, correct, used_hint, seconds)
    values (se.id, se.student_id, se.skill_id, it.id, left(p_answer, 200), ok, coalesce(p_used_hint, false),
            greatest(0, least(coalesce(p_seconds, 0), 1800)));
  return jsonb_build_object('correct', ok, 'answer', it.answer, 'explanation', it.explanation,
    'status', public.bp_skill_status(se.student_id, se.skill_id));
end $fn$;

-- Finish a set, with the photos of the work on paper.
create or replace function public.bp_finish(p_session uuid, p_photos jsonb default '[]'::jsonb)
returns void language plpgsql security definer set search_path = public as $fn$
declare se public.bp_sessions;
begin
  select * into se from public.bp_sessions where id = p_session;
  if se.id is null or not public.bp_can_practise(se.student_id) then raise exception 'Not allowed'; end if;
  update public.bp_sessions
     set finished_at = coalesce(finished_at, now()),
         work_photos = case when jsonb_typeof(p_photos) = 'array' then work_photos || p_photos else work_photos end
   where id = p_session;
end $fn$;

-- Keep a voice recording (ESL speaking) on the set.
create or replace function public.bp_add_voice(p_session uuid, p_item uuid, p_file jsonb)
returns void language plpgsql security definer set search_path = public as $fn$
declare se public.bp_sessions;
begin
  select * into se from public.bp_sessions where id = p_session;
  if se.id is null or not public.bp_can_practise(se.student_id) then raise exception 'Not allowed'; end if;
  update public.bp_sessions set voice = voice || jsonb_build_array(p_file || jsonb_build_object('item_id', p_item))
   where id = p_session;
end $fn$;

-- Class view for staff: each student of a grade, milestones per subject and this week's work.
create or replace function public.bp_class_progress(p_grade text)
returns jsonb language plpgsql stable security definer set search_path = public as $fn$
begin
  if not (public.hub_my_role() = 'admin'
          or (public.hub_my_role() in ('teacher', 'learning_assistant') and p_grade = any (public.gb_view_grades()))) then
    raise exception 'Not allowed';
  end if;
  return jsonb_build_object(
    'skills', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'subject', s.subject, 'code', s.code, 'title', s.title, 'status', s.status) order by s.subject, s.sort, s.code)
               from public.bp_skills s where p_grade = any (s.grades)), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
        'hub_id', st.legacy_id, 'name', st.full_name_txt,
        'statuses', (select coalesce(jsonb_object_agg(s.id, public.bp_skill_status(st.id, s.id)), '{}'::jsonb)
                     from public.bp_skills s where p_grade = any (s.grades)),
        'week_seconds', (select coalesce(sum(seconds), 0) from public.bp_attempts t where t.student_id = st.id and t.created_at > now() - interval '7 days'),
        'week_answered', (select count(*) from public.bp_attempts t where t.student_id = st.id and t.created_at > now() - interval '7 days' and t.correct is not null),
        'week_correct', (select count(*) from public.bp_attempts t where t.student_id = st.id and t.created_at > now() - interval '7 days' and t.correct),
        'last_at', (select max(created_at) from public.bp_attempts t where t.student_id = st.id)
      ) order by st.full_name_txt)
      from (select s.*, coalesce(nullif(trim(coalesce(s.first_name, '') || ' ' || coalesce(s.last_name, '')), ''), s.full_name) as full_name_txt
            from public.students s where s.grade = p_grade and s.withdrawn_on is null) st
    ), '[]'::jsonb),
    'struggling', coalesce((
      select jsonb_agg(x) from (
        select jsonb_build_object('skill_id', s.id, 'code', s.code, 'title', s.title,
          'below', count(distinct t.student_id) filter (where r.acc < 0.6),
          'students', count(distinct t.student_id)) as x
        from public.bp_skills s
        join public.bp_attempts t on t.skill_id = s.id and t.correct is not null and t.created_at > now() - interval '30 days'
        join public.students st on st.id = t.student_id and st.grade = p_grade
        join lateral (select avg(case when t2.correct then 1.0 else 0 end) acc from public.bp_attempts t2
                      where t2.student_id = t.student_id and t2.skill_id = s.id and t2.correct is not null) r on true
        group by s.id, s.code, s.title
        having count(distinct t.student_id) filter (where r.acc < 0.6) > 0
        order by count(distinct t.student_id) filter (where r.acc < 0.6) desc limit 5
      ) z
    ), '[]'::jsonb)
  );
end $fn$;

-- Files: parents can open the photos and recordings saved on their children's sets.
create or replace function public.bp_my_file_paths()
returns text[] language sql stable security definer set search_path = public as $fn$
  select coalesce(array_agg(f->>'path'), '{}')
  from public.bp_sessions se,
       lateral jsonb_array_elements(se.work_photos || se.voice) f
  where public.hub_my_role() in ('parent', 'student') and public.hub_my_student_ids() ? se.hub_student_id
$fn$;

drop policy if exists "BrightPath files: families" on storage.objects;
create policy "BrightPath files: families" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and name like 'brightpath/%' and name = any (coalesce((select public.bp_my_file_paths()), '{}')));

do $do$
declare f text;
begin
  foreach f in array array[
    'bp_families_on()', 'bp_is_staff()', 'bp_can_see(uuid)', 'bp_can_practise(uuid)', 'bp_student_uuid(text)',
    'bp_skill_status(uuid, uuid)', 'bp_student_overview(text)', 'bp_start(text, uuid, integer, uuid)',
    'bp_hint(uuid, uuid)', 'bp_answer(uuid, uuid, text, boolean, integer)', 'bp_finish(uuid, jsonb)',
    'bp_add_voice(uuid, uuid, jsonb)', 'bp_class_progress(text)', 'bp_my_file_paths()'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $do$;

-- 5. Update, same day (20 Dec 2026) ----------------------------------------------------------
-- The admin can try BrightPath as any student ("Try it"): those answers are marked preview and
-- never count in the student's progress. Status 'practicing' (American spelling).
alter table public.bp_attempts add column if not exists preview boolean not null default false;

CREATE OR REPLACE FUNCTION public.bp_answer(p_session uuid, p_item uuid, p_answer text, p_used_hint boolean DEFAULT false, p_seconds integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  se public.bp_sessions;
  it public.bp_items;
  given text := lower(btrim(coalesce(p_answer, '')));
  ok boolean;
begin
  select * into se from public.bp_sessions where id = p_session;
  if se.id is null or not public.bp_can_practise(se.student_id) then raise exception 'Not allowed'; end if;
  select * into it from public.bp_items where id = p_item and skill_id = se.skill_id;
  if it.id is null then raise exception 'Question not found'; end if;
  if it.kind = 'say' then
    ok := null;
  elsif it.kind = 'number' then
    ok := exists (select 1 from jsonb_array_elements_text(it.answer) a
                  where regexp_replace(lower(a), '[\s,]', '', 'g') = regexp_replace(given, '[\s,]', '', 'g'));
  else
    ok := exists (select 1 from jsonb_array_elements_text(it.answer) a
                  where regexp_replace(lower(btrim(a)), '\s+', ' ', 'g') = regexp_replace(given, '\s+', ' ', 'g'));
  end if;
  insert into public.bp_attempts (session_id, student_id, skill_id, item_id, answer, correct, used_hint, seconds, preview)
    values (se.id, se.student_id, se.skill_id, it.id, left(p_answer, 200), ok, coalesce(p_used_hint, false),
            greatest(0, least(coalesce(p_seconds, 0), 1800)), public.hub_my_role() = 'admin');
  return jsonb_build_object('correct', ok, 'answer', it.answer, 'explanation', it.explanation,
    'status', public.bp_skill_status(se.student_id, se.skill_id));
end $function$
;

CREATE OR REPLACE FUNCTION public.bp_class_progress(p_grade text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not (public.hub_my_role() = 'admin'
          or (public.hub_my_role() in ('teacher', 'learning_assistant') and p_grade = any (public.gb_view_grades()))) then
    raise exception 'Not allowed';
  end if;
  return jsonb_build_object(
    'skills', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'subject', s.subject, 'code', s.code, 'title', s.title, 'status', s.status) order by s.subject, s.sort, s.code)
               from public.bp_skills s where p_grade = any (s.grades)), '[]'::jsonb),
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
        'hub_id', st.legacy_id, 'name', st.full_name_txt,
        'statuses', (select coalesce(jsonb_object_agg(s.id, public.bp_skill_status(st.id, s.id)), '{}'::jsonb)
                     from public.bp_skills s where p_grade = any (s.grades)),
        'week_seconds', (select coalesce(sum(seconds), 0) from public.bp_attempts t where t.student_id = st.id and not t.preview and t.created_at > now() - interval '7 days'),
        'week_answered', (select count(*) from public.bp_attempts t where t.student_id = st.id and not t.preview and t.created_at > now() - interval '7 days' and t.correct is not null),
        'week_correct', (select count(*) from public.bp_attempts t where t.student_id = st.id and not t.preview and t.created_at > now() - interval '7 days' and t.correct),
        'last_at', (select max(created_at) from public.bp_attempts t where t.student_id = st.id and not t.preview)
      ) order by st.full_name_txt)
      from (select s.*, coalesce(nullif(trim(coalesce(s.first_name, '') || ' ' || coalesce(s.last_name, '')), ''), s.full_name) as full_name_txt
            from public.students s where s.grade = p_grade and s.withdrawn_on is null) st
    ), '[]'::jsonb),
    'struggling', coalesce((
      select jsonb_agg(x) from (
        select jsonb_build_object('skill_id', s.id, 'code', s.code, 'title', s.title,
          'below', count(distinct t.student_id) filter (where r.acc < 0.6),
          'students', count(distinct t.student_id)) as x
        from public.bp_skills s
        join public.bp_attempts t on t.skill_id = s.id and t.correct is not null and not t.preview and t.created_at > now() - interval '30 days'
        join public.students st on st.id = t.student_id and st.grade = p_grade
        join lateral (select avg(case when t2.correct then 1.0 else 0 end) acc from public.bp_attempts t2
                      where t2.student_id = t.student_id and t2.skill_id = s.id and t2.correct is not null and not t2.preview) r on true
        group by s.id, s.code, s.title
        having count(distinct t.student_id) filter (where r.acc < 0.6) > 0
        order by count(distinct t.student_id) filter (where r.acc < 0.6) desc limit 5
      ) z
    ), '[]'::jsonb)
  );
end $function$
;

CREATE OR REPLACE FUNCTION public.bp_skill_status(p_student uuid, p_skill uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with a as (
    select correct, used_hint, created_at from public.bp_attempts
    where student_id = p_student and skill_id = p_skill and correct is not null and not preview
  ),
  last8 as (select correct from a order by created_at desc limit 8),
  clean as (select created_at from a where correct and not used_hint)
  select case
    when not exists (select 1 from a) then 'not_started'
    when (select count(*) from clean) >= 5
     and (select count(distinct (created_at at time zone 'Africa/Abidjan')::date) from clean) >= 2
     and (select avg(case when correct then 1.0 else 0 end) from last8) >= 0.8
    then case when (select max(created_at) from a) < now() - interval '21 days' then 'review' else 'mastered' end
    else 'practicing'
  end
$function$
;

CREATE OR REPLACE FUNCTION public.bp_student_overview(p_hub_student text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  sid uuid := public.bp_student_uuid(p_hub_student);
  g text;
  staff boolean := public.bp_is_staff();
begin
  if sid is null or not public.bp_can_see(sid) then raise exception 'Not allowed'; end if;
  select grade into g from public.students where id = sid;
  return jsonb_build_object(
    'grade', g,
    'skills', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'subject', s.subject, 'code', s.code, 'title', s.title, 'i_can', s.i_can, 'strand', s.strand,
        'skill_status', s.status,
        'status', public.bp_skill_status(sid, s.id),
        'questions', (select count(*) from public.bp_items i where i.skill_id = s.id and (i.status = 'approved' or staff)),
        'answered', (select count(*) from public.bp_attempts t where t.student_id = sid and t.skill_id = s.id and not t.preview),
        'correct', (select count(*) from public.bp_attempts t where t.student_id = sid and t.skill_id = s.id and t.correct and not t.preview),
        'last_at', (select max(created_at) from public.bp_attempts t where t.student_id = sid and t.skill_id = s.id and not t.preview)
      ) order by s.subject, s.sort, s.code)
      from public.bp_skills s
      where g = any (s.grades) and (s.status = 'approved' or staff)
        and exists (select 1 from public.bp_items i where i.skill_id = s.id and (i.status = 'approved' or staff))
    ), '[]'::jsonb),
    'week', jsonb_build_object(
      'answered', (select count(*) from public.bp_attempts t where t.student_id = sid and not t.preview and t.created_at > now() - interval '7 days' and t.correct is not null),
      'first_try', (select count(*) from public.bp_attempts t where t.student_id = sid and not t.preview and t.created_at > now() - interval '7 days' and t.correct and not t.used_hint),
      'seconds', (select coalesce(sum(seconds), 0) from public.bp_attempts t where t.student_id = sid and not t.preview and t.created_at > now() - interval '7 days'),
      'days', (select count(distinct (created_at at time zone 'Africa/Abidjan')::date) from public.bp_attempts t where t.student_id = sid and not t.preview and t.created_at > now() - interval '7 days')
    ),
    'assignments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id, 'skill_id', a.skill_id, 'title', coalesce(a.title, s.title), 'subject', s.subject, 'code', s.code,
        'due_date', a.due_date, 'questions', a.questions,
        'by', (select full_name from public.profiles p where p.id = a.created_by),
        'done', (select count(*) from public.bp_attempts t join public.bp_sessions se on se.id = t.session_id
                 where se.assignment_id = a.id and t.student_id = sid and not t.preview)
      ) order by a.due_date nulls last)
      from public.bp_assignments a join public.bp_skills s on s.id = a.skill_id
      where g = any (a.grades) and (s.status = 'approved' or staff)
        and (a.due_date is null or a.due_date >= (now() at time zone 'Africa/Abidjan')::date - 7)
    ), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(x order by x->>'started_at' desc) from (
        select jsonb_build_object(
          'id', se.id, 'skill', s.title, 'subject', s.subject, 'code', s.code, 'started_at', se.started_at,
          'answered', (select count(*) from public.bp_attempts t where t.session_id = se.id and t.correct is not null),
          'correct', (select count(*) from public.bp_attempts t where t.session_id = se.id and t.correct),
          'work_photos', se.work_photos, 'voice', se.voice
        ) as x
        from public.bp_sessions se join public.bp_skills s on s.id = se.skill_id
        where se.student_id = sid
          and exists (select 1 from public.bp_attempts t where t.session_id = se.id and not t.preview)
        order by se.started_at desc limit 12
      ) r
    ), '[]'::jsonb)
  );
end $function$
;

-- 6. One grade per standard (Myri, 20 Dec 2026) --------------------------------------------------
-- Practice for one grade must never appear in another. Phonics and ESL were renamed to the school's
-- own standard codes (Assessment), each with one grade; PreK got its own copies of the easier
-- phonics questions (drafts). Applied as a one-off data change; from now on the rule is enforced:
alter table public.bp_skills drop constraint if exists bp_skills_one_grade;
alter table public.bp_skills add constraint bp_skills_one_grade check (cardinality(grades) = 1);

-- 7. Number answers (20 Dec 2026) --------------------------------------------------------------
-- Number answers are compared as numbers: 0.3 = 0.30, 4,25 (French decimal comma) = 4.25,
-- 8,000 = 8000, and the minus sign − is the same as -. Function bp_num(text); bp_answer uses it.

-- 8. Written math answers (20 Dec 2026) -------------------------------------------------------
-- bp_norm(text): × * · and x are the same, − – and - are the same, ÷ is /, x² = x^2, spaces around operators
-- and brackets are ignored, 12×(3+4) = 12(3+4); other spaces count once (1 5/12 stays a mixed number).
-- bp_answer compares written answers with bp_norm, numbers with bp_num.

-- 9. Tries, work on screen, teacher views (20 Dec 2026, applied as migration brightpath_tries_and_work)
-- bp_attempts.try_no and bp_attempts.work (picture of the work written in the work area).
-- bp_answer(session, item, answer, used_hint, seconds, work): 3 tries for typed answers, 2 for choices;
--   the right answer and steps are only returned on the last try or when right.
-- Mastery counts first tries only (try_no = 1, no hint).
-- bp_student_answers(hub_student, days): staff; every question with each try, answer, work, hint, time.
-- bp_class_missed(grade): staff; questions most often wrong on the first try, with common wrong answers.

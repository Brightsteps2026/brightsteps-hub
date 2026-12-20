-- BrightPath ESL levels (Myri, 20 Dec 2026)
-- PreK-Grade 2: ESL by grade, like every other subject.
-- Grades 3-8: ESL by English level (Beginner, Intermediate, Advanced = close to exiting ESL).
-- A short placement check (standard ESL.PLACE, "grade" ESL Placement) sets the level the first time;
-- the teacher or the admin can change it at any time, and a level set by staff is never overwritten by a placement.
-- Level standards keep one value in grades: 'ESL Beginner' / 'ESL Intermediate' / 'ESL Advanced'.

create table if not exists public.bp_esl_levels (
  student_id uuid primary key references public.students(id) on delete cascade,
  level text not null check (level in ('Beginner', 'Intermediate', 'Advanced')),
  source text not null check (source in ('placement', 'staff')),
  placement_score int,
  placement_total int,
  set_by uuid,
  set_at timestamptz not null default now()
);
alter table public.bp_esl_levels enable row level security;
revoke all on public.bp_esl_levels from anon, authenticated;

create or replace function public.bp_upper_grade(g text) returns boolean language sql immutable as $$
  select g in ('Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8')
$$;

-- Does this standard belong to this student? Same grade, or (Grades 3-8) the student's ESL level,
-- or the placement check while the student has no level yet.
create or replace function public.bp_skill_fits(p_student uuid, p_grades text[]) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.students st
    left join public.bp_esl_levels l on l.student_id = st.id
    where st.id = p_student and (
      st.grade = any (p_grades)
      or (public.bp_upper_grade(st.grade) and l.level is not null and ('ESL ' || l.level) = any (p_grades))
      or (public.bp_upper_grade(st.grade) and l.level is null and 'ESL Placement' = any (p_grades))
    )
  )
$$;

create or replace function public.bp_set_esl_level(p_hub_student text, p_level text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare sid uuid := public.bp_student_uuid(p_hub_student);
begin
  if not public.bp_is_staff() or public.hub_my_role() = 'learning_assistant' then raise exception 'Not allowed'; end if;
  if sid is null then raise exception 'Student not found'; end if;
  if p_level is null or p_level = '' then
    delete from public.bp_esl_levels where student_id = sid;  -- back to "needs placement"
    return;
  end if;
  insert into public.bp_esl_levels (student_id, level, source, set_by, set_at)
    values (sid, p_level, 'staff', auth.uid(), now())
  on conflict (student_id) do update set level = excluded.level, source = 'staff', set_by = auth.uid(), set_at = now();
end $$;
revoke all on function public.bp_set_esl_level(text, text) from public, anon;
grant execute on function public.bp_set_esl_level(text, text) to authenticated;

create or replace function public.bp_esl_levels_for(p_grade text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.bp_is_staff() then raise exception 'Not allowed'; end if;
  return coalesce((select jsonb_object_agg(st.legacy_id, jsonb_build_object('level', l.level, 'source', l.source,
            'score', l.placement_score, 'total', l.placement_total, 'at', l.set_at))
    from public.bp_esl_levels l join public.students st on st.id = l.student_id
    where p_grade is null or st.grade = p_grade), '{}'::jsonb);
end $$;
revoke all on function public.bp_esl_levels_for(text) from public, anon;
grant execute on function public.bp_esl_levels_for(text) to authenticated;

-- Updated functions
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
    'esl_upper', public.bp_upper_grade(g),
    'esl_level', (select jsonb_build_object('level', l.level, 'source', l.source, 'score', l.placement_score, 'total', l.placement_total)
                  from public.bp_esl_levels l where l.student_id = sid),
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
      where public.bp_skill_fits(sid, s.grades) and (s.status = 'approved' or staff)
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
end $function$;

CREATE OR REPLACE FUNCTION public.bp_start(p_hub_student text, p_skill uuid, p_count integer DEFAULT 8, p_assignment uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  sid uuid := public.bp_student_uuid(p_hub_student);
  ses uuid;
  staff_preview boolean := public.hub_my_role() = 'admin';
  n int := greatest(3, least(coalesce(p_count, 8), 20));
  is_place boolean := exists (select 1 from public.bp_skills where id = p_skill and code = 'ESL.PLACE');
begin
  if sid is null or not public.bp_can_practise(sid) then raise exception 'Not allowed'; end if;
  if not exists (select 1 from public.bp_skills s join public.students st on st.id = sid
                 where s.id = p_skill and public.bp_skill_fits(sid, s.grades) and (s.status = 'approved' or staff_preview)) then
    raise exception 'This practice is not for this grade';
  end if;
  if is_place then n := 15; end if;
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
        case when is_place then i.sort else 0 end,
        exists (select 1 from public.bp_attempts t where t.student_id = sid and t.item_id = i.id and t.correct),
        i.difficulty, random()) as rank
      from public.bp_items i where i.skill_id = p_skill and (i.status = 'approved' or staff_preview)
    ) q join public.bp_items i on i.id = q.id
    where q.rank <= n
  ), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.bp_answer(p_session uuid, p_item uuid, p_answer text, p_used_hint boolean DEFAULT false, p_seconds integer DEFAULT 0, p_work jsonb DEFAULT NULL::jsonb)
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
  n int;
  max_tries int;
  final boolean;
begin
  select * into se from public.bp_sessions where id = p_session;
  if se.id is null or not public.bp_can_practise(se.student_id) then raise exception 'Not allowed'; end if;
  select * into it from public.bp_items where id = p_item and skill_id = se.skill_id;
  if it.id is null then raise exception 'Question not found'; end if;
  -- Tries per question: 3 for typed answers, 2 for choices, 1 for speaking.
  max_tries := case when exists (select 1 from public.bp_skills k where k.id = se.skill_id and k.code = 'ESL.PLACE') then 1
                    when it.kind in ('number', 'text') then 3 when it.kind in ('choice', 'listen') then 2 else 1 end;
  select count(*) into n from public.bp_attempts where session_id = se.id and item_id = it.id;
  if n >= max_tries or exists (select 1 from public.bp_attempts where session_id = se.id and item_id = it.id and correct) then
    raise exception 'This question is finished';
  end if;
  if it.kind = 'say' then
    ok := null;
  elsif it.kind = 'number' then
    ok := public.bp_num(given) is not null and exists (select 1 from jsonb_array_elements_text(it.answer) a where public.bp_num(a) = public.bp_num(given));
  else
    ok := exists (select 1 from jsonb_array_elements_text(it.answer) a where public.bp_norm(a) = public.bp_norm(given));
  end if;
  insert into public.bp_attempts (session_id, student_id, skill_id, item_id, answer, correct, used_hint, seconds, preview, try_no, work)
    values (se.id, se.student_id, se.skill_id, it.id, left(p_answer, 200), ok, coalesce(p_used_hint, false),
            greatest(0, least(coalesce(p_seconds, 0), 1800)), public.hub_my_role() = 'admin', n + 1,
            case when jsonb_typeof(p_work) = 'object' then p_work else null end);
  final := ok is not false or n + 1 >= max_tries;
  return jsonb_build_object('correct', ok, 'final', final, 'try', n + 1, 'tries_left', max_tries - n - 1,
    'answer', case when final then it.answer else null end,
    'explanation', case when final then it.explanation else null end,
    'status', public.bp_skill_status(se.student_id, se.skill_id));
end $function$;

CREATE OR REPLACE FUNCTION public.bp_finish(p_session uuid, p_photos jsonb DEFAULT '[]'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare se public.bp_sessions;
begin
  select * into se from public.bp_sessions where id = p_session;
  if se.id is null or not public.bp_can_practise(se.student_id) then raise exception 'Not allowed'; end if;
  update public.bp_sessions
     set finished_at = coalesce(finished_at, now()),
         work_photos = case when jsonb_typeof(p_photos) = 'array' then work_photos || p_photos else work_photos end
   where id = p_session;
  -- ESL placement check: 0-6 right = Beginner, 7-11 = Intermediate, 12-15 = Advanced.
  -- Never overwrites a level set by a teacher or the admin; admin "Try it" never sets a level.
  if exists (select 1 from public.bp_skills k where k.id = se.skill_id and k.code = 'ESL.PLACE')
     and public.hub_my_role() <> 'admin' then
    declare r int; tot int;
    begin
      select count(*) filter (where correct), count(*) into r, tot
        from public.bp_attempts where session_id = p_session and correct is not null;
      if tot >= 10 then
        insert into public.bp_esl_levels (student_id, level, source, placement_score, placement_total, set_by)
          values (se.student_id, case when r >= 12 then 'Advanced' when r >= 7 then 'Intermediate' else 'Beginner' end,
                  'placement', r, tot, auth.uid())
        on conflict (student_id) do update set level = excluded.level, source = 'placement',
          placement_score = excluded.placement_score, placement_total = excluded.placement_total,
          set_by = excluded.set_by, set_at = now()
          where public.bp_esl_levels.source = 'placement';
      end if;
    end;
  end if;
end $function$;

-- BrightPath word problems (Myri, 27 Dec 2026): once a student improves on a math concept, word problems join the practice.
-- "Improving" = at least 5 first tries on this standard, and 4 of the last 5 right without a hint.
-- Then up to 3 questions of the next set (1 in a very short set) are word problems, at the end of the set.
-- The admin always sees them in "Try it". bp_start also tells the screen which questions are word problems.
alter table public.bp_items add column if not exists word_problem boolean not null default false;

create or replace function public.bp_improving(p_student uuid, p_skill uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  with last5 as (
    select correct and not used_hint as ok from public.bp_attempts
    where student_id = p_student and skill_id = p_skill and correct is not null and not preview and try_no = 1
    order by created_at desc limit 5
  )
  select count(*) = 5 and count(*) filter (where ok) >= 4 from last5
$$;
revoke all on function public.bp_improving(uuid, uuid) from public, anon, authenticated;

create or replace function public.bp_start(p_hub_student text, p_skill uuid, p_count integer default 8, p_assignment uuid default null::uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  sid uuid := public.bp_student_uuid(p_hub_student);
  ses uuid;
  staff_preview boolean := public.hub_my_role() = 'admin';
  n int := greatest(3, least(coalesce(p_count, 8), 20));
  is_place boolean := exists (select 1 from public.bp_skills where id = p_skill and code = 'ESL.PLACE');
  w int := 0; -- how many word problems in this set
begin
  if sid is null or not public.bp_can_practise(sid) then raise exception 'Not allowed'; end if;
  if not exists (select 1 from public.bp_skills s join public.students st on st.id = sid
                 where s.id = p_skill and public.bp_skill_fits(sid, s.grades) and (s.status = 'approved' or staff_preview)) then
    raise exception 'This practice is not for this grade';
  end if;
  if is_place then n := 15; end if;
  if staff_preview or public.bp_improving(sid, p_skill) then
    select least(count(*), case when n >= 5 then 3 else 1 end) into w
      from public.bp_items i where i.skill_id = p_skill and i.word_problem and (i.status = 'approved' or staff_preview);
  end if;
  insert into public.bp_sessions (student_id, hub_student_id, skill_id, assignment_id)
    values (sid, p_hub_student, p_skill, p_assignment) returning id into ses;
  return jsonb_build_object('session_id', ses, 'items', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', i.id, 'kind', i.kind, 'prompt', i.prompt, 'audio_text', i.audio_text, 'visual', i.visual,
      'choices', (select coalesce(jsonb_agg(c order by random()), '[]'::jsonb) from jsonb_array_elements(i.choices) c),
      'hint', i.hint is not null, 'show_work', i.show_work, 'difficulty', i.difficulty, 'word_problem', i.word_problem
    ) order by i.word_problem, q.rank)
    from (
      select i.id, i.word_problem as wp, row_number() over (partition by i.word_problem order by
        case when is_place then i.sort else 0 end,
        exists (select 1 from public.bp_attempts t where t.student_id = sid and t.item_id = i.id and t.correct),
        i.difficulty, random()) as rank
      from public.bp_items i where i.skill_id = p_skill and (i.status = 'approved' or staff_preview)
    ) q join public.bp_items i on i.id = q.id
    where q.rank <= case when q.wp then w else n - w end
  ), '[]'::jsonb));
end $function$;

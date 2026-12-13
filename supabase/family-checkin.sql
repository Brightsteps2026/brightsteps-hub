-- Family check-in (Myri, 13 Dec 2026): the language questionnaire (named, per child) plus two anonymous parts,
-- opinion on the Language Policy and opinion of the school (recommend 0-10, what we do best, what to improve).
-- Anonymous for real: the answers tables hold no parent id and only the date (no time). Who has answered is kept
-- apart in checkin_done, with no answers. Names reach the school only through family_volunteers, when a parent
-- ticks "join the review group" or "you can contact me to recommend BrightSteps".
-- Each round (e.g. '2027-01', later '2027-05') is answered once per parent; set lang_survey_settings.round for a new one.
-- Replaces the first version of lang_policy_feedback (which held the parent id; it was empty).

alter table public.lang_survey_settings add column if not exists round text not null default '2027-01';

create table if not exists public.checkin_done (
  parent_id uuid not null,
  round text not null,
  part text not null check (part in ('policy','school')),
  primary key (parent_id, round, part)
);
alter table public.checkin_done enable row level security;
revoke all on public.checkin_done from anon, authenticated;

drop function if exists public.lang_feedback_mine();
drop function if exists public.lang_feedback_results();
drop table if exists public.lang_policy_feedback;
create table public.lang_policy_feedback (
  id uuid primary key default gen_random_uuid(),
  round text not null,
  fits text not null check (fits in ('yes','mostly','no')),
  missing text,
  submitted_on date not null default current_date
);
alter table public.lang_policy_feedback enable row level security;
revoke all on public.lang_policy_feedback from anon, authenticated;

create table if not exists public.school_survey_answers (
  id uuid primary key default gen_random_uuid(),
  round text not null,
  score int not null check (score between 0 and 10),
  best text[] not null default '{}',
  improve text[] not null default '{}',
  comment text,
  submitted_on date not null default current_date
);
alter table public.school_survey_answers enable row level security;
revoke all on public.school_survey_answers from anon, authenticated;

create table if not exists public.family_volunteers (
  parent_id uuid not null,
  round text not null,
  kind text not null check (kind in ('policy_group','recommend_contact')),
  primary key (parent_id, round, kind)
);
alter table public.family_volunteers enable row level security;
revoke all on public.family_volunteers from anon, authenticated;

create or replace function public.survey_topics()
returns text[] language sql immutable as $$
  select array['teachers','learning','english','french','communication','wellbeing','activities','canteen','bus','facilities','value']
$$;

create or replace function public.checkin_mine()
returns table (round text, policy_done boolean, school_done boolean)
language sql stable security definer set search_path = public as $$
  select st.round,
    exists (select 1 from public.checkin_done d where d.parent_id = auth.uid() and d.round = st.round and d.part = 'policy'),
    exists (select 1 from public.checkin_done d where d.parent_id = auth.uid() and d.round = st.round and d.part = 'school')
  from public.lang_survey_settings st where st.id = 1
$$;

create or replace function public.lang_feedback_submit(p jsonb)
returns void language plpgsql volatile security definer set search_path = public as $$
declare st public.lang_survey_settings;
begin
  select * into st from public.lang_survey_settings where id = 1;
  if public.hub_my_role() <> 'parent' then raise exception 'Only parents can answer'; end if;
  if not st.is_open then raise exception 'The questionnaire is closed'; end if;
  if coalesce(p->>'fits','') not in ('yes','mostly','no') then raise exception 'Please choose an answer'; end if;
  insert into public.checkin_done (parent_id, round, part) values (auth.uid(), st.round, 'policy')
  on conflict do nothing;
  if not found then raise exception 'Already answered. Thank you!'; end if;
  insert into public.lang_policy_feedback (round, fits, missing)
  values (st.round, p->>'fits', nullif(left(trim(coalesce(p->>'missing','')),1000),''));
  if coalesce((p->>'join_group')::boolean, false) then
    insert into public.family_volunteers (parent_id, round, kind) values (auth.uid(), st.round, 'policy_group') on conflict do nothing;
  end if;
end $$;

create or replace function public.school_survey_submit(p jsonb)
returns void language plpgsql volatile security definer set search_path = public as $$
declare st public.lang_survey_settings; sc int := nullif(p->>'score','')::int; b text[]; i text[];
begin
  select * into st from public.lang_survey_settings where id = 1;
  if public.hub_my_role() <> 'parent' then raise exception 'Only parents can answer'; end if;
  if not st.is_open then raise exception 'The questionnaire is closed'; end if;
  if sc is null or sc < 0 or sc > 10 then raise exception 'Please choose a number from 0 to 10'; end if;
  select coalesce(array_agg(distinct x), '{}') into b from jsonb_array_elements_text(coalesce(p->'best','[]')) x where x = any(public.survey_topics());
  select coalesce(array_agg(distinct x), '{}') into i from jsonb_array_elements_text(coalesce(p->'improve','[]')) x where x = any(public.survey_topics());
  if cardinality(b) > 2 or cardinality(i) > 2 then raise exception 'Choose up to 2'; end if;
  insert into public.checkin_done (parent_id, round, part) values (auth.uid(), st.round, 'school')
  on conflict do nothing;
  if not found then raise exception 'Already answered. Thank you!'; end if;
  insert into public.school_survey_answers (round, score, best, improve, comment)
  values (st.round, sc, b, i, nullif(left(trim(coalesce(p->>'comment','')),1000),''));
  if coalesce((p->>'contact')::boolean, false) then
    insert into public.family_volunteers (parent_id, round, kind) values (auth.uid(), st.round, 'recommend_contact') on conflict do nothing;
  end if;
end $$;

-- Admin only. No names in these two.
create or replace function public.lang_feedback_results()
returns table (round text, fits text, missing text, submitted_on date)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.hub_my_role() <> 'admin' then raise exception 'Only the admin can see this'; end if;
  return query select f.round, f.fits, f.missing, f.submitted_on from public.lang_policy_feedback f order by f.submitted_on desc;
end $$;

create or replace function public.school_survey_results()
returns table (round text, score int, best text[], improve text[], comment text, submitted_on date)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.hub_my_role() <> 'admin' then raise exception 'Only the admin can see this'; end if;
  return query select a.round, a.score, a.best, a.improve, a.comment, a.submitted_on from public.school_survey_answers a order by a.submitted_on desc;
end $$;

-- Admin only. Parents who chose to give their name.
create or replace function public.checkin_volunteers()
returns table (round text, kind text, parent_name text, email text)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.hub_my_role() <> 'admin' then raise exception 'Only the admin can see this'; end if;
  return query select v.round, v.kind, pr.full_name, pr.email from public.family_volunteers v
    left join public.profiles pr on pr.id = v.parent_id order by v.kind, pr.full_name;
end $$;

-- How many parents answered each part this round (counts only).
create or replace function public.checkin_counts()
returns table (round text, parents int, policy int, school int)
language plpgsql stable security definer set search_path = public as $$
declare r text := (select s.round from public.lang_survey_settings s where s.id = 1);
begin
  if public.hub_my_role() <> 'admin' then raise exception 'Only the admin can see this'; end if;
  return query select r,
    (select count(distinct g.parent_id)::int from public.student_guardians g join public.students s on s.id = g.student_id where s.withdrawn_on is null),
    (select count(*)::int from public.checkin_done d where d.round = r and d.part = 'policy'),
    (select count(*)::int from public.checkin_done d where d.round = r and d.part = 'school');
end $$;

create or replace function public.lang_survey_open(p_open boolean, p_deadline date default null)
returns int language plpgsql volatile security definer set search_path = public as $$
declare n int := 0; st public.lang_survey_settings; d text;
begin
  if public.hub_my_role() <> 'admin' then raise exception 'Only the admin can do this'; end if;
  update public.lang_survey_settings set is_open = p_open, deadline = coalesce(p_deadline, deadline),
    opened_at = case when p_open then now() else opened_at end where id = 1 returning * into st;
  if p_open then
    d := case when st.deadline is not null then to_char(st.deadline, 'DD/MM') end;
    insert into public.notifications (user_id, kind, title, body)
    select distinct g.parent_id, 'language_survey',
      'Family check-in / Questionnaire des familles',
      left('About 8 minutes on your Dashboard' || coalesce(', by ' || d, '') || ': your child''s languages and your opinion (anonymous). '
        || '/ Environ 8 minutes sur votre tableau de bord' || coalesce(', avant le ' || d, '') || ' : les langues de votre enfant et votre avis (anonyme).', 300)
    from public.student_guardians g join public.students s on s.id = g.student_id where s.withdrawn_on is null;
    get diagnostics n = row_count;
  end if;
  return n;
end $$;

revoke all on function public.survey_topics(), public.checkin_mine(), public.lang_feedback_submit(jsonb), public.school_survey_submit(jsonb),
  public.lang_feedback_results(), public.school_survey_results(), public.checkin_volunteers(), public.checkin_counts(),
  public.lang_survey_open(boolean,date) from public, anon;
grant execute on function public.survey_topics(), public.checkin_mine(), public.lang_feedback_submit(jsonb), public.school_survey_submit(jsonb),
  public.lang_feedback_results(), public.school_survey_results(), public.checkin_volunteers(), public.checkin_counts(),
  public.lang_survey_open(boolean,date) to authenticated;

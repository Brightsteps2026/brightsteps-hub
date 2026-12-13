-- Family language questionnaire and Language Policy feedback (Myri, 13 Dec 2026).
-- Evidence for the Language Policy (accreditation checklist item pol1lang).
-- 1. One language profile per child (named): first language, home languages, languages read/written,
--    languages of previous schools, French at home, offer to read a story in class. Admin and teachers can read it.
-- 2. Feedback on the policy, one per parent. Stored with the parent id only to stop duplicates;
--    nobody can read the table directly. The admin sees answers through lang_feedback_results(),
--    which shows a name only when the parent offered to join the review group.
-- Closed until Myri opens it (Accreditation page); opening notifies every parent.

create table if not exists public.lang_survey_settings (
  id int primary key default 1 check (id = 1),
  is_open boolean not null default false,
  deadline date,
  opened_at timestamptz
);
insert into public.lang_survey_settings (id) values (1) on conflict do nothing;
alter table public.lang_survey_settings enable row level security;
drop policy if exists lang_survey_settings_read on public.lang_survey_settings;
create policy lang_survey_settings_read on public.lang_survey_settings for select to authenticated using (true);
revoke all on public.lang_survey_settings from anon;
grant select on public.lang_survey_settings to authenticated;

create table if not exists public.family_language_profiles (
  student_id uuid primary key references public.students(id) on delete cascade,
  first_language text not null,
  home_languages text[] not null default '{}',
  who_speaks text,
  read_write text[] not null default '{}',
  previous_school_languages text[] not null default '{}',
  french_level text check (french_level in ('none','some','comfortable','home')),
  can_read_in_class boolean not null default false,
  note text,
  source text not null default 'hub' check (source in ('hub','paper')),
  submitted_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);
alter table public.family_language_profiles enable row level security;
drop policy if exists flp_staff on public.family_language_profiles;
create policy flp_staff on public.family_language_profiles for select to authenticated
  using (public.hub_my_role() in ('admin','teacher','learning_assistant'));
drop policy if exists flp_parent on public.family_language_profiles;
create policy flp_parent on public.family_language_profiles for select to authenticated
  using (public.is_my_child(student_id));
revoke all on public.family_language_profiles from anon;
grant select on public.family_language_profiles to authenticated;

create table if not exists public.lang_policy_feedback (
  parent_id uuid primary key default auth.uid(),
  fits text check (fits in ('yes','mostly','no')),
  missing text,
  join_group boolean not null default false,
  submitted_at timestamptz not null default now()
);
alter table public.lang_policy_feedback enable row level security;
revoke all on public.lang_policy_feedback from anon, authenticated;

create or replace function public.lang_clean(a jsonb)
returns text[] language sql immutable as $$
  select coalesce(array_agg(distinct left(trim(x),40)) filter (where trim(x) <> ''), '{}')
  from jsonb_array_elements_text(coalesce(a,'[]'::jsonb)) x
$$;

create or replace function public.lang_survey_my_children()
returns table (student_id uuid, name text, grade text, is_open boolean, deadline date, first_language text, home_languages text[],
               who_speaks text, read_write text[], previous_school_languages text[], french_level text, can_read_in_class boolean,
               note text, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, coalesce(nullif(trim(coalesce(s.first_name,'') || ' ' || coalesce(s.last_name,'')), ''), s.full_name), s.grade,
    st.is_open, st.deadline, p.first_language, p.home_languages, p.who_speaks, p.read_write, p.previous_school_languages,
    p.french_level, p.can_read_in_class, p.note, p.updated_at
  from public.students s cross join public.lang_survey_settings st
  left join public.family_language_profiles p on p.student_id = s.id
  where s.withdrawn_on is null and public.hub_my_role() = 'parent' and public.is_my_child(s.id)
  order by s.grade
$$;

create or replace function public.lang_profile_submit(p jsonb)
returns void language plpgsql volatile security definer set search_path = public as $$
declare sid uuid := (p->>'student_id')::uuid; me text := public.hub_my_role(); fl text := nullif(p->>'french_level','');
begin
  if me = 'parent' then
    if not public.is_my_child(sid) then raise exception 'Not allowed'; end if;
    if not (select is_open from public.lang_survey_settings where id = 1) then raise exception 'The questionnaire is closed'; end if;
  elsif me <> 'admin' then
    raise exception 'Not allowed';
  end if;
  if coalesce(trim(p->>'first_language'),'') = '' then raise exception 'Please give the first language'; end if;
  insert into public.family_language_profiles as f (student_id, first_language, home_languages, who_speaks, read_write,
    previous_school_languages, french_level, can_read_in_class, note, source, submitted_by, updated_at)
  values (sid, left(trim(p->>'first_language'),40), public.lang_clean(p->'home_languages'),
    nullif(left(trim(coalesce(p->>'who_speaks','')),300),''), public.lang_clean(p->'read_write'),
    public.lang_clean(p->'previous_school_languages'), fl, coalesce((p->>'can_read_in_class')::boolean, false),
    nullif(left(trim(coalesce(p->>'note','')),500),''), case when me = 'admin' then 'paper' else 'hub' end, auth.uid(), now())
  on conflict (student_id) do update set first_language = excluded.first_language, home_languages = excluded.home_languages,
    who_speaks = excluded.who_speaks, read_write = excluded.read_write, previous_school_languages = excluded.previous_school_languages,
    french_level = excluded.french_level, can_read_in_class = excluded.can_read_in_class, note = excluded.note,
    source = excluded.source, submitted_by = excluded.submitted_by, updated_at = now();
end $$;

create or replace function public.lang_feedback_mine()
returns table (fits text, missing text, join_group boolean, submitted_at timestamptz)
language sql stable security definer set search_path = public as $$
  select fits, missing, join_group, submitted_at from public.lang_policy_feedback where parent_id = auth.uid()
$$;

create or replace function public.lang_feedback_submit(p jsonb)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if public.hub_my_role() <> 'parent' then raise exception 'Only parents can answer'; end if;
  if not (select is_open from public.lang_survey_settings where id = 1) then raise exception 'The questionnaire is closed'; end if;
  if coalesce(p->>'fits','') not in ('yes','mostly','no') then raise exception 'Please choose an answer'; end if;
  insert into public.lang_policy_feedback (parent_id, fits, missing, join_group, submitted_at)
  values (auth.uid(), p->>'fits', nullif(left(trim(coalesce(p->>'missing','')),1000),''), coalesce((p->>'join_group')::boolean,false), now())
  on conflict (parent_id) do update set fits = excluded.fits, missing = excluded.missing, join_group = excluded.join_group, submitted_at = now();
end $$;

-- Admin only. Names appear only for parents who offered to join the review group.
create or replace function public.lang_feedback_results()
returns table (fits text, missing text, join_group boolean, parent_name text, submitted_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if public.hub_my_role() <> 'admin' then raise exception 'Only the admin can see this'; end if;
  return query select f.fits, f.missing, f.join_group,
    case when f.join_group then (select pr.full_name from public.profiles pr where pr.id = f.parent_id) end, f.submitted_at
  from public.lang_policy_feedback f order by f.submitted_at desc;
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
      'Family language questionnaire / Questionnaire sur les langues',
      left('5 minutes on your Dashboard' || coalesce(', by ' || d, '') || ': tell us the languages your child speaks. '
        || '/ 5 minutes sur votre tableau de bord' || coalesce(', avant le ' || d, '') || ' : parlez-nous des langues de votre enfant.', 300)
    from public.student_guardians g join public.students s on s.id = g.student_id where s.withdrawn_on is null;
    get diagnostics n = row_count;
  end if;
  return n;
end $$;

revoke all on function public.lang_clean(jsonb), public.lang_survey_my_children(), public.lang_profile_submit(jsonb),
  public.lang_feedback_mine(), public.lang_feedback_submit(jsonb), public.lang_feedback_results(),
  public.lang_survey_open(boolean,date) from public, anon;
grant execute on function public.lang_clean(jsonb), public.lang_survey_my_children(), public.lang_profile_submit(jsonb),
  public.lang_feedback_mine(), public.lang_feedback_submit(jsonb), public.lang_feedback_results(),
  public.lang_survey_open(boolean,date) to authenticated;

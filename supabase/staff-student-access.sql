-- BrightSteps Hub: give a teacher access to ONE child outside her own class (4 Dec 2026).
-- First use: Ms Elizabeth (Pre-N) enters Matteo Iwan Aneye's (PreK) observations, levels,
-- comments and report card. She sees no other PreK child.
-- Additive only: the existing class (grade) rules are not changed. Safe to run again.

create table if not exists public.staff_student_access (
  user_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  added_by uuid default auth.uid(),
  added_at timestamptz not null default now(),
  primary key (user_id, student_id)
);
alter table public.staff_student_access enable row level security;

drop policy if exists "student access: own or admin" on public.staff_student_access;
create policy "student access: own or admin" on public.staff_student_access for select to authenticated
  using (user_id = auth.uid() or public.hub_my_role() = 'admin');
drop policy if exists "student access: admin writes" on public.staff_student_access;
create policy "student access: admin writes" on public.staff_student_access for all to authenticated
  using (public.hub_my_role() = 'admin') with check (public.hub_my_role() = 'admin');
grant select, insert, update, delete on public.staff_student_access to authenticated;

-- The children a signed-in teacher has been given one by one.
create or replace function public.gb_extra_students()
returns uuid[] language sql stable security definer set search_path = public as $fn$
  select coalesce(array_agg(a.student_id), '{}')
  from public.staff_student_access a
  join public.profiles p on p.id = a.user_id
  where a.user_id = auth.uid() and p.role = 'teacher' and p.deactivated_at is null
$fn$;
revoke all on function public.gb_extra_students() from public, anon;
grant execute on function public.gb_extra_students() to authenticated;

-- Extra rules (they add to the class rules; they never remove anything).
drop policy if exists "extra child: read" on public.students;
create policy "extra child: read" on public.students for select to authenticated
  using (id = any(public.gb_extra_students()));

drop policy if exists "extra child" on public.ey_observations;
create policy "extra child" on public.ey_observations for all to authenticated
  using (student_id = any(public.gb_extra_students()) and public.gb_all_subjects())
  with check (student_id = any(public.gb_extra_students()) and public.gb_all_subjects());

drop policy if exists "extra child: read" on public.term_reports;
create policy "extra child: read" on public.term_reports for select to authenticated
  using (student_id = any(public.gb_extra_students()));
drop policy if exists "extra child: write" on public.term_reports;
create policy "extra child: write" on public.term_reports for insert to authenticated
  with check (student_id = any(public.gb_extra_students()));
drop policy if exists "extra child: update" on public.term_reports;
create policy "extra child: update" on public.term_reports for update to authenticated
  using (student_id = any(public.gb_extra_students()))
  with check (student_id = any(public.gb_extra_students()));

drop policy if exists "extra child" on public.gb_skill_ratings;
create policy "extra child" on public.gb_skill_ratings for all to authenticated
  using (student_id = any(public.gb_extra_students()) and public.gb_all_subjects())
  with check (student_id = any(public.gb_extra_students()) and public.gb_all_subjects());

drop policy if exists "extra child" on public.gb_term_notes;
create policy "extra child" on public.gb_term_notes for all to authenticated
  using (student_id = any(public.gb_extra_students()) and public.gb_all_subjects())
  with check (student_id = any(public.gb_extra_students()) and public.gb_all_subjects());

drop policy if exists "extra child" on public.gb_subject_comments;
create policy "extra child" on public.gb_subject_comments for all to authenticated
  using (student_id = any(public.gb_extra_students()) and public.gb_subject_ok(subject))
  with check (student_id = any(public.gb_extra_students()) and public.gb_subject_ok(subject));

-- Ms Elizabeth -> Matteo Iwan Aneye (PreK).
insert into public.staff_student_access (user_id, student_id)
select p.id, s.id from public.profiles p, public.students s
where p.email = 'elizabeth.ezeh@bischoolci.org' and s.full_name = 'Matteo Iwan Aneye'
on conflict do nothing;

-- To remove it later:
-- delete from public.staff_student_access a using public.profiles p, public.students s
-- where a.user_id = p.id and a.student_id = s.id
--   and p.email = 'elizabeth.ezeh@bischoolci.org' and s.full_name = 'Matteo Iwan Aneye';

-- Check: one row, Elizabeth Ezeh · Matteo Iwan Aneye · PreK
select p.full_name, s.full_name, s.grade from public.staff_student_access a
join public.profiles p on p.id = a.user_id join public.students s on s.id = a.student_id;

-- 4 Dec 2026 (applied): Matteo stays in PreK, Ms Elizabeth is his homeroom teacher (named on his report card).
-- The specialists (Coach Malik, Mr Flavien, Coach Maiga, Mr Rene) give his levels under PreK as usual.
update public.students set home_teacher_id = (select id from public.profiles where email = 'elizabeth.ezeh@bischoolci.org')
where full_name = 'Matteo Iwan Aneye';
-- Homeroom names on report cards also work for children given one by one.
create or replace function public.term_report_homerooms(p_grade text)
returns table(student_id uuid, teacher_name text)
language sql stable security definer set search_path = public as $function$
  select st.id, p.full_name
  from public.students st
  left join public.profiles p on p.id = st.home_teacher_id
  where st.grade = p_grade
    and (public.hub_my_role() in ('admin', 'viewer') or p_grade = any(public.gb_view_grades())
         or st.id = any(public.gb_extra_students()))
$function$;

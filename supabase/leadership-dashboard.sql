-- Leadership dashboard (Myri, 5 Dec 2026): one summary for the Director.
-- hub_leadership_summary() returns everything the Leadership screen shows, in one call.
-- Admin only. Reads the tables directly (security definer) and never writes.

create or replace function public.hub_leadership_summary()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  today date := (now() at time zone 'Africa/Abidjan')::date;
  sy_start date;
  sy text;
  att_day date;
  staff_day date;
  wk date;
  cur_term int;
  plans jsonb;
  out jsonb := '{}'::jsonb;
begin
  if coalesce(public.hub_my_role(), '') <> 'admin' then
    raise exception 'Only the Director and office can see this';
  end if;

  sy_start := make_date(case when extract(month from today) >= 8 then extract(year from today)::int else extract(year from today)::int - 1 end, 8, 1);
  sy := extract(year from sy_start)::int || '-' || (extract(year from sy_start)::int + 1);

  -- Students: active (not withdrawn), by grade.
  drop table if exists pg_temp._ld_students;
  create temp table _ld_students on commit drop as
    select id, legacy_id, grade, full_name from public.students where withdrawn_on is null;

  -- Attendance: today if marks exist, otherwise the last school day with marks.
  select coalesce((select today where exists (select 1 from public.attendance_marks where day = today)),
                  (select max(day) from public.attendance_marks where day <= today)) into att_day;

  out := out || jsonb_build_object('today', today, 'schoolYear', sy, 'attendanceDay', att_day);

  out := out || jsonb_build_object('attendance', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'grade', g.grade, 'enrolled', g.n,
      'present', coalesce(m.present, 0), 'late', coalesce(m.late, 0),
      'absent', coalesce(m.absent, 0), 'excused', coalesce(m.excused, 0),
      'unmarked', g.n - coalesce(m.marked, 0),
      'rate30', r.rate
    ) order by g.grade), '[]'::jsonb)
    from (select grade, count(*) n from _ld_students group by grade) g
    left join lateral (
      select count(*) filter (where a.status = 'present') present,
             count(*) filter (where a.status = 'late') late,
             count(*) filter (where a.status = 'absent') absent,
             count(*) filter (where a.status = 'excused') excused,
             count(*) marked
      from public.attendance_marks a join _ld_students s on s.legacy_id = a.student_id
      where a.day = att_day and s.grade = g.grade
    ) m on true
    left join lateral (
      select round(100.0 * count(*) filter (where a.status in ('present', 'late')) / nullif(count(*), 0), 1) rate
      from public.attendance_marks a join _ld_students s on s.legacy_id = a.student_id
      where a.day > today - 30 and a.day <= today and s.grade = g.grade
    ) r on true
  ));

  -- Students with 3 or more unexcused absences in the last 30 days.
  out := out || jsonb_build_object('frequentAbsence', (
    select coalesce(jsonb_agg(jsonb_build_object('name', x.full_name, 'grade', x.grade, 'absences', x.n) order by x.n desc, x.full_name), '[]'::jsonb)
    from (
      select s.full_name, s.grade, count(*) n
      from public.attendance_marks a join _ld_students s on s.legacy_id = a.student_id
      where a.status = 'absent' and a.day > today - 30 and a.day <= today
      group by s.full_name, s.grade having count(*) >= 3
    ) x
  ));

  -- Staff check-in: today or the last day with records.
  select coalesce((select today where exists (select 1 from public.staff_attendance where work_date = today and status <> 'holiday')),
                  (select max(work_date) from public.staff_attendance where work_date <= today and status <> 'holiday')) into staff_day;
  out := out || jsonb_build_object('staff', jsonb_build_object(
    'day', staff_day,
    'present', (select count(*) from public.staff_attendance where work_date = staff_day and status = 'present'),
    'late', (select count(*) from public.staff_attendance where work_date = staff_day and status = 'late'),
    'absent', (select count(*) from public.staff_attendance where work_date = staff_day and status = 'absent'),
    'leave', (select count(*) from public.staff_attendance where work_date = staff_day and status = 'leave'),
    'lateNames', (select coalesce(jsonb_agg(coalesce(p.full_name, 'Staff') || ' (' || coalesce(sa.minutes_late, 0) || ' min)' order by sa.minutes_late desc), '[]'::jsonb)
                  from public.staff_attendance sa left join public.profiles p on p.id = sa.staff_id
                  where sa.work_date = staff_day and sa.status = 'late'),
    'absentNames', (select coalesce(jsonb_agg(coalesce(p.full_name, 'Staff') order by p.full_name), '[]'::jsonb)
                  from public.staff_attendance sa left join public.profiles p on p.id = sa.staff_id
                  where sa.work_date = staff_day and sa.status = 'absent'),
    'lateThisMonth', (select count(*) from public.staff_attendance where status = 'late' and work_date >= date_trunc('month', today)::date and work_date <= today),
    'toReview', (select count(*) from public.staff_attendance where needs_review and work_date > today - 30),
    'leavePending', (select count(*) from public.leave_requests where status = 'pending'),
    'deadlinesSoon', (select coalesce(jsonb_agg(jsonb_build_object('title', d.title, 'due', d.due_date,
                        'done', (select count(*) from public.staff_deadline_done x where x.deadline_id = d.id)) order by d.due_date), '[]'::jsonb)
                      from public.staff_deadlines d where d.due_date between today - 7 and today + 21)
  ));

  -- Unit plans (kept in the shared school record).
  select coalesce(value::jsonb -> 'plans', '[]'::jsonb) into plans from public.app_storage where key = 'brightsteps-hub-data';
  out := out || jsonb_build_object('units', jsonb_build_object(
    'total', (select count(*) from jsonb_array_elements(plans) p where coalesce(p->>'startDate', '') = '' or (p->>'startDate') >= sy_start::text),
    'submitted', (select coalesce(jsonb_agg(jsonb_build_object('id', p->>'id', 'title', btrim(p->>'title'), 'grades', p->'grades', 'by', p->>'createdByName')), '[]'::jsonb)
                  from jsonb_array_elements(plans) p where p->>'status' = 'submitted'),
    'changes', (select count(*) from jsonb_array_elements(plans) p where p->>'status' = 'changes'),
    'approved', (select count(*) from jsonb_array_elements(plans) p where p->>'status' = 'approved' and (coalesce(p->>'startDate', '') = '' or (p->>'startDate') >= sy_start::text)),
    'draft', (select count(*) from jsonb_array_elements(plans) p where coalesce(p->>'status', 'draft') = 'draft' and (coalesce(p->>'startDate', '') = '' or (p->>'startDate') >= sy_start::text))
  ));

  -- Weekly updates: the most recent week that has any.
  select max(week_start) into wk from public.weekly_updates where week_start <= today;
  out := out || jsonb_build_object('weekly', jsonb_build_object('week', wk, 'byGrade', (
    select coalesce(jsonb_agg(jsonb_build_object('grade', g.grade, 'students', g.n,
      'sent', (select count(*) from public.weekly_updates w join _ld_students s on s.id = w.student_id where w.week_start = wk and s.grade = g.grade and w.status = 'sent'),
      'acknowledged', (select count(*) from public.weekly_updates w join _ld_students s on s.id = w.student_id where w.week_start = wk and s.grade = g.grade and w.ack_at is not null),
      'journalSent', (select count(*) from public.daily_summaries j join _ld_students s on s.id = j.student_id where j.day between wk and wk + 6 and s.grade = g.grade and j.sent_at is not null),
      'journalSeen', (select count(*) from public.daily_summaries j join _ld_students s on s.id = j.student_id where j.day between wk and wk + 6 and s.grade = g.grade and j.seen_at is not null)
    ) order by g.grade), '[]'::jsonb)
    from (select grade, count(*) n from _ld_students group by grade) g
  )));

  -- Gradebook: assessments recorded per grade, this term and in the last 14 days.
  select max(term) into cur_term from public.gb_assessments where school_year = sy;
  out := out || jsonb_build_object('gradebook', jsonb_build_object('term', cur_term, 'byGrade', (
    select coalesce(jsonb_agg(jsonb_build_object('grade', g.grade,
      'term', (select count(*) from public.gb_assessments a where a.school_year = sy and a.term = cur_term and a.grade = g.grade),
      'last14', (select count(*) from public.gb_assessments a where a.grade = g.grade and a.assessed_on > today - 14 and a.assessed_on <= today),
      'shared', (select count(*) from public.gb_assessments a where a.school_year = sy and a.term = cur_term and a.grade = g.grade and a.shared_with_families),
      'observations', (select count(*) from public.ey_observations o where o.school_year = sy and o.term = cur_term and o.grade = g.grade),
      'observations14', (select count(*) from public.ey_observations o where o.grade = g.grade and o.observed_on > today - 14 and o.observed_on <= today)
    ) order by g.grade), '[]'::jsonb)
    from (select distinct grade from _ld_students) g
  ), 'futureDated', (
    select coalesce(jsonb_agg(jsonb_build_object('grade', a.grade, 'subject', a.subject, 'title', a.title, 'date', a.assessed_on)), '[]'::jsonb)
    from public.gb_assessments a where a.assessed_on > today + 30
  ), 'reports', (
    select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
    from (select status, count(*) n from public.term_reports where school_year = sy and term = cur_term group by status) t
  )));

  -- Professional development: each open workshop.
  out := out || jsonb_build_object('pd', (
    select coalesce(jsonb_agg(jsonb_build_object('title', w.title, 'due', w.due_date,
      'total', (select count(*) from public.pd_participants p where p.workshop_id = w.id),
      'started', (select count(*) from public.pd_participants p where p.workshop_id = w.id and p.status not in ('not_started')),
      'done', (select count(*) from public.pd_participants p where p.workshop_id = w.id and (p.status = 'done'))
    ) order by w.due_date nulls last), '[]'::jsonb)
    from public.pd_workshops w where not coalesce(w.archived, false)
  ));

  -- Fees (same figures as the School fees screen).
  out := out || jsonb_build_object('fees', (
    select jsonb_build_object(
      'families', count(*) filter (where standing not in ('scholarship', 'withdrawn')),
      'pastDueFamilies', count(*) filter (where standing = 'past_due'),
      'pastDue', coalesce(sum(past_due) filter (where standing not in ('scholarship', 'withdrawn')), 0),
      'paid', coalesce(sum(paid) filter (where standing not in ('scholarship', 'withdrawn')), 0),
      'balance', coalesce(sum(balance) filter (where standing not in ('scholarship', 'withdrawn')), 0),
      'due', coalesce(sum(total_due) filter (where standing not in ('scholarship', 'withdrawn')), 0),
      'receiptsPending', coalesce(sum(receipts_pending), 0),
      'feeSuspended', (select count(*) from public.students where withdrawn_on is null and fee_suspended_on is not null)
    ) from public.tuition_family_status
  ));

  -- Wellbeing and safety.
  out := out || jsonb_build_object('care', jsonb_build_object(
    'incidentsUnseen', (select count(*) from public.incidents where admin_seen_at is null),
    'incidents30', (select count(*) from public.incidents where occurred_at > now() - interval '30 days'),
    'safeguardingOpen', (select count(*) from public.safeguarding_concerns where coalesce(status, 'open') not in ('closed', 'resolved')),
    'absenceReportsAhead', (select count(*) from public.absence_reports where end_date >= today),
    'medicalNotes', (select count(*) from public.student_medical)
  ));

  -- Admissions.
  out := out || jsonb_build_object('admissions', (
    select coalesce(jsonb_object_agg(stage, n), '{}'::jsonb)
    from (select stage, count(*) n from public.admission_applications group by stage) t
  ));

  out := out || jsonb_build_object('enrolled', (select count(*) from _ld_students));
  return out;
end;
$$;

revoke all on function public.hub_leadership_summary() from public, anon;
grant execute on function public.hub_leadership_summary() to authenticated;

-- 5 Dec 2026 (later): 'trends' added to hub_leadership_summary() just before 'enrolled',
-- one entry per month since 1 August: attendanceRate, absences, schoolDays,
-- feesCollected (tuition_receipts by payment_date, not cancelled), staffLate, incidents.
-- Applied in place with a DO block (pg_get_functiondef + replace on the 'enrolled' line).

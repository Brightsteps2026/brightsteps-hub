-- BrightSteps Hub: enrollment forms 2027–2028, first block (15 Dec 2026)
-- Spec: "BrightSteps Hub — Enrollment Forms Spec 2027–2028", build checklist items 1–5.
--   1. Parent and Student Handbook 2027–2028 linked in Admissions > Settings; nobody can sign
--      the Enrollment Agreement until it is linked.
--   2. Fee schedule 2027–2028 (new and returning-family rates) in its own table.
--   3. Enrollment Agreement signed online; each signature is kept with who, when and which version.
--   4. Re-enrollment form (pre-filled) replaces the yes/no card; deadline 5 March 2027.
--   5. Office tracker: returning / fee paid / agreement signed, counts per grade.
-- Safe to run again. Nothing is deleted.

-- 1. Settings ---------------------------------------------------------------------------

alter table public.admission_settings
  add column if not exists registration_fee_amount bigint not null default 150000,
  add column if not exists reenrol_fee_amount bigint not null default 125000,
  add column if not exists first_payment_due date default '2027-07-31',
  add column if not exists installment2_due date default '2027-11-30',
  add column if not exists installment3_due date default '2028-01-30',
  add column if not exists handbook_resource_id text,
  add column if not exists handbook_title text,
  add column if not exists agreement_version text not null default '2027-2028 v1';

-- 2. Fee schedule -----------------------------------------------------------------------

create table if not exists public.fee_schedule (
  school_year text not null,
  sort smallint not null,
  section text not null check (section in ('early', 'primary', 'middle')),
  grades text[] not null,           -- Hub grade names this row covers
  label_en text not null,
  label_fr text not null,
  new_rate bigint not null,         -- annual tuition, new families (FCFA)
  returning_rate bigint not null,   -- annual tuition, families who re-enroll on time (FCFA)
  primary key (school_year, sort)
);
alter table public.fee_schedule enable row level security;
drop policy if exists fee_schedule_read on public.fee_schedule;
create policy fee_schedule_read on public.fee_schedule for select to authenticated using (true);
drop policy if exists fee_schedule_admin on public.fee_schedule;
create policy fee_schedule_admin on public.fee_schedule for all to authenticated
  using (public.hub_my_role() = 'admin') with check (public.hub_my_role() = 'admin');
revoke all on public.fee_schedule from anon;
grant select on public.fee_schedule to authenticated;
grant insert, update, delete on public.fee_schedule to authenticated;

insert into public.fee_schedule (school_year, sort, section, grades, label_en, label_fr, new_rate, returning_rate) values
  ('2027-2028', 1, 'early', '{Pre-N}', 'Pre-Nursery (PS) · 2–3 yrs', 'Pre-Nursery (PS) · 2–3 ans', 1400000, 1350000),
  ('2027-2028', 2, 'early', '{PreK}', 'Pre-K (MS) · 3–4 yrs', 'Pre-K (MS) · 3–4 ans', 1500000, 1450000),
  ('2027-2028', 3, 'early', '{Kindergarten}', 'Kindergarten (GS) · 4–5 yrs', 'Kindergarten (GS) · 4–5 ans', 1600000, 1550000),
  ('2027-2028', 4, 'primary', '{Grade 1}', 'Grade 1 (CP)', 'Grade 1 (CP)', 1700000, 1650000),
  ('2027-2028', 5, 'primary', '{Grade 2}', 'Grade 2 (CE1)', 'Grade 2 (CE1)', 1800000, 1750000),
  ('2027-2028', 6, 'primary', '{Grade 3}', 'Grade 3 (CE2)', 'Grade 3 (CE2)', 1925000, 1850000),
  ('2027-2028', 7, 'primary', '{Grade 4}', 'Grade 4 (CM1)', 'Grade 4 (CM1)', 2025000, 1950000),
  ('2027-2028', 8, 'primary', '{Grade 5}', 'Grade 5 (CM2)', 'Grade 5 (CM2)', 2075000, 2000000),
  ('2027-2028', 9, 'middle', '{Grade 6,Grade 7}', 'Grade 6–7 (6e–5e)', 'Grade 6–7 (6e–5e)', 2275000, 2200000),
  ('2027-2028', 10, 'middle', '{Grade 8}', 'Grade 8 (4e)', 'Grade 8 (4e)', 2325000, 2250000)
on conflict (school_year, sort) do nothing;

-- 3. Enrollment Agreement signatures ------------------------------------------------------

create table if not exists public.enrollment_agreements (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  school_year text not null,
  family_type text not null check (family_type in ('new', 'returning')),
  agreement_version text not null,
  handbook_resource_id text not null,
  handbook_title text,
  payment_option text check (payment_option in ('full', '2', '3')),
  signer_id uuid references public.profiles(id),
  signer_name text not null,
  signed_at timestamptz not null default now()
);
create index if not exists enrollment_agreements_student on public.enrollment_agreements (student_id, school_year);
alter table public.enrollment_agreements enable row level security;
drop policy if exists agreements_read on public.enrollment_agreements;
create policy agreements_read on public.enrollment_agreements for select to authenticated using (
  public.hub_my_role() in ('admin', 'accountant', 'viewer')
  or (public.hub_my_role() = 'parent' and exists (
        select 1 from public.students s where s.id = enrollment_agreements.student_id and public.hub_my_student_ids() ? s.legacy_id)));
revoke all on public.enrollment_agreements from anon;
grant select on public.enrollment_agreements to authenticated;
-- No insert/update/delete grants: signatures are only written by reenrol_submit (and later the
-- new-family registration), and are never changed afterwards.

-- 4. Re-enrollment form -------------------------------------------------------------------

alter table public.reenrolment
  add column if not exists transport text check (transport in ('bus', 'family')),
  add column if not exists lunch text check (lunch in ('canteen', 'home')),
  add column if not exists payment_option text check (payment_option in ('full', '2', '3')),
  add column if not exists photo_ok boolean,
  add column if not exists first_aid_ok boolean,
  add column if not exists info_changed boolean,
  add column if not exists signer_name text,
  add column if not exists agreement_id uuid references public.enrollment_agreements(id),
  add column if not exists submitted_at timestamptz,
  add column if not exists fee_paid boolean not null default false,
  add column if not exists fee_paid_on date,
  add column if not exists receipt_no text,
  add column if not exists class_assigned text,
  add column if not exists office_received_at timestamptz,
  add column if not exists office_by uuid references public.profiles(id);

-- "Has anything changed?" answers include health and allergies, so they live in their own
-- table that only the admin (and the child's own parents) can read. The viewer and the
-- accountant read reenrolment, but not this.
create table if not exists public.reenrolment_changes (
  student_id uuid not null references public.students(id) on delete cascade,
  school_year text not null,
  contact text,
  address text,
  emergency text,
  pickup text,
  health text,
  updated_at timestamptz not null default now(),
  done_at timestamptz,          -- the office has copied the change into the records
  primary key (student_id, school_year)
);
alter table public.reenrolment_changes enable row level security;
drop policy if exists reenrol_changes_read on public.reenrolment_changes;
create policy reenrol_changes_read on public.reenrolment_changes for select to authenticated using (
  public.hub_my_role() = 'admin'
  or (public.hub_my_role() = 'parent' and exists (
        select 1 from public.students s where s.id = reenrolment_changes.student_id and public.hub_my_student_ids() ? s.legacy_id)));
drop policy if exists reenrol_changes_admin on public.reenrolment_changes;
create policy reenrol_changes_admin on public.reenrolment_changes for update to authenticated
  using (public.hub_my_role() = 'admin') with check (public.hub_my_role() = 'admin');
revoke all on public.reenrolment_changes from anon;
grant select, update on public.reenrolment_changes to authenticated;

-- 4a. What the parent's form shows: one entry per child, pre-filled from last year.
create or replace function public.reenrol_form()
returns jsonb language sql stable security definer set search_path = public as $fn$
  select jsonb_build_object(
    'settings', (select jsonb_build_object(
        'school_year', st.school_year, 'open', st.reenrol_open, 'opens_on', st.reenrol_opens_on,
        'deadline', st.reenrol_deadline, 'reenrol_fee', st.reenrol_fee_amount,
        'registration_fee', st.registration_fee_amount, 'first_payment_due', st.first_payment_due,
        'installment2_due', st.installment2_due, 'installment3_due', st.installment3_due,
        'handbook_resource_id', st.handbook_resource_id, 'handbook_title', st.handbook_title,
        'agreement_version', st.agreement_version)
      from public.admission_settings st where st.id = 1),
    'children', coalesce((
      select jsonb_agg(jsonb_build_object(
        'student_id', s.id,
        'first_name', coalesce(nullif(trim(s.first_name), ''), s.full_name),
        'last_name', coalesce(s.last_name, ''),
        'grade', s.grade,
        'next_grade', coalesce(r.next_grade, public.adm_next_grade(s.grade)),
        'returning_rate', (select f.returning_rate from public.fee_schedule f
                            where f.school_year = st.school_year and coalesce(r.next_grade, public.adm_next_grade(s.grade)) = any(f.grades)),
        'on_file', jsonb_build_object(
          'guardian1', concat_ws(' · ', nullif(s.guardian1_name, ''), nullif(s.guardian1_phone, ''), nullif(s.guardian1_email, '')),
          'guardian2', concat_ws(' · ', nullif(s.guardian2_name, ''), nullif(s.guardian2_phone, ''), nullif(s.guardian2_email, '')),
          'address', s.home_address,
          'emergency', (select concat_ws(' · ', nullif(m.emergency_contact_name, ''), nullif(m.emergency_contact_relationship, ''), nullif(m.emergency_contact_phone, ''))
                          from public.student_medical m where m.student_id = s.id),
          'pickup', (select string_agg(concat_ws(' · ', p.full_name, nullif(p.relationship, ''), nullif(p.phone, '')), ' | ' order by p.created_at)
                       from public.pickup_people p where p.student_id = s.id)),
        'answer', case when r.student_id is null then null else jsonb_build_object(
          'intent', r.intent, 'note', r.note, 'transport', r.transport, 'lunch', r.lunch,
          'payment_option', r.payment_option, 'photo_ok', r.photo_ok, 'first_aid_ok', r.first_aid_ok,
          'info_changed', r.info_changed, 'signer_name', r.signer_name, 'submitted_at', r.submitted_at,
          'fee_paid', r.fee_paid,
          'signed_at', (select a.signed_at from public.enrollment_agreements a where a.id = r.agreement_id),
          'changes', (select to_jsonb(c) - 'student_id' - 'school_year' from public.reenrolment_changes c
                       where c.student_id = s.id and c.school_year = st.school_year)) end
      ) order by s.grade, s.first_name)
      from public.students s
      left join public.reenrolment r on r.student_id = s.id and r.school_year = st.school_year
      where s.withdrawn_on is null and public.hub_my_role() = 'parent' and public.hub_my_student_ids() ? s.legacy_id
    ), '[]'::jsonb))
  from public.admission_settings st where st.id = 1;
$fn$;
revoke all on function public.reenrol_form() from public, anon;
grant execute on function public.reenrol_form() to authenticated;

-- 4b. Sending the form. A "Yes" needs every answer and the signature of the agreement.
create or replace function public.reenrol_submit(p_student uuid, p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $fn$
declare
  st public.admission_settings;
  s public.students;
  v_intent text := p->>'intent';
  v_signer text := nullif(trim(coalesce(p->>'signer_name', '')), '');
  v_agreement uuid;
  v_changed boolean := coalesce((p->>'info_changed')::boolean, false);
begin
  select * into st from public.admission_settings where id = 1;
  select * into s from public.students where id = p_student;
  if not st.reenrol_open then raise exception 'REENROL_CLOSED'; end if;
  if s.id is null or s.withdrawn_on is not null
     or not (public.hub_my_role() = 'parent' and public.hub_my_student_ids() ? s.legacy_id) then
    raise exception 'NOT_YOUR_CHILD';
  end if;
  if v_intent not in ('returning', 'leaving') then raise exception 'BAD_ANSWER'; end if;

  if v_intent = 'returning' then
    if coalesce(p->>'transport', '') not in ('bus', 'family')
       or coalesce(p->>'lunch', '') not in ('canteen', 'home')
       or coalesce(p->>'payment_option', '') not in ('full', '2', '3')
       or (p->>'photo_ok') is null or (p->>'first_aid_ok') is null then
      raise exception 'MISSING_ANSWERS';
    end if;
    if st.handbook_resource_id is null then raise exception 'HANDBOOK_NOT_READY'; end if;
    if v_signer is null or coalesce((p->>'accepted')::boolean, false) is not true then
      raise exception 'SIGNATURE_NEEDED';
    end if;

    insert into public.enrollment_agreements (student_id, school_year, family_type, agreement_version,
      handbook_resource_id, handbook_title, payment_option, signer_id, signer_name)
    values (s.id, st.school_year, 'returning', st.agreement_version, st.handbook_resource_id,
      st.handbook_title, p->>'payment_option', auth.uid(), v_signer)
    returning id into v_agreement;
  end if;

  insert into public.reenrolment as r (student_id, school_year, intent, next_grade, note, responded_by, responded_at,
    transport, lunch, payment_option, photo_ok, first_aid_ok, info_changed, signer_name, agreement_id, submitted_at)
  values (s.id, st.school_year, v_intent, public.adm_next_grade(s.grade),
    case when v_intent = 'leaving' then nullif(trim(coalesce(p->>'reason', '')), '') end,
    auth.uid(), now(),
    case when v_intent = 'returning' then p->>'transport' end,
    case when v_intent = 'returning' then p->>'lunch' end,
    case when v_intent = 'returning' then p->>'payment_option' end,
    case when v_intent = 'returning' then (p->>'photo_ok')::boolean end,
    case when v_intent = 'returning' then (p->>'first_aid_ok')::boolean end,
    case when v_intent = 'returning' then v_changed end,
    v_signer, v_agreement, now())
  on conflict (student_id, school_year) do update set
    intent = excluded.intent, next_grade = excluded.next_grade, note = excluded.note,
    responded_by = excluded.responded_by, responded_at = now(),
    transport = excluded.transport, lunch = excluded.lunch, payment_option = excluded.payment_option,
    photo_ok = excluded.photo_ok, first_aid_ok = excluded.first_aid_ok, info_changed = excluded.info_changed,
    signer_name = excluded.signer_name,
    agreement_id = coalesce(excluded.agreement_id, case when excluded.intent = 'returning' then r.agreement_id end),
    submitted_at = now();

  if v_intent = 'returning' and v_changed then
    insert into public.reenrolment_changes (student_id, school_year, contact, address, emergency, pickup, health)
    values (s.id, st.school_year,
      nullif(trim(coalesce(p->'changes'->>'contact', '')), ''), nullif(trim(coalesce(p->'changes'->>'address', '')), ''),
      nullif(trim(coalesce(p->'changes'->>'emergency', '')), ''), nullif(trim(coalesce(p->'changes'->>'pickup', '')), ''),
      nullif(trim(coalesce(p->'changes'->>'health', '')), ''))
    on conflict (student_id, school_year) do update set contact = excluded.contact, address = excluded.address,
      emergency = excluded.emergency, pickup = excluded.pickup, health = excluded.health,
      updated_at = now(), done_at = null;
  else
    delete from public.reenrolment_changes where student_id = s.id and school_year = st.school_year and done_at is null;
  end if;

  -- Bell notice to the admin (the Director) for each form received.
  insert into public.notifications (user_id, kind, student_id, title, title_fr, body, body_fr)
  select pr.id, 'reenrolment', null,
    'Re-enrollment form: ' || coalesce(nullif(trim(coalesce(s.first_name, '') || ' ' || coalesce(s.last_name, '')), ''), s.full_name),
    'Fiche de réinscription : ' || coalesce(nullif(trim(coalesce(s.first_name, '') || ' ' || coalesce(s.last_name, '')), ''), s.full_name),
    case when v_intent = 'returning' then 'Returning in ' || st.school_year || '. Agreement signed by ' || v_signer || '.'
         else 'Not returning in ' || st.school_year || '.' end,
    case when v_intent = 'returning' then 'Revient en ' || st.school_year || '. Contrat signé par ' || v_signer || '.'
         else 'Ne revient pas en ' || st.school_year || '.' end
  from public.profiles pr where pr.role = 'admin';

  return jsonb_build_object('ok', true, 'agreement_id', v_agreement);
end $fn$;
revoke all on function public.reenrol_submit(uuid, jsonb) from public, anon;
grant execute on function public.reenrol_submit(uuid, jsonb) to authenticated;

-- 4c. Reminders now point families to the form, and count a family as answered once the
-- form is sent (not just a yes/no).
create or replace function public.reenrol_parents_without_answer(p_year text)
returns setof uuid language sql stable security definer set search_path = public as $fn$
  select distinct p.id from public.profiles p
  where p.role = 'parent' and exists (
    select 1 from public.students s
    where s.legacy_id = any(p.student_ids) and s.withdrawn_on is null
      and not exists (select 1 from public.reenrolment r
                      where r.student_id = s.id and r.school_year = p_year and r.submitted_at is not null));
$fn$;

-- Same daily job, new wording: the notices now point to the form, not a one-minute yes/no.
do $do$
declare src text;
begin
  select pg_get_functiondef('public.reenrol_daily'::regproc) into src;
  src := replace(src,
    $a$'Please tell us on your Dashboard whether your child will return to BrightSteps in ' || st.school_year$a$,
    $a$'The re-enrollment form for ' || st.school_year || ' is open on your Dashboard. Please fill it in for each child'$a$);
  src := replace(src,
    $a$'Merci d''indiquer sur votre tableau de bord si votre enfant reviendra à BrightSteps en ' || st.school_year$a$,
    $a$'La fiche de réinscription ' || st.school_year || ' est ouverte sur votre tableau de bord. Merci de la remplir pour chaque enfant'$a$);
  src := replace(src,
    $a$'We have not received your answer yet. Please tell us on your Dashboard whether your child will return in '
          || st.school_year || ', by ' || to_char(st.reenrol_deadline, 'FMDD FMMonth YYYY') || '. It takes one minute.'$a$,
    $a$'We have not yet received the re-enrollment form for ' || st.school_year
          || '. Please fill it in on your Dashboard by ' || to_char(st.reenrol_deadline, 'FMDD FMMonth YYYY') || ' to hold your child''s place.'$a$);
  src := replace(src,
    $a$'Nous n''avons pas encore reçu votre réponse. Merci d''indiquer sur votre tableau de bord si votre enfant reviendra en '
          || st.school_year || ', avant le ' || to_char(st.reenrol_deadline, 'DD/MM/YYYY') || '. Cela prend une minute.'$a$,
    $a$'Nous n''avons pas encore reçu la fiche de réinscription ' || st.school_year
          || '. Merci de la remplir sur votre tableau de bord avant le ' || to_char(st.reenrol_deadline, 'DD/MM/YYYY') || ' pour réserver la place de votre enfant.'$a$);
  if src like '%It takes one minute%' or src like '%whether your child will return%' then
    raise exception 'reenrol_daily wording not updated';
  end if;
  execute src;
end $do$;

-- 5. Office -------------------------------------------------------------------------------

create or replace function public.reenrol_office_update(p_student uuid, p jsonb)
returns void language plpgsql volatile security definer set search_path = public as $fn$
declare st public.admission_settings;
begin
  if public.hub_my_role() not in ('admin', 'accountant') then raise exception 'Admin only'; end if;
  select * into st from public.admission_settings where id = 1;
  update public.reenrolment set
    fee_paid = coalesce((p->>'fee_paid')::boolean, fee_paid),
    fee_paid_on = case when p ? 'fee_paid' then case when (p->>'fee_paid')::boolean then coalesce(fee_paid_on, current_date) end else fee_paid_on end,
    receipt_no = case when p ? 'receipt_no' then nullif(trim(p->>'receipt_no'), '') else receipt_no end,
    class_assigned = case when p ? 'class_assigned' and public.hub_my_role() = 'admin' then nullif(trim(p->>'class_assigned'), '') else class_assigned end,
    office_received_at = coalesce(office_received_at, now()),
    office_by = auth.uid()
  where student_id = p_student and school_year = st.school_year;
  if not found then raise exception 'No re-enrollment form for this student yet'; end if;
end $fn$;
revoke all on function public.reenrol_office_update(uuid, jsonb) from public, anon;
grant execute on function public.reenrol_office_update(uuid, jsonb) to authenticated;

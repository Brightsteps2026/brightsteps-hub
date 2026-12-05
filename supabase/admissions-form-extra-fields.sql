-- Application form, Dec 2026: second nationality, siblings at BrightSteps, emergency contact.
alter table public.admission_applications
  add column if not exists child_nationality2 text,
  add column if not exists siblings text,
  add column if not exists emergency_name text,
  add column if not exists emergency_relationship text,
  add column if not exists emergency_phone text;

CREATE OR REPLACE FUNCTION public.adm_public_submit(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  st public.admission_settings; a public.admission_applications; slot uuid; free int; kind text; recent int; stg text;
begin
  select * into st from public.admission_settings;
  if not st.applications_open then raise exception 'Applications are closed'; end if;
  if coalesce(p->>'website','') <> '' then raise exception 'Rejected'; end if;
  if coalesce(trim(p->>'parent1_email'),'') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'A valid email is needed'; end if;
  if coalesce(trim(p->>'child_first_name'),'') = '' or coalesce(trim(p->>'parent1_name'),'') = '' then raise exception 'Missing name'; end if;
  select count(*) into recent from public.admission_applications where lower(parent1_email) = lower(trim(p->>'parent1_email')) and created_at > now() - interval '1 hour';
  if recent >= 5 then raise exception 'Too many submissions, please try again later'; end if;
  kind := coalesce(p->>'kind', 'application');
  slot := nullif(p->>'visit_slot_id','')::uuid;
  if slot is not null and not exists (select 1 from public.visit_slots v where v.id = slot and v.starts_at > now()
      and v.capacity > (select count(*) from public.admission_applications x where x.visit_slot_id = v.id and x.stage not in ('withdrawn','declined'))) then
    raise exception 'That visit time is no longer available';
  end if;
  stg := case when kind = 'visit' then 'visit_booked' else 'applied' end;
  if kind = 'application' then
    select f.free_seats into free from public.adm_seats_internal(st.school_year, p->>'grade') f;
    if free is not null and free <= 0 then stg := 'waitlist'; end if;
  end if;
  insert into public.admission_applications (school_year, grade, stage, child_first_name, child_last_name, child_dob, child_gender, child_nationality, child_nationality2,
    current_school, languages, learning_needs, siblings, parent1_name, parent1_relationship, parent1_email, parent1_phone,
    parent2_name, parent2_relationship, parent2_email, parent2_phone, home_address, emergency_name, emergency_relationship, emergency_phone,
    source, referred_by, parent_message, language, documents, visit_slot_id)
  values (st.school_year, nullif(p->>'grade',''), stg, trim(p->>'child_first_name'), nullif(trim(p->>'child_last_name'),''), nullif(p->>'child_dob','')::date,
    nullif(p->>'child_gender',''), nullif(p->>'child_nationality',''), nullif(p->>'child_nationality2',''),
    nullif(p->>'current_school',''), nullif(p->>'languages',''), nullif(p->>'learning_needs',''), left(nullif(trim(p->>'siblings'),''), 300),
    trim(p->>'parent1_name'), nullif(p->>'parent1_relationship',''), lower(trim(p->>'parent1_email')), nullif(p->>'parent1_phone',''),
    nullif(p->>'parent2_name',''), nullif(p->>'parent2_relationship',''), nullif(lower(trim(p->>'parent2_email')),''), nullif(p->>'parent2_phone',''),
    nullif(p->>'home_address',''), nullif(trim(p->>'emergency_name'),''), nullif(trim(p->>'emergency_relationship'),''), nullif(trim(p->>'emergency_phone'),''),
    nullif(p->>'source',''), nullif(p->>'referred_by',''), left(nullif(p->>'parent_message',''), 2000),
    case when p->>'language' = 'fr' then 'fr' else 'en' end,
    coalesce((select jsonb_agg(d) from jsonb_array_elements(coalesce(p->'documents','[]'::jsonb)) d where d->>'path' like 'applications/%'), '[]'::jsonb),
    slot)
  returning * into a;
  insert into public.admission_events (application_id, kind) values
    (a.id, case when stg = 'visit_booked' then 'visit_booked' when stg = 'waitlist' then 'waitlist' else 'application_received' end);
  insert into public.notifications (user_id, kind, title, body)
  select pr.id, 'admissions', case when kind = 'visit' then 'Visit booked: ' else 'New application: ' end || a.child_first_name || coalesce(' ' || a.child_last_name, ''),
    coalesce(a.grade, 'Class not given') || ' · ' || a.parent1_name || ' · ' || coalesce(a.source, 'source not given')
      || case when stg = 'waitlist' then ' · class full, placed on the waiting list' else '' end
  from public.profiles pr where pr.role = 'admin';
  return jsonb_build_object('id', a.id, 'ref', a.ref, 'stage', a.stage);
end $function$;

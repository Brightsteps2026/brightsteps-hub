-- Canteen registration for 2027-2028 (Myri, 6 Dec 2026).
-- Annual canteen fee 450,000 FCFA, paid in 4 equal installments of 112,500:
--   by 30 Jun 2027, 15 Oct 2027, 10 Dec 2027, 15 Mar 2028 (changed 27 Dec 2026, no longer the tuition dates). Whole school year, no proration.
-- A place counts only once Payment 1 is received (the admin then confirms it).
-- Allergies and dietary needs are collected at registration; only the admin and the child's parents see them.
-- Registration stays closed until Myri opens it.

create table if not exists public.canteen_reg_settings (
  id int primary key default 1 check (id = 1),
  reg_open boolean not null default false,
  reg_year text not null default '2027-2028',
  reg_deadline date,
  annual_fee integer not null default 450000
);
insert into public.canteen_reg_settings (id) values (1) on conflict do nothing;
alter table public.canteen_reg_settings enable row level security;
drop policy if exists canteen_reg_settings_read on public.canteen_reg_settings;
create policy canteen_reg_settings_read on public.canteen_reg_settings for select to authenticated using (true);
drop policy if exists canteen_reg_settings_admin on public.canteen_reg_settings;
create policy canteen_reg_settings_admin on public.canteen_reg_settings for update to authenticated
  using (public.hub_my_role() = 'admin') with check (public.hub_my_role() = 'admin');
revoke all on public.canteen_reg_settings from anon;
grant select, update on public.canteen_reg_settings to authenticated;

create table if not exists public.canteen_registrations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  school_year text not null,
  annual_fee integer not null,
  allergies text,
  diet text,
  contact_name text,
  contact_phone text,
  note text,
  rules_accepted_at timestamptz,
  source text not null default 'hub' check (source in ('hub','paper')),
  status text not null default 'pending' check (status in ('pending','confirmed','declined','cancelled')),
  submitted_by uuid default auth.uid(),
  submitted_at timestamptz not null default now(),
  decided_by uuid,
  decided_at timestamptz,
  unique (student_id, school_year)
);
alter table public.canteen_registrations enable row level security;
drop policy if exists canreg_admin on public.canteen_registrations;
create policy canreg_admin on public.canteen_registrations for all to authenticated
  using (public.hub_my_role() = 'admin') with check (public.hub_my_role() = 'admin');
drop policy if exists canreg_parent on public.canteen_registrations;
create policy canreg_parent on public.canteen_registrations for select to authenticated
  using (public.is_my_child(student_id));
revoke all on public.canteen_registrations from anon;
grant select, insert, update on public.canteen_registrations to authenticated;

create or replace function public.canteen_reg_my_children()
returns table (student_id uuid, name text, grade text, school_year text, open boolean, deadline date, annual_fee integer,
               status text, allergies text, diet text, contact_name text, contact_phone text, note text, submitted_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, coalesce(nullif(trim(coalesce(s.first_name,'') || ' ' || coalesce(s.last_name,'')), ''), s.full_name), s.grade,
    st.reg_year, st.reg_open, st.reg_deadline, st.annual_fee,
    r.status, r.allergies, r.diet, r.contact_name, r.contact_phone, r.note, r.submitted_at
  from public.students s cross join public.canteen_reg_settings st
  left join public.canteen_registrations r on r.student_id = s.id and r.school_year = st.reg_year
  where s.withdrawn_on is null and public.hub_my_role() = 'parent' and public.is_my_child(s.id)
  order by s.grade
$$;

create or replace function public.canteen_reg_submit(p jsonb)
returns void language plpgsql volatile security definer set search_path = public as $$
declare st public.canteen_reg_settings; sid uuid := (p->>'student_id')::uuid; me text := public.hub_my_role();
        cur public.canteen_registrations; is_new boolean; nm text;
begin
  select * into st from public.canteen_reg_settings where id = 1;
  if me = 'parent' then
    if not public.is_my_child(sid) then raise exception 'Not allowed'; end if;
    if not st.reg_open then raise exception 'Registration is closed'; end if;
    if p->>'rules' is distinct from 'true' then raise exception 'Please accept the rules first'; end if;
  elsif me <> 'admin' then
    raise exception 'Not allowed';
  end if;
  if coalesce(trim(p->>'contact_phone'),'') = '' then raise exception 'Phone number needed'; end if;
  select * into cur from public.canteen_registrations where student_id = sid and school_year = st.reg_year;
  is_new := not found;
  if not is_new and cur.status = 'confirmed' and me = 'parent' then raise exception 'Already confirmed. Please contact the school to change it.'; end if;

  insert into public.canteen_registrations (student_id, school_year, annual_fee, allergies, diet, contact_name, contact_phone, note,
    rules_accepted_at, source, status, submitted_by, submitted_at)
  values (sid, st.reg_year, st.annual_fee,
    nullif(left(trim(coalesce(p->>'allergies','')),500),''), nullif(left(trim(coalesce(p->>'diet','')),500),''),
    nullif(left(trim(coalesce(p->>'contact_name','')),120),''), left(trim(p->>'contact_phone'),40),
    nullif(left(trim(coalesce(p->>'note','')),500),''),
    case when p->>'rules' = 'true' then now() end,
    case when me = 'admin' then 'paper' else 'hub' end, 'pending', auth.uid(), now())
  on conflict (student_id, school_year) do update set
    allergies = excluded.allergies, diet = excluded.diet, contact_name = excluded.contact_name,
    contact_phone = excluded.contact_phone, note = excluded.note,
    rules_accepted_at = coalesce(excluded.rules_accepted_at, canteen_registrations.rules_accepted_at),
    status = case when canteen_registrations.status in ('declined','cancelled') then 'pending' else canteen_registrations.status end,
    submitted_at = now();

  if me = 'parent' and is_new then
    select coalesce(nullif(trim(coalesce(first_name,'') || ' ' || coalesce(last_name,'')), ''), full_name) into nm from public.students where id = sid;
    insert into public.notifications (user_id, kind, title, body)
    values (public.hub_director_id(), 'canteen_registration', left('Canteen registration ' || st.reg_year || ': ' || coalesce(nm,'a student'), 120),
            left(case when coalesce(trim(p->>'allergies'),'') <> '' then 'Allergies noted. ' else '' end
                 || 'Confirm it in Canteen › Registrations once Payment 1 is received.', 300));
  end if;
end $$;

create or replace function public.canteen_reg_cancel(p_student uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare st public.canteen_reg_settings;
begin
  select * into st from public.canteen_reg_settings where id = 1;
  if not public.is_my_child(p_student) then raise exception 'Not allowed'; end if;
  update public.canteen_registrations set status = 'cancelled', decided_by = auth.uid(), decided_at = now()
  where student_id = p_student and school_year = st.reg_year and status = 'pending';
end $$;

create or replace function public.canteen_reg_decide(p_id uuid, p_status text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare r public.canteen_registrations; nm text;
begin
  if public.hub_my_role() <> 'admin' then raise exception 'Only the admin can do this'; end if;
  if p_status not in ('pending','confirmed','declined') then raise exception 'Unknown status'; end if;
  update public.canteen_registrations set status = p_status, decided_by = auth.uid(), decided_at = now() where id = p_id returning * into r;
  if not found then raise exception 'Not found'; end if;
  if p_status in ('confirmed','declined') then
    select coalesce(nullif(trim(coalesce(first_name,'') || ' ' || coalesce(last_name,'')), ''), full_name) into nm from public.students where id = r.student_id;
    insert into public.notifications (user_id, kind, title, body)
    select g.parent_id, 'canteen_registration',
      left(case when p_status = 'confirmed'
        then 'Canteen ' || r.school_year || ' confirmed / Cantine ' || r.school_year || ' confirmée'
        else 'Canteen ' || r.school_year || ' / Cantine ' || r.school_year end, 120),
      left(case when p_status = 'confirmed'
        then coalesce(nm,'') || ': Payment 1 received, the canteen place is confirmed. / Versement 1 reçu, la place à la cantine est confirmée.'
        else coalesce(nm,'') || ': the school could not confirm this registration. Please contact the school. / L''école n''a pas pu confirmer cette inscription. Merci de contacter l''école.' end, 300)
    from public.student_guardians g where g.student_id = r.student_id;
  end if;
end $$;

create or replace function public.canteen_reg_open(p_open boolean, p_deadline date default null)
returns int language plpgsql volatile security definer set search_path = public as $$
declare n int := 0; st public.canteen_reg_settings;
begin
  if public.hub_my_role() <> 'admin' then raise exception 'Only the admin can do this'; end if;
  update public.canteen_reg_settings set reg_open = p_open, reg_deadline = coalesce(p_deadline, reg_deadline) where id = 1 returning * into st;
  if p_open then
    insert into public.notifications (user_id, kind, title, body)
    select distinct g.parent_id, 'canteen_registration',
      left('Canteen ' || st.reg_year || ': registration open / Cantine ' || st.reg_year || ' : inscriptions ouvertes', 120),
      left('Register your child for the canteen on your Dashboard. / Inscrivez votre enfant à la cantine depuis votre tableau de bord.', 300)
    from public.student_guardians g join public.students s on s.id = g.student_id where s.withdrawn_on is null;
    get diagnostics n = row_count;
  end if;
  return n;
end $$;

revoke all on function public.canteen_reg_my_children(), public.canteen_reg_submit(jsonb), public.canteen_reg_cancel(uuid),
  public.canteen_reg_decide(uuid,text), public.canteen_reg_open(boolean,date) from public, anon;
grant execute on function public.canteen_reg_my_children(), public.canteen_reg_submit(jsonb), public.canteen_reg_cancel(uuid),
  public.canteen_reg_decide(uuid,text), public.canteen_reg_open(boolean,date) to authenticated;

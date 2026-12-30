-- School bus registration for 2027-2028 (Myri, 6 Dec 2026).
-- Annual transport fee, paid in 4 equal installments:
--   by 30 Jun 2027, 15 Oct 2027, 10 Dec 2027, 15 Mar 2028 (changed 27 Dec 2026, no longer the tuition dates).
--   Grand-Bassam / Modeste / Rosier 550,000 (4 x 137,500) · Yaou 650,000 (4 x 162,500).
--   Covers the whole school year, first day (25 Aug 2027) to last day. No proration for short months.
-- A registration counts only once Payment 1 is received (the admin then confirms it).
-- Parents register on their Dashboard while registration is open; the admin can also enter a paper form.
-- Registration stays closed until Myri opens it.

alter table public.bus_settings add column if not exists reg_open boolean not null default false;
alter table public.bus_settings add column if not exists reg_year text not null default '2027-2028';
alter table public.bus_settings add column if not exists reg_deadline date;

create table if not exists public.bus_registrations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  school_year text not null,
  zone text not null check (zone in ('bassam','modeste','rosier','yaou')),
  annual_fee integer not null check (annual_fee > 0),
  home_link text,
  home_lat double precision,
  home_lng double precision,
  home_note text,
  contact_name text,
  contact_phone text,
  other_phone text,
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

alter table public.bus_registrations enable row level security;
drop policy if exists busreg_admin on public.bus_registrations;
create policy busreg_admin on public.bus_registrations for all to authenticated
  using (public.hub_my_role() = 'admin') with check (public.hub_my_role() = 'admin');
drop policy if exists busreg_accountant on public.bus_registrations;
create policy busreg_accountant on public.bus_registrations for select to authenticated
  using (public.hub_my_role() = 'accountant');
drop policy if exists busreg_parent on public.bus_registrations;
create policy busreg_parent on public.bus_registrations for select to authenticated
  using (public.is_my_child(student_id));
revoke all on public.bus_registrations from anon;
grant select, insert, update on public.bus_registrations to authenticated;

create or replace function public.bus_reg_fee(p_zone text)
returns integer language sql immutable as $$
  select case p_zone when 'yaou' then 650000 when 'bassam' then 550000 when 'modeste' then 550000 when 'rosier' then 550000 end
$$;

-- Parent: my children, with this year's registration if any.
create or replace function public.bus_reg_my_children()
returns table (student_id uuid, name text, grade text, school_year text, open boolean, deadline date,
               zone text, status text, home_link text, home_lat double precision, home_lng double precision, home_note text,
               contact_name text, contact_phone text, other_phone text, note text, submitted_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, coalesce(nullif(trim(coalesce(s.first_name,'') || ' ' || coalesce(s.last_name,'')), ''), s.full_name), s.grade,
    st.reg_year, st.reg_open, st.reg_deadline,
    r.zone, r.status, r.home_link, r.home_lat, r.home_lng, r.home_note, r.contact_name, r.contact_phone, r.other_phone, r.note, r.submitted_at
  from public.students s cross join public.bus_settings st
  left join public.bus_registrations r on r.student_id = s.id and r.school_year = st.reg_year
  where st.id = 1 and s.withdrawn_on is null and public.hub_my_role() = 'parent' and public.is_my_child(s.id)
  order by s.grade
$$;

-- Parent (or admin entering a paper form): send or update a registration.
create or replace function public.bus_reg_submit(p jsonb)
returns void language plpgsql volatile security definer set search_path = public as $$
declare st public.bus_settings; sid uuid := (p->>'student_id')::uuid; me text := public.hub_my_role();
        z text := p->>'zone'; cur public.bus_registrations; nm text; zl text; is_new boolean;
begin
  select * into st from public.bus_settings where id = 1;
  if me = 'parent' then
    if not public.is_my_child(sid) then raise exception 'Not allowed'; end if;
    if not st.reg_open then raise exception 'Registration is closed'; end if;
    if p->>'rules' is distinct from 'true' then raise exception 'Please accept the rules first'; end if;
  elsif me <> 'admin' then
    raise exception 'Not allowed';
  end if;
  if public.bus_reg_fee(z) is null then raise exception 'Choose an area'; end if;
  if coalesce(trim(p->>'contact_phone'),'') = '' then raise exception 'Phone number needed'; end if;
  select * into cur from public.bus_registrations where student_id = sid and school_year = st.reg_year;
  is_new := not found;
  if not is_new and cur.status = 'confirmed' and me = 'parent' then raise exception 'Already confirmed. Please contact the school to change it.'; end if;

  insert into public.bus_registrations (student_id, school_year, zone, annual_fee, home_link, home_lat, home_lng, home_note,
    contact_name, contact_phone, other_phone, note, rules_accepted_at, source, status, submitted_by, submitted_at)
  values (sid, st.reg_year, z, public.bus_reg_fee(z),
    nullif(left(trim(coalesce(p->>'home_link','')),500),''), nullif(p->>'home_lat','')::double precision, nullif(p->>'home_lng','')::double precision,
    nullif(left(trim(coalesce(p->>'home_note','')),300),''),
    nullif(left(trim(coalesce(p->>'contact_name','')),120),''), left(trim(p->>'contact_phone'),40), nullif(left(trim(coalesce(p->>'other_phone','')),40),''),
    nullif(left(trim(coalesce(p->>'note','')),500),''),
    case when p->>'rules' = 'true' then now() end,
    case when me = 'admin' then 'paper' else 'hub' end, 'pending', auth.uid(), now())
  on conflict (student_id, school_year) do update set
    zone = excluded.zone, annual_fee = excluded.annual_fee, home_link = excluded.home_link, home_lat = excluded.home_lat,
    home_lng = excluded.home_lng, home_note = excluded.home_note, contact_name = excluded.contact_name,
    contact_phone = excluded.contact_phone, other_phone = excluded.other_phone, note = excluded.note,
    rules_accepted_at = coalesce(excluded.rules_accepted_at, bus_registrations.rules_accepted_at),
    status = case when bus_registrations.status in ('declined','cancelled') then 'pending' else bus_registrations.status end,
    submitted_at = now();

  if me = 'parent' and is_new then
    select coalesce(nullif(trim(coalesce(first_name,'') || ' ' || coalesce(last_name,'')), ''), full_name) into nm from public.students where id = sid;
    zl := case z when 'bassam' then 'Grand-Bassam' when 'modeste' then 'Modeste' when 'rosier' then 'Rosier' else 'Yaou' end;
    insert into public.notifications (user_id, kind, title, body)
    values (public.hub_director_id(), 'bus_registration', left('Bus registration ' || st.reg_year || ': ' || coalesce(nm,'a student'), 120),
            left(zl || '. Confirm it in School bus › Registrations once Payment 1 is received.', 300));
  end if;
end $$;

-- Parent: cancel a registration that is not confirmed yet.
create or replace function public.bus_reg_cancel(p_student uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare st public.bus_settings;
begin
  select * into st from public.bus_settings where id = 1;
  if not public.is_my_child(p_student) then raise exception 'Not allowed'; end if;
  update public.bus_registrations set status = 'cancelled', decided_by = auth.uid(), decided_at = now()
  where student_id = p_student and school_year = st.reg_year and status = 'pending';
end $$;

-- Admin: confirm (Payment 1 received), decline or reopen. Parents get a bell notice when confirmed or declined.
create or replace function public.bus_reg_decide(p_id uuid, p_status text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare r public.bus_registrations; nm text;
begin
  if public.hub_my_role() <> 'admin' then raise exception 'Only the admin can do this'; end if;
  if p_status not in ('pending','confirmed','declined') then raise exception 'Unknown status'; end if;
  update public.bus_registrations set status = p_status, decided_by = auth.uid(), decided_at = now() where id = p_id returning * into r;
  if not found then raise exception 'Not found'; end if;
  if p_status in ('confirmed','declined') then
    select coalesce(nullif(trim(coalesce(first_name,'') || ' ' || coalesce(last_name,'')), ''), full_name) into nm from public.students where id = r.student_id;
    insert into public.notifications (user_id, kind, title, body)
    select g.parent_id, 'bus_registration',
      left(case when p_status = 'confirmed'
        then 'School bus ' || r.school_year || ' confirmed / Transport ' || r.school_year || ' confirmé'
        else 'School bus ' || r.school_year || ' / Transport ' || r.school_year end, 120),
      left(case when p_status = 'confirmed'
        then coalesce(nm,'') || ': Payment 1 received, the bus place is confirmed. / Versement 1 reçu, la place dans le car est confirmée.'
        else coalesce(nm,'') || ': the school could not confirm this registration. Please contact the school. / L''école n''a pas pu confirmer cette inscription. Merci de contacter l''école.' end, 300)
    from public.student_guardians g where g.student_id = r.student_id;
  end if;
end $$;

-- Admin: open (and notify every parent) or close registration.
create or replace function public.bus_reg_open(p_open boolean, p_deadline date default null)
returns int language plpgsql volatile security definer set search_path = public as $$
declare n int := 0; st public.bus_settings;
begin
  if public.hub_my_role() <> 'admin' then raise exception 'Only the admin can do this'; end if;
  update public.bus_settings set reg_open = p_open, reg_deadline = coalesce(p_deadline, reg_deadline) where id = 1 returning * into st;
  if p_open then
    insert into public.notifications (user_id, kind, title, body)
    select distinct g.parent_id, 'bus_registration',
      left('School bus ' || st.reg_year || ': registration open / Transport ' || st.reg_year || ' : inscriptions ouvertes', 120),
      left('Register your child for the school bus on your Dashboard. / Inscrivez votre enfant au transport scolaire depuis votre tableau de bord.', 300)
    from public.student_guardians g join public.students s on s.id = g.student_id where s.withdrawn_on is null;
    get diagnostics n = row_count;
  end if;
  return n;
end $$;

revoke all on function public.bus_reg_my_children(), public.bus_reg_submit(jsonb), public.bus_reg_cancel(uuid),
  public.bus_reg_decide(uuid,text), public.bus_reg_open(boolean,date) from public, anon;
grant execute on function public.bus_reg_my_children(), public.bus_reg_submit(jsonb), public.bus_reg_cancel(uuid),
  public.bus_reg_decide(uuid,text), public.bus_reg_open(boolean,date), public.bus_reg_fee(text) to authenticated;

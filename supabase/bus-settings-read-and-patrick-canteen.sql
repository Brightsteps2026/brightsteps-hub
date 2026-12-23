-- 23 Dec 2026 (Myri). 1: School bus > Registrations stayed on "Loading" because the admin could not read bus_settings.
grant select (id, reg_open, reg_year, reg_deadline) on public.bus_settings to authenticated;
drop policy if exists "Admin reads bus registration settings" on public.bus_settings;
create policy "Admin reads bus registration settings" on public.bus_settings for select to authenticated using (public.hub_my_role() = 'admin');
-- 2: the look-only account (Mr Patrick) no longer sees the canteen.
do $$ declare t text; begin
  foreach t in array array['canteen_passes','canteen_no_lunch','canteen_daily_payers','canteen_registrations','canteen_reg_settings','canteen_reminder_log','canteen_reminder_dates','staff_meal_orders'] loop
    execute format('drop policy if exists "Look only: hidden" on public.%I', t);
    execute format('create policy "Look only: hidden" on public.%I as restrictive for select to authenticated using (not (select public.hub_is_look_only()))', t);
  end loop;
end $$;

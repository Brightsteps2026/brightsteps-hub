-- Security tidy-up (Myri, 5 Dec 2026). Nothing here changes what anyone sees in the Hub.
-- STATUS: DONE 22 Dec 2026 by migration close_functions_to_signed_out_visitors (this file is kept for history; do not run it).
-- the permission change was blocked by Claude's safety check and is waiting for Myri's go-ahead.
-- Part 5 (payroll view) not started.
--
-- 1. Functions that people who are NOT signed in could call. Only the public
--    application form and the admission offer page need that. Everything else now
--    needs a signed-in account (the function's own role checks still apply on top).
-- 2. Trigger functions: nobody needs to call them directly (triggers still fire).
-- 3. Internal helper functions with no use from the app: signed-in users can no
--    longer call them directly (e.g. the list of fee-suspended student IDs).
-- 4. Fixed search_path on 7 small functions.
-- 5. leave_requests_payroll view replaced by a function (see leave-payroll-function).

do $$
declare
  r record;
  keep_public text[] := array['adm_offer_get', 'adm_offer_respond', 'adm_public_info', 'adm_public_submit'];
  -- used inside row-level security rules: keep for every role so a query never errors
  in_policies text[] := array['bus_is_staff', 'hub_student_fee_suspended', 'hub_my_open_student_ids', 'pd_open_workshops', 'pd_is_office', 'pd_my_workshops'];
  internal text[] := array['hub_suspended_legacy_ids', 'staff_leave_on', 'staff_is_holiday', 'staff_must_check_in', 'staff_my_sites',
                           'staff_person_end', 'staff_person_start', 'staff_works_on', 'hub_trim', 'bus_parents_quiet', 'hub_msg_student_grade'];
begin
  for r in
    select p.oid::regprocedure as sig, p.proname, p.prorettype = 'trigger'::regtype as is_trigger
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef
  loop
    execute format('grant execute on function %s to service_role', r.sig);
    if r.is_trigger then
      execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
    elsif r.proname = any(internal) then
      execute format('revoke execute on function %s from public, anon, authenticated', r.sig);
    elsif r.proname = any(keep_public) or r.proname = any(in_policies) then
      null;
    else
      execute format('grant execute on function %s to authenticated', r.sig);
      execute format('revoke execute on function %s from public, anon', r.sig);
    end if;
  end loop;
end $$;

alter function public.adm_next_grade set search_path = public;
alter function public.bus_skip_allowed set search_path = public;
alter function public.bus_school_lat set search_path = public;
alter function public.bus_school_lng set search_path = public;
alter function public.bus_local_now set search_path = public;
alter function public.adm_touch set search_path = public;
alter function public.staff_file_touch set search_path = public;

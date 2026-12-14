-- The principal's signature on report cards (Myri, 14 Dec 2026).
-- The admin uploads it in School settings; it is saved as a small row in
-- app_storage ("brightsteps-hub-signature"), the same way as the logo.
-- The admin can already write it (the existing insert/update policies).
-- This lets every signed-in person read that one row, so parents and staff
-- see it on report cards. People who are not signed in cannot read it.

drop policy if exists "app_storage signature read" on public.app_storage;
create policy "app_storage signature read" on public.app_storage
  for select to authenticated
  using (key = 'brightsteps-hub-signature' and shared = true);

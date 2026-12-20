-- BrightSteps Hub: picture sign-in codes for KG to Grade 2 (Myri, 20 Dec 2026). Applied 20 Dec 2026.
-- One row per student: a salted hash of the 3 pictures (never the pictures themselves), the number of
-- wrong tries (5 locks the code until the Director unlocks it), and when it was last used.
-- Only the student-logins edge function (service role) reads or writes it: no access for anyone signed in.
create table if not exists public.student_picture_codes (
  student_id uuid primary key references public.students(id) on delete cascade,
  salt text not null,
  code_hash text not null,
  failed smallint not null default 0,
  locked_at timestamptz,
  last_used_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.student_picture_codes enable row level security;
revoke all on public.student_picture_codes from anon, authenticated;

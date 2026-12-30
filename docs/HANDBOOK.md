# BrightSteps Hub: keeping it running

Written 6 December 2026 so that someone other than the original builders can look after the Hub.
Read `README.md` first (what the Hub is, where the code lives, who sees what), then this.

## 1. Accounts you need

| Service | What it does | Who holds it |
|---|---|---|
| GitHub `Brightsteps2026/brightsteps-hub` | The code. Every push to `main` goes live. | Ms Myriam (owner) |
| Vercel | Builds and hosts hub.bischoolci.org | Ms Myriam |
| Supabase project `dduneischfnehmkfnuik` (Pro plan, region eu-west-1) | Database, sign-in, files, scheduled jobs, edge functions | Ms Myriam |
| Resend | Sends the school emails from notifications@bischoolci.org | Ms Myriam |
| Anthropic API key | The AI drafts (comments, weekly updates, unit plans, rubrics) | Stored as a Supabase secret |

Secrets (API keys, the push key, the Resend key) live in Supabase > Edge Functions > Secrets. Never put them in the code.

## 2. How a change goes live

1. Change the code and commit to `main`.
2. Vercel runs `npm run build`, which first runs the **automatic tests** (`vitest run`, 42 checks) and then builds. **If a test fails, nothing goes live** and the site stays on the previous version.
3. About a minute later the new version is on hub.bischoolci.org. Pages left open reload themselves the first time they need a new screen.

To run the tests on a computer: `npm install`, then `npm test`. Tests are in `tests/`:
- `merge.test.js`: saving the shared school record when two people save at once.
- `helpers.test.js`: access rules, money, attendance counts, fees, bus times.
- `rubric.test.js`: rubric results in the gradebook.
- `screens.test.jsx`: the main screens open without crashing for the Director, a teacher and a parent.

When you fix a bug, add a test that would have caught it.

## 3. Database changes

- Database changes are made in Supabase (SQL Editor, or a migration). Keep a copy of every change in `supabase/` with a comment at the top saying what it does and when it was applied.
- Every table has row-level security. New tables: turn it on, and give access through functions (`security definer`) that check the person's role with `hub_my_role()`.
- Test a change as a given person inside a transaction that is undone at the end, for example:
  `do $$ begin perform set_config('request.jwt.claims', '{"sub":"<user id>","role":"authenticated"}', true); ... raise exception 'TEST: %', result; end $$;`
  The `raise exception` undoes everything, so nothing is saved.

### Where the main data lives
- **Shared school record** (`app_storage`, key `brightsteps-hub-data`): students list, unit plans, calendar, announcements, settings. Read with `get_hub_data()`, saved with `save_hub_data_checked()` (refuses to overwrite a newer copy). The app merges changes when two people save at once.
- **Own tables** for everything busy or private: the register (`attendance_marks`, saved with `set_attendance`), gradebook (`gb_*`), messages (`hub_messages`), fees (`tuition_*`), bus (`bus_*`), staff (`staff_*`, `leave_requests`, `staff_appraisals`), PD (`pd_*`), notices (`notifications`, `push_outbox`), errors (`client_errors`).

## 4. Scheduled jobs (Supabase > Integrations > Cron)

Times are Abidjan time (= UTC).

| Job | When | What |
|---|---|---|
| hub-daily-backup | 02:00 daily | Copy of the shared record into `hub_data_backups` |
| attendance-register-reminder | 08:20 school days | Bell to staff whose class isn't marked |
| absence-alerts | 09:30 school days | Email to families of absent students |
| attendance-target-alert | 07:30 Mondays | Director: grades under 92% / students often absent |
| client-errors-daily | 18:30 daily | Director: errors on people's devices that day |
| hub-deadline-reminders | 07:00 daily | Staff deadline reminders (3 days before, on the day) |
| hub-weekly-wednesday / friday / late | Wed 07:30, Fri 12:00, Fri 17:00 | Weekly update reminders |
| hub-push-retry | every 5 min | Resends phone notifications that failed |
| bus-watchdog, bus-simulation-end | every 2 min | Bus trip safety checks |
| bus/canteen/tuition payment reminders | 08:00 daily | Families with payments due |
| flag-overdue-tuition | 00:00 daily | Marks overdue installments |
| staff-close-day | 19:00 daily | Closes the day's staff check-ins |
| hr-expiry-reminders, staff-file-overdue | 07:15 / 08:00 daily | Contracts and documents expiring |
| reenrol-daily | 08:00 daily | Re-enrollment reminders |
| pd-open-pyp-course, pd-open-english-course | 8 and 9 Feb 2027 | Open those PD courses, then remove themselves |
| staff-purge-gps | 1 August | Deletes last year's check-in locations |

To check they are running: `select jobname, status, start_time from cron.job_run_details order by start_time desc limit 50;`

## 5. Health checks (5 minutes, once a week)

1. **Leadership screen > Hub health**: errors on people's devices in the last 7 days. The same error many times means something to fix.
2. **Supabase > Advisors** (security and performance).
3. **Supabase > Logs**: filter on status 500.
4. Failed jobs: `select * from cron.job_run_details where status = 'failed' and start_time > now() - interval '7 days';`
5. Backups: `select max(taken_at) from hub_data_backups;` should be today.

## 6. When something goes wrong

| Problem | First thing to check |
|---|---|
| A screen shows "This page could not be shown" | Leadership > Hub health for the error message; then the screen's file in `src/` |
| Nobody can sign in | Supabase status page; Supabase > Auth logs |
| Saves fail ("Not saved") | Supabase > Logs > API for 400/500 on `save_hub_data_checked` or `set_attendance` |
| Emails not arriving | Resend dashboard; Supabase > Edge Functions > logs of the notify-* function |
| Phone notifications not arriving | `select * from push_outbox where sent_at is null;` |
| Wrong data after a mistake | `hub_data_backups` (one copy per day, shared record); Supabase daily backups (Pro plan) for everything else |
| A new version broke something | Vercel > Deployments > previous deployment > "Promote to production" (instant rollback), then fix |

## 7. Rules of the house

- American spelling. Say "students", never "learners".
- Never describe BrightSteps as an IB school outside the Hub: say "inquiry-based learning". Never call it bilingual.
- Family messages: English first, then French. Sign "Ms Myriam".
- No emojis in the Hub.
- Changes that affect families or staff: tell Ms Myriam what changed in one or two plain sentences.

## 8. Still open (December 2026)

- Security tidy-up: `supabase/security-tidy-2026-12-05.sql` (the part marked "not applied") must be run once in the SQL Editor by Ms Myriam.
- Middle school planner: update for the Enhanced MYP when the IB publishes the final guide (expected February 2028).

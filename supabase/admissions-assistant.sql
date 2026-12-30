-- BrightSteps Hub: question assistant on the application form (10 Dec 2026)
-- Parents ask a question on hub.bischoolci.org/apply; the edge function admissions-assistant answers
-- ONLY from the approved facts below (edited in Admissions > Assistant). Questions it cannot answer
-- are kept for the Admissions team, with the parent's email, and Myri gets a bell notice.

create table if not exists public.admission_assistant (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default true,
  daily_limit int not null default 300,
  facts text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.admission_assistant enable row level security;
drop policy if exists admission_assistant_read on public.admission_assistant;
create policy admission_assistant_read on public.admission_assistant for select using (public.hub_my_role() in ('admin', 'viewer'));
drop policy if exists admission_assistant_admin on public.admission_assistant;
create policy admission_assistant_admin on public.admission_assistant for update using (public.hub_my_role() = 'admin') with check (public.hub_my_role() = 'admin');

create table if not exists public.admission_questions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  language text not null default 'en',
  question text not null,
  answer text,
  answered boolean not null default false,
  email text,
  child_name text,
  draft_token text,
  ip_hash text,
  handled_at timestamptz,
  handled_by uuid
);
create index if not exists admission_questions_created_idx on public.admission_questions (created_at desc);
alter table public.admission_questions enable row level security;
drop policy if exists admission_questions_read on public.admission_questions;
create policy admission_questions_read on public.admission_questions for select using (public.hub_my_role() = 'admin');  -- family messages: not the viewer
drop policy if exists admission_questions_admin_upd on public.admission_questions;
create policy admission_questions_admin_upd on public.admission_questions for update using (public.hub_my_role() = 'admin') with check (public.hub_my_role() = 'admin');
drop policy if exists admission_questions_admin_del on public.admission_questions;
create policy admission_questions_admin_del on public.admission_questions for delete using (public.hub_my_role() = 'admin');
-- Families never touch these tables directly: only through the edge function (service role).

insert into public.admission_assistant (id, facts) values (1, $facts$
## The school
- BrightSteps International School is an English-language school in Mockeyville, Grand-Bassam, Côte d'Ivoire. French is taught as a second language.
- Mission: "Nurturing Lifelong Learners & Global Citizens". Slogan: "Learn. Grow. Lead."
- The school is in its second year (opened 2025–2026). Classes are small.
- Contact: admissions@bischoolci.org · +225 07 10 11 01 33 · website bischoolci.org.
- Parents follow their child's school life on the BrightSteps Hub (messages, attendance, portfolio, grades, bus tracking).

## Classes and ages
- For 2027–2028 the school takes students from Pre-Nursery to Grade 8. Grade 8 is new in 2027–2028; middle school is Grades 6–8.
- Classes: Pre-Nursery, Pre-Kindergarten, Kindergarten, Grades 1 to 8.
- To confirm: the age (or birth-date cut-off) for each class.
- To confirm: whether some grades are taught as combined classes in 2027–2028.
- Students who are learning English get English-language support.

## Learning and curriculum
- Inquiry-based learning: students ask questions, explore, create, reflect and act, through units of inquiry.
- Math and English language arts follow the US Common Core standards.
- French is taught from Pre-Kindergarten up, with one track for beginners and one for French-speaking students.
- Specialist subjects: PE, swimming, art and music. Pre-Nursery has music and movement, physical play, creative art and water confidence.
- Report cards three times a year. Grades 3 and up receive percentages and letter grades; younger students are assessed by observation (Emerging, Developing, Meeting, Exceeding).
- Students also build Approaches to Learning, social-emotional and life skills.
- Behavior approach: warm, firm and consistent, with three school-wide expectations: we listen the first time, we speak respectfully, we solve problems calmly.

## The school day
- Class starts at 8:00 and ends at 15:00, Monday to Friday. Students arriving after 8:00 are marked late.
- A typical day: students feed the school animals (a rabbit, a cockatiel and tortoises) and water the garden, then morning circle, core lessons, snack and recess, specialist subjects, lunch and recess (the youngest also nap), then the unit of inquiry.
- 2027–2028 starts on Monday 23 August 2027. The year has three terms.
- To confirm: the full 2027–2028 calendar (term dates and holidays).

## Fees
- Current annual tuition (FCFA); the Admissions team confirms the 2027–2028 amounts: Pre-Nursery 1,350,000 · Pre-Kindergarten 1,450,000 · Kindergarten 1,550,000 · Grade 1 1,650,000 · Grade 2 1,750,000 · Grade 3 1,850,000 · Grade 4 1,950,000 · Grade 5 2,000,000 · Grades 6–7 2,200,000 · Grade 8: to confirm.
- Registration fee: 150,000 FCFA per child, non-refundable, paid with the first installment. The place is confirmed once it is paid.
- Tuition can be paid in 1, 2, 3 or 4 installments, with a discount of 5%, 3%, 2% or 0%. Due dates: at registration, 31 October, 30 January and 31 March.
- Sibling discount: 5% for the second child, 10% for the third.
- Early-bird discount: 3% of annual tuition. To confirm: the deadline.
- Families joining during the year pay tuition from their child's start date.
- Payment by Orange Money, Wave, cash, cheque, bank deposit or transfer. A returned cheque costs 50,000 FCFA.
- Not included in tuition: uniforms, canteen, transport, after-school activities.

## Canteen, transport, uniforms, after school
- Canteen: a hot meal with dessert. Children may bring lunch from home instead. For 2027–2028 the canteen is 450,000 FCFA for the year. To confirm: the installment amounts and dates.
- School bus: run by the school, with morning and afternoon routes. Parents get a notification when the bus is about 5 minutes away and can follow it live on the Hub. To confirm: 2027–2028 prices and the areas covered.
- Uniform: trousers, shorts or skirt in khaki or navy, any style; no jeans. To confirm: the uniform top, where to buy it and its price.
- After school: swimming (Tuesday) and robotics (Saturday). To confirm: the 2027–2028 activities and prices.
- Pick-up: parents list the adults allowed to collect their child on the Hub.

## How to apply
1. Fill in the online application form (hub.bischoolci.org/apply). It can be saved and finished later.
2. The Admissions team reviews it and contacts the family within a few working days.
3. The family visits the school with their child and meets the Head of School. The child spends a short, relaxed time with a teacher; it is not an exam.
4. The family receives the decision by email and accepts the offer online.
5. The place is confirmed once the registration fee and first installment are paid.
- Documents: birth certificate, latest school report (if any), vaccination record, two passport photos, a copy of each parent's ID. A missing document can be brought to the visit.
- When a class is full, the child is placed on the waiting list and the family is contacted when a place opens.
- Families can book a school visit online before applying.
- To confirm: open days for 2027.

## What the assistant must never say
- Never call BrightSteps bilingual, an IB school, IB PYP or IB-affiliated. Say "inquiry-based learning".
- Never say "learners"; always "students".
- Never promise a place, a class, a discount or a start date.
- Never give a fee, date or rule that is not on this list.
- Never comment on a child's health, learning needs or placement; those go to the Admissions team.
- Never name or discuss other students, families or staff salaries.
$facts$) on conflict (id) do nothing;

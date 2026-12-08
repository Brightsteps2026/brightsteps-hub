-- Applied 8 Dec 2026 (migration "class_messages"): whole-class messages.
-- A teacher (or admin) writes once; one copy goes into each active student's
-- "family" thread for that grade, marked with class_grade. See src/screens/ClassMessage.jsx.
alter table public.hub_messages add column if not exists class_grade text;
-- public.send_class_message(p_grade text, p_body text) returns setof hub_messages
-- (see the live definition in the database).

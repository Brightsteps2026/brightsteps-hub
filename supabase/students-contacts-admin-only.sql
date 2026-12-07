-- BrightSteps Hub: parents' contact details in the students table (7 Dec 2026)
-- Myri: teachers must not see parents' contact details. The Hub's screens already
-- hid them (hub_hidden_student_fields), but the students table still let a teacher
-- or assistant read the guardian phone numbers and emails of their own grades
-- through the database. Signed-in users now read every column of students except
-- these. Database functions that need them (student sync, the bus run list,
-- admissions) run as the owner and are not affected. Safe to run again.

revoke select on public.students from anon, authenticated;
grant select (
  id, full_name, grade, date_of_birth, created_at, parent_id, home_teacher_id, legacy_id,
  first_name, middle_name, last_name, gender, student_id_number, enrollment_date, nationalities,
  photo_path, no_photos, withdrawn_on, withdrawn_note, fee_suspended_on, fee_suspended_note
) on public.students to authenticated;
-- Not granted: parent_contact, home_address, previous_school,
-- guardian1_name, guardian1_relationship, guardian1_email, guardian1_phone,
-- guardian2_name, guardian2_relationship, guardian2_email, guardian2_phone.

-- migration_032_student_level_and_exam_mode.sql
-- NOT APPLIED. Do not run this from a cloud agent or against live until Hang-Kin reviews it.
-- After it is applied, run the Supabase security and performance advisors.
--
-- What this does
-- * Adds students.level (text, not null, default 'Pre S1').
--   Allowed values: Pre S1, S1, S2, S3, S4, S5, S6.
--   Existing rows, including the demo students, become Pre S1 via the default.
-- * Relaxes the unique key from (intake, application_number) to
--   (intake, level, application_number).
--   Today the same four-digit number cannot exist twice in one intake, so a
--   Pre S1 student and a transfer student in the same intake month would clash.
--   After this file, the same number may be used once per year level in that
--   intake. It still may not be used twice at the same level.
--   Existing rows stay valid: they already differ on (intake, application_number),
--   and they all receive level 'Pre S1'.
-- * Adds exams.mode (text, not null, default 'pre-s1').
--   Allowed values: pre-s1, transfer.
--   Existing exams become pre-s1. A sitting belongs to an exam, so the exam's
--   mode is how the sitting list is filtered. This is reversible: drop the column.
--
-- RLS
-- No new policy and no change to an existing policy.
-- PostgreSQL row security is per row, not per column. The policies already on
-- public.students (insert for staff, and the existing update, delete, and select
-- policies) apply to every column of the row. public.exams is the same.
-- Table grants are not column lists, so the new columns are covered by the
-- grants the tables already have. This file does not GRANT or REVOKE anything.
--
-- Does not touch proxy.ts, .env, auth, grading, or start_session.
-- Does not DELETE rows.

begin;

alter table public.students
  add column level text not null default 'Pre S1';

alter table public.students
  add constraint students_level_known
  check (level in ('Pre S1', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6'));

alter table public.students
  drop constraint students_intake_application_number_key;

alter table public.students
  add constraint students_intake_level_application_number_key
  unique (intake, level, application_number);

alter table public.exams
  add column mode text not null default 'pre-s1';

alter table public.exams
  add constraint exams_mode_known
  check (mode in ('pre-s1', 'transfer'));

commit;

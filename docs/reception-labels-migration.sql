-- reception-labels-migration.sql
-- NOT APPLIED. Review only. Do not run this from a cloud agent or against
-- any database until Hang-Kin reviews and applies it.
--
-- What this does
-- * Adds nullable students.reference_no (參考編號).
-- * Stores the value uppercase and trimmed. A trigger normalises writes.
-- * UNIQUE index so two students cannot share one 參考編號.
--   PostgreSQL UNIQUE allows many NULLs, so students without a 參考編號
--   yet are still valid.
-- * CHECK: NULL, or exactly 2 letters + 4 digits, e.g. KE1929.
--   Pattern: ^[A-Z]{2}[0-9]{4}$. A six-digit token does not match.
-- * Does NOT change the live unique key
--   students_intake_level_application_number_key
--   on (intake, level, application_number).
-- * Does NOT insert, update, or delete student rows.
--
-- RLS
-- Row security is per row, not per column. Existing students policies
-- already decide who can read or write a students row:
--   students_select_staff   SELECT  is_staff()   -- admin and teacher
--   students_insert_staff   INSERT  is_staff()
--   students_update_admin   UPDATE  is_admin()
--   students_delete_admin   DELETE  is_admin()
-- pending users match none of those policies, so they have no access.
-- Adding reference_no does not need a new policy. The statements below
-- restate that intent for review. They do not DROP the live policies.
-- If a live policy name differs, stop and compare before changing anything.
--
-- Does not touch proxy.ts, .env, auth helpers, grading, or start_session.

begin;

alter table public.students
  add column if not exists reference_no text;

create or replace function public.students_normalize_reference_no()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.reference_no is not null then
    new.reference_no := upper(btrim(new.reference_no));
    if new.reference_no = '' then
      new.reference_no := null;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists students_normalize_reference_no on public.students;

create trigger students_normalize_reference_no
  before insert or update of reference_no
  on public.students
  for each row
  execute procedure public.students_normalize_reference_no();

alter table public.students
  drop constraint if exists students_reference_no_format;

alter table public.students
  add constraint students_reference_no_format
  check (
    reference_no is null
    or reference_no ~ '^[A-Z]{2}[0-9]{4}$'
  );

create unique index if not exists students_reference_no_key
  on public.students (reference_no);

alter table public.students enable row level security;

-- Review copy of the intended students policies.
-- These match the live style: authenticated role, is_staff() / is_admin().
-- They are written with DROP IF EXISTS so a reviewer can apply them only
-- if the live names already match. Do not run this block blindly.
--
-- drop policy if exists students_select_staff on public.students;
-- create policy students_select_staff on public.students
--   for select to authenticated
--   using (is_staff());
--
-- drop policy if exists students_insert_staff on public.students;
-- create policy students_insert_staff on public.students
--   for insert to authenticated
--   with check (is_staff());
--
-- drop policy if exists students_update_admin on public.students;
-- create policy students_update_admin on public.students
--   for update to authenticated
--   using (is_admin())
--   with check (is_admin());
--
-- drop policy if exists students_delete_admin on public.students;
-- create policy students_delete_admin on public.students
--   for delete to authenticated
--   using (is_admin());
--
-- pending: no policy grants SELECT, INSERT, UPDATE, or DELETE.

commit;

-- Rollback (do not run as part of this file):
-- drop trigger if exists students_normalize_reference_no on public.students;
-- drop function if exists public.students_normalize_reference_no();
-- drop index if exists public.students_reference_no_key;
-- alter table public.students drop constraint if exists students_reference_no_format;
-- alter table public.students drop column if exists reference_no;

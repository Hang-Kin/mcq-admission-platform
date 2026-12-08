-- migration_033_question_instruction_lines.sql
-- NOT APPLIED. Do not run this file until it has been reviewed.
-- Do not run it from a cloud agent. Do not run it against a live project.
--
-- Number 032 is left unused on purpose. A parallel branch,
-- feature/qr-labels-transfer-mode, may add the next roster migration.
-- This file does not depend on that branch. It does not change label
-- printing, and it does not alter the roster table.
--
-- Depends on migration_020 (the current exam_section_questions) and on
-- questions.subject / the fraction type from migration_017. It does not
-- require migration_030. Live start_session (025) and the staging
-- start_session (030) both call exam_section_questions. advance_section
-- and exam_section_catch_up from migration_013 call it too.
--
-- HIGH RISK
-- * Replaces exam_section_questions. It stays SECURITY DEFINER and STABLE.
--   Grants are restated, not widened: public, anon, and authenticated may
--   not execute it. current_user may, because security-definer callers
--   (start_session, advance_section) run as the owner.
-- * The function still does not decide which paper a student may see.
--   Callers pass that student's question ids. Anon cannot call this
--   function directly.
-- * correct_answer is not selected and is not in the returned object.
-- * Adds three columns on questions. Does not add a policy. Existing row
--   policies still apply. SELECT on the new columns is revoked from
--   public and from anon. Do not re-run migration_024 after this file:
--   024 grants anon SELECT on every questions column except
--   correct_answer, which would include these new columns. On live, the
--   public-read policy on questions is still present until 031. The
--   column privilege is what stops anon from reading the new columns.
-- * New table topic_instruction_lines. RLS enabled. Staff policies only.
--   No anon policy. No FORCE ROW LEVEL SECURITY, so the security-definer
--   function (table owner) can read it. Anon has no grant.
-- * Does not replace start_session or submit_answer. Does not change
--   grading, timing, answer saving, or section logic.
-- * No DELETE of existing rows. Seed uses ON CONFLICT DO NOTHING.
--
-- Why this table, not subject_topics
-- subject_topics stores display_order. It is empty until someone sets an
-- order. A row there changes topic sort order. Question topics themselves
-- are questions.category. Instruction text is a separate table keyed by
-- subject and category, so a new topic name simply has no row until a
-- teacher saves one, and saving a line does not change topic order.
--
-- After applying, run the Supabase security and performance advisors.

begin;

-- ---------------------------------------------------------------------------
-- questions: optional per-question lines
-- Blank means "use the topic line". The checkbox is per question.
-- ---------------------------------------------------------------------------

alter table public.questions
  add column if not exists instruction_en text,
  add column if not exists instruction_zh text,
  add column if not exists instruction_explains_format boolean not null default false;

alter table public.questions
  drop constraint if exists questions_instruction_en_len;
alter table public.questions
  add constraint questions_instruction_en_len
  check (instruction_en is null or char_length(instruction_en) <= 200);

alter table public.questions
  drop constraint if exists questions_instruction_zh_len;
alter table public.questions
  add constraint questions_instruction_zh_len
  check (instruction_zh is null or char_length(instruction_zh) <= 200);

revoke select (instruction_en, instruction_zh, instruction_explains_format)
  on table public.questions from public;
revoke select (instruction_en, instruction_zh, instruction_explains_format)
  on table public.questions from anon;

-- ---------------------------------------------------------------------------
-- topic_instruction_lines
-- HIGH RISK: new table RLS. Staff only. No anon.
-- ---------------------------------------------------------------------------

create table if not exists public.topic_instruction_lines (
  subject text not null check (subject in ('Math', 'Chinese')),
  category text not null check (char_length(btrim(category)) > 0),
  instruction_en text,
  instruction_zh text,
  primary key (subject, category),
  constraint topic_instruction_lines_en_len
    check (instruction_en is null or char_length(instruction_en) <= 200),
  constraint topic_instruction_lines_zh_len
    check (instruction_zh is null or char_length(instruction_zh) <= 200)
);

alter table public.topic_instruction_lines enable row level security;

do $$
declare
  r record;
begin
  for r in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'topic_instruction_lines'
  loop
    execute format(
      'drop policy if exists %I on public.topic_instruction_lines',
      r.policyname
    );
  end loop;
end
$$;

create policy "topic_instruction_lines_select_staff"
  on public.topic_instruction_lines
  for select to authenticated
  using (is_staff());

create policy "topic_instruction_lines_insert_staff"
  on public.topic_instruction_lines
  for insert to authenticated
  with check (is_staff());

create policy "topic_instruction_lines_update_staff"
  on public.topic_instruction_lines
  for update to authenticated
  using (is_staff());

create policy "topic_instruction_lines_delete_admin"
  on public.topic_instruction_lines
  for delete to authenticated
  using (is_admin());

revoke all on table public.topic_instruction_lines from public;
revoke all on table public.topic_instruction_lines from anon;
grant select, insert, update, delete
  on table public.topic_instruction_lines to authenticated;

-- Suggested defaults. Re-running does not overwrite a line a teacher edited.
insert into public.topic_instruction_lines (subject, category, instruction_en, instruction_zh)
values
  ('Math', 'Mixed operations of numbers', 'Calculate the answer.', '計算答案。'),
  ('Math', 'Mixed operations of fractions', 'Calculate the answer.', '計算答案。'),
  ('Math', 'Mixed operations of decimals', 'Calculate the answer.', '計算答案。'),
  ('Math', 'Solving equations (I)', 'Solve for the unknown.', '求未知數的值。'),
  ('Math', 'Solving equations (II)', 'Solve for the unknown.', '求未知數的值。'),
  ('Math', 'Solving equations (III)', 'Solve for the unknown.', '求未知數的值。'),
  ('Chinese', '一、成語', 'Choose the idiom that best fills in the blank.', '選出最適合填入空格的成語。'),
  ('Chinese', '二、修辭', 'Choose the rhetorical device used in the sentence.', '選出句子所運用的修辭手法。'),
  ('Chinese', '三、文言字詞', 'Choose the correct meaning of the word.', '選出該字的正確意思。'),
  ('Chinese', '四、區別近義詞', 'Choose the most suitable word to fill in the blank.', '選出最適合填入空格的詞語。')
on conflict (subject, category) do nothing;

-- ---------------------------------------------------------------------------
-- exam_section_questions
-- HIGH RISK. Same body as migration_020, plus resolved instruction lines.
-- correct_answer stays omitted.
-- ---------------------------------------------------------------------------

create or replace function public.exam_section_questions(p_ids jsonb)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', q.id,
        'question_text', q.question_text,
        'type', q.type,
        'options', q.options,
        'category', q.category,
        'subject', q.subject,
        'question_set', q.question_set,
        'image_url', q.image_url,
        'instruction_en', coalesce(
          nullif(btrim(q.instruction_en, E' \t\n\r'), ''),
          nullif(btrim(topic.instruction_en, E' \t\n\r'), '')
        ),
        'instruction_zh', coalesce(
          nullif(btrim(q.instruction_zh, E' \t\n\r'), ''),
          nullif(btrim(topic.instruction_zh, E' \t\n\r'), '')
        ),
        'instruction_explains_format', coalesce(q.instruction_explains_format, false)
      )
      order by t.ord
    ),
    '[]'::jsonb
  )
  from jsonb_array_elements_text(coalesce(p_ids, '[]'::jsonb))
    with ordinality as t(question_id, ord)
  join questions q on q.id = t.question_id::uuid
  left join topic_instruction_lines topic
    on topic.subject = q.subject
   and topic.category = btrim(q.category, E' \t\n\r');
$$;

revoke execute on function public.exam_section_questions(jsonb) from public;
revoke execute on function public.exam_section_questions(jsonb) from anon;
revoke execute on function public.exam_section_questions(jsonb) from authenticated;

-- Student RPCs are security definer and call this helper as their owner.
-- Revoke from PUBLIC also drops the owner's default EXECUTE when the owner
-- is not a superuser. Grant it back to the migration role, which owns it.
grant execute on function public.exam_section_questions(jsonb) to current_user;

commit;

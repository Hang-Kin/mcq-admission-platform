import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { fractionCheck } from "../app/admin/bank/fraction.ts";
import { fractionAnswer } from "../app/session/[token]/fractionAnswer.ts";
import { savedAnswersFromPayload } from "../app/session/[token]/sessionResume.ts";
import {
  ANSWER_FORMAT_LINES,
  TOPIC_DEFAULTS,
  buildInstructionView,
  defaultPreviewType,
  fractionFormatWarning,
  fractionLineCoversFormat,
  parseInstructionField,
  resolveInstructionLine,
  topicDefault,
} from "./questionInstruction.ts";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function topic(subject: string, category: string) {
  const found = topicDefault(subject, category);
  assert.ok(found, `${subject} / ${category}`);
  return found;
}

function viewFor(
  subject: string,
  category: string,
  type: string,
  override: { en?: string | null; zh?: string | null; explainsFormat?: boolean } = {},
) {
  const defaults = topic(subject, category);
  return buildInstructionView({
    instructionEn: resolveInstructionLine(override.en, defaults.en),
    instructionZh: resolveInstructionLine(override.zh, defaults.zh),
    type,
    explainsFormat: override.explainsFormat === true,
  });
}

test("a decimal question with no override shows the topic line and the number format", () => {
  const view = viewFor("Math", "Mixed operations of decimals", "numeric");
  assert.equal(view.instructionEn, "Calculate the answer.");
  assert.equal(view.instructionZh, "計算答案。");
  assert.equal(view.formatEn, ANSWER_FORMAT_LINES.numeric.en);
  assert.equal(view.formatZh, ANSWER_FORMAT_LINES.numeric.zh);
});

test("a fraction question merges the topic line into the format line and spells numerator", () => {
  const view = viewFor("Math", "Mixed operations of fractions", "fraction");
  assert.equal(view.instructionEn, null);
  assert.equal(view.instructionZh, null);
  assert.equal(view.formatEn, ANSWER_FORMAT_LINES.fraction.en);
  assert.equal(view.formatZh, ANSWER_FORMAT_LINES.fraction.zh);
  assert.equal(view.formatEn?.includes("numerator"), true);
  assert.equal(/\bnominator\b/i.test(view.formatEn ?? ""), false);
  assert.equal(view.formatEn?.includes("simplest form"), true);
  assert.equal(view.formatEn?.includes("21/8"), true);
  assert.equal(view.formatZh?.includes("分子"), true);
  assert.equal(view.formatZh?.includes("分母"), true);
  assert.equal(view.formatZh?.includes("最簡分數"), true);
  assert.equal(view.formatZh?.includes("21/8"), true);
  const shown = `${view.formatEn}\n${view.formatZh}`;
  assert.equal(shown.split("Calculate the answer").length - 1, 1);
  assert.equal(shown.split("計算答案").length - 1, 1);
});

test("the fraction format line still shows when the teacher claims to explain it", () => {
  const view = viewFor("Math", "Mixed operations of fractions", "fraction", {
    en: "Work this out.",
    explainsFormat: true,
  });
  assert.equal(view.instructionEn, "Work this out.");
  assert.equal(view.instructionZh, null);
  assert.equal(view.formatEn, ANSWER_FORMAT_LINES.fraction.en);
  assert.equal(view.formatZh, ANSWER_FORMAT_LINES.fraction.zh);
});

test("an equation question shows the unknown-value line and the number format", () => {
  const view = viewFor("Math", "Solving equations (II)", "numeric");
  assert.equal(view.instructionEn, "Solve for the unknown.");
  assert.equal(view.instructionZh, "求未知數的值。");
  assert.equal(view.formatEn, "Enter your answer as a number.");
  assert.equal(view.formatZh, "請以數字作答。");
});

test("a Chinese choice question shows its topic line and the choice format", () => {
  const view = viewFor("Chinese", "一、成語", "radio");
  assert.equal(view.instructionEn, "Choose the idiom that best fills in the blank.");
  assert.equal(view.instructionZh, "選出最適合填入空格的成語。");
  assert.equal(view.formatEn, "Choose the correct answer.");
  assert.equal(view.formatZh, "請選出正確答案。");
});

test("an English override keeps the topic Chinese line", () => {
  const view = viewFor("Chinese", "三、文言字詞", "radio", {
    en: "Read the word in context.",
  });
  assert.equal(view.instructionEn, "Read the word in context.");
  assert.equal(view.instructionZh, "選出該字的正確意思。");
  assert.equal(view.formatEn, "Choose the correct answer.");
});

test("clearing the override restores the topic line", () => {
  const defaults = topic("Chinese", "四、區別近義詞");
  const custom = resolveInstructionLine("Use this word.", defaults.en);
  assert.equal(custom, "Use this word.");
  assert.equal(resolveInstructionLine("   ", defaults.en), defaults.en);
  assert.equal(resolveInstructionLine(null, defaults.en), defaults.en);
});

test("a topic with no line shows only the type format line", () => {
  const view = buildInstructionView({
    instructionEn: resolveInstructionLine(null, null),
    instructionZh: resolveInstructionLine(null, null),
    type: "numeric",
    explainsFormat: false,
  });
  assert.equal(view.instructionEn, null);
  assert.equal(view.instructionZh, null);
  assert.equal(view.formatEn, "Enter your answer as a number.");
  assert.equal(view.formatZh, "請以數字作答。");
});

test("one topic line is what every question in that topic resolves to", () => {
  const line = "Calculate the answer.";
  const first = resolveInstructionLine(null, line);
  const second = resolveInstructionLine("", line);
  assert.equal(first, line);
  assert.equal(second, line);
  const changed = "Find the value.";
  assert.equal(resolveInstructionLine(null, changed), changed);
});

test("the format checkbox hides the format line only when the teacher wrote a line", () => {
  const hidden = buildInstructionView({
    instructionEn: "Pick one idiom.",
    instructionZh: "選出成語。",
    type: "radio",
    explainsFormat: true,
  });
  assert.equal(hidden.formatEn, null);
  assert.equal(hidden.formatZh, null);
  assert.equal(hidden.instructionEn, "Pick one idiom.");

  const stillShown = buildInstructionView({
    instructionEn: null,
    instructionZh: null,
    type: "radio",
    explainsFormat: true,
  });
  assert.equal(stillShown.formatEn, "Choose the correct answer.");
});

test("lines are trimmed and capped at 200 characters", () => {
  assert.deepEqual(parseInstructionField("  Calculate.  "), {
    ok: true,
    value: "Calculate.",
  });
  assert.deepEqual(parseInstructionField("   "), { ok: true, value: null });
  const tooLong = parseInstructionField("字".repeat(201));
  assert.equal(tooLong.ok, false);
  assert.equal(parseInstructionField("字".repeat(200)).ok, true);
});

test("fraction marking is still an exact a/b match in lowest terms", () => {
  const unsimplified = fractionCheck("14", "24");
  assert.equal(unsimplified.kind, "not-simplified");
  if (unsimplified.kind === "not-simplified") {
    assert.equal(unsimplified.canonical, "7/12");
  }
  assert.deepEqual(fractionAnswer("14", "24"), { ok: true, answer: "14/24" });
  assert.equal(fractionAnswer("2 1", "8").ok, false);
  assert.deepEqual(fractionAnswer("21", "8"), { ok: true, answer: "21/8" });
  assert.equal(fractionLineCoversFormat("Answer as a/b in simplest form.", ""), true);
  assert.equal(
    fractionFormatWarning({
      type: "fraction",
      overrideEn: "Just calculate.",
      overrideZh: "",
      explainsFormat: true,
    })?.includes("a/b"),
    true,
  );
});

test("saved answers still restore when the question payload also has instruction lines", () => {
  const answers = savedAnswersFromPayload({
    ok: true,
    questions: [
      {
        id: "q1",
        instruction_en: "Calculate the answer.",
        instruction_zh: "計算答案。",
        instruction_explains_format: false,
        correct_answer: "9",
      },
    ],
    saved_answers: { q1: "4", correct_answer: "secret" },
  });
  assert.deepEqual(answers, { q1: "4" });
});

test("fraction topics preview as fractions and Chinese topics preview as choices", () => {
  assert.equal(defaultPreviewType("Math", "Mixed operations of fractions"), "fraction");
  assert.equal(defaultPreviewType("Math", "Solving equations (I)"), "numeric");
  assert.equal(defaultPreviewType("Chinese", "二、修辭"), "radio");
});

test("the migration resolves lines in the exam function and does not widen grants", () => {
  const sql = readFileSync(
    path.join(repoRoot, "migrations", "migration_033_question_instruction_lines.sql"),
    "utf8",
  );
  const start = sql.search(/create or replace function public\.exam_section_questions/i);
  const end = sql.indexOf("$$;", start);
  const body = sql.slice(start, end);
  assert.equal(body.includes("correct_answer"), false);
  assert.match(body, /'instruction_en', coalesce\(/);
  assert.match(body, /'instruction_zh', coalesce\(/);
  assert.match(body, /'instruction_explains_format', coalesce\(q\.instruction_explains_format, false\)/);
  assert.match(sql, /revoke execute on function public\.exam_section_questions\(jsonb\) from anon/);
  assert.match(sql, /revoke execute on function public\.exam_section_questions\(jsonb\) from public/);
  assert.match(sql, /revoke execute on function public\.exam_section_questions\(jsonb\) from authenticated/);
  assert.match(sql, /grant execute on function public\.exam_section_questions\(jsonb\) to current_user/);
  assert.equal(
    /grant execute on function public\.exam_section_questions\(jsonb\) to anon/i.test(sql),
    false,
  );
  assert.equal(
    /grant execute on function public\.exam_section_questions\(jsonb\) to authenticated/i.test(sql),
    false,
  );
  assert.match(sql, /revoke all on table public\.topic_instruction_lines from anon/);
  assert.match(sql, /revoke all on table public\.topic_instruction_lines from public/);
  assert.equal(/to anon/i.test(sql), false);
  assert.match(
    sql,
    /revoke select \(instruction_en, instruction_zh, instruction_explains_format\)\s+on table public\.questions from anon/,
  );
  assert.match(sql, /enable row level security/);
  assert.match(sql, /using \(is_staff\(\)\)/);
  assert.equal(/create or replace function start_session/i.test(sql), false);
  assert.equal(/create or replace function submit_answer/i.test(sql), false);
  assert.equal(/public\.students/i.test(sql), false);
  assert.equal(sql.includes("032"), true);

  for (const row of TOPIC_DEFAULTS) {
    assert.equal(sql.includes(row.category), true);
    assert.equal(sql.includes(row.en), true);
    assert.equal(sql.includes(row.zh), true);
  }
  const source = readFileSync(
    path.join(repoRoot, "mcq-app", "lib", "questionInstruction.ts"),
    "utf8",
  );
  assert.equal(/\bnominator\b/i.test(source), false);
});

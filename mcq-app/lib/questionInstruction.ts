// Instruction lines shown above a question.
// Topic defaults live in topic_instruction_lines. Per-question overrides live
// on questions. The answer-format lines are constants here, not in the database.
// exam_section_questions resolves override, then topic, per language.
// This file applies the same trim and then adds the format line.

export const INSTRUCTION_MAX = 200;

export const ANSWER_TYPES = ["radio", "numeric", "text", "fraction"] as const;

export type AnswerType = (typeof ANSWER_TYPES)[number];

export type BilingualLine = {
  en: string;
  zh: string;
};

export const ANSWER_FORMAT_LINES: Record<AnswerType, BilingualLine> = {
  radio: {
    en: "Choose the correct answer.",
    zh: "請選出正確答案。",
  },
  numeric: {
    en: "Enter your answer as a number.",
    zh: "請以數字作答。",
  },
  text: {
    en: "Write your answer.",
    zh: "請寫出你的答案。",
  },
  fraction: {
    en: "Calculate the answer and write it as a/b, where a is the numerator (top number) and b is the denominator (bottom number). Give the fraction in its simplest form. If the answer is greater than 1, write it as an improper fraction, for example 21/8.",
    zh: "計算答案，並以 a/b 的形式作答，其中 a 為分子，b 為分母。請寫成最簡分數。如答案大於 1，請寫成假分數，例如 21/8。",
  },
};

export const TOPIC_DEFAULTS: ReadonlyArray<{
  subject: "Math" | "Chinese";
  category: string;
  en: string;
  zh: string;
}> = [
  {
    subject: "Math",
    category: "Mixed operations of numbers",
    en: "Calculate the answer.",
    zh: "計算答案。",
  },
  {
    subject: "Math",
    category: "Mixed operations of fractions",
    en: "Calculate the answer.",
    zh: "計算答案。",
  },
  {
    subject: "Math",
    category: "Mixed operations of decimals",
    en: "Calculate the answer.",
    zh: "計算答案。",
  },
  {
    subject: "Math",
    category: "Solving equations (I)",
    en: "Solve for the unknown.",
    zh: "求未知數的值。",
  },
  {
    subject: "Math",
    category: "Solving equations (II)",
    en: "Solve for the unknown.",
    zh: "求未知數的值。",
  },
  {
    subject: "Math",
    category: "Solving equations (III)",
    en: "Solve for the unknown.",
    zh: "求未知數的值。",
  },
  {
    subject: "Chinese",
    category: "一、成語",
    en: "Choose the idiom that best fills in the blank.",
    zh: "選出最適合填入空格的成語。",
  },
  {
    subject: "Chinese",
    category: "二、修辭",
    en: "Choose the rhetorical device used in the sentence.",
    zh: "選出句子所運用的修辭手法。",
  },
  {
    subject: "Chinese",
    category: "三、文言字詞",
    en: "Choose the correct meaning of the word.",
    zh: "選出該字的正確意思。",
  },
  {
    subject: "Chinese",
    category: "四、區別近義詞",
    en: "Choose the most suitable word to fill in the blank.",
    zh: "選出最適合填入空格的詞語。",
  },
];

export type TopicLine = {
  en: string | null;
  zh: string | null;
};

export type TopicLineLookup = Readonly<Record<string, TopicLine>>;

export type InstructionView = {
  instructionEn: string | null;
  instructionZh: string | null;
  formatEn: string | null;
  formatZh: string | null;
};

// Same edge characters as btrim(..., E' \t\n\r') in the exam function.
export function trimLine(value: string | null | undefined): string {
  return (value ?? "").replace(/^[ \t\n\r]+/, "").replace(/[ \t\n\r]+$/, "");
}

export function trimToNull(value: string | null | undefined): string | null {
  const trimmed = trimLine(value);
  return trimmed ? trimmed : null;
}

export function instructionLength(value: string): number {
  return Array.from(value).length;
}

export function topicLineKey(
  subject: string | null | undefined,
  category: string | null | undefined,
): string {
  return `${trimLine(subject)}\0${trimLine(category)}`;
}

export function isAnswerType(value: string | null | undefined): value is AnswerType {
  return value === "radio" || value === "numeric" || value === "text" || value === "fraction";
}

export function defaultPreviewType(subject: string, category: string): AnswerType {
  if (trimLine(category) === "Mixed operations of fractions") return "fraction";
  if (trimLine(subject) === "Chinese") return "radio";
  return "numeric";
}

export function topicDefault(
  subject: string | null | undefined,
  category: string | null | undefined,
): TopicLine | null {
  const found = TOPIC_DEFAULTS.find(
    (row) => row.subject === trimLine(subject) && row.category === trimLine(category),
  );
  if (!found) return null;
  return { en: found.en, zh: found.zh };
}

export function isMissingInstructionColumn(message: string | undefined): boolean {
  const text = (message ?? "").toLowerCase();
  return (
    text.includes("instruction_en") ||
    text.includes("instruction_zh") ||
    text.includes("instruction_explains_format") ||
    text.includes("topic_instruction_lines")
  );
}

// One language at a time: a custom English line does not replace the Chinese line.
export function resolveInstructionLine(
  override: string | null | undefined,
  topic: string | null | undefined,
): string | null {
  return trimToNull(override) ?? trimToNull(topic);
}

export function resolveInstructionPair(
  overrideEn: string | null | undefined,
  overrideZh: string | null | undefined,
  topic: TopicLine | null | undefined,
): { en: string | null; zh: string | null } {
  return {
    en: resolveInstructionLine(overrideEn, topic?.en),
    zh: resolveInstructionLine(overrideZh, topic?.zh),
  };
}

export function parseInstructionField(
  value: string,
): { ok: true; value: string | null } | { ok: false; error: string } {
  const trimmed = trimToNull(value);
  if (!trimmed) return { ok: true, value: null };
  if (instructionLength(trimmed) > INSTRUCTION_MAX) {
    return {
      ok: false,
      error: "Each line can be at most 200 characters. 每行最多 200 字。",
    };
  }
  return { ok: true, value: trimmed };
}

function lineStem(value: string): string {
  return value.replace(/[.。]+\s*$/u, "").trim();
}

// Drop the topic sentence when the format line already begins with those words.
function mergedAway(instruction: string | null, format: string | null): boolean {
  if (!instruction || !format) return false;
  const stem = lineStem(instruction);
  if (!stem) return false;
  return format.startsWith(stem);
}

export function buildInstructionView(input: {
  instructionEn?: string | null;
  instructionZh?: string | null;
  type?: string | null;
  explainsFormat?: boolean | null;
}): InstructionView {
  const instructionEn = trimToNull(input.instructionEn);
  const instructionZh = trimToNull(input.instructionZh);
  const type = isAnswerType(input.type) ? input.type : null;
  const hasInstruction = instructionEn !== null || instructionZh !== null;
  const suppressFormat =
    type !== "fraction" && input.explainsFormat === true && hasInstruction;
  const format = type && !suppressFormat ? ANSWER_FORMAT_LINES[type] : null;

  return {
    instructionEn: mergedAway(instructionEn, format?.en ?? null) ? null : instructionEn,
    instructionZh: mergedAway(instructionZh, format?.zh ?? null) ? null : instructionZh,
    formatEn: format?.en ?? null,
    formatZh: format?.zh ?? null,
  };
}

export function instructionViewIsEmpty(view: InstructionView): boolean {
  return !view.instructionEn && !view.instructionZh && !view.formatEn && !view.formatZh;
}

// The teacher's own fraction line counts as explaining the format when it
// names a/b and simplest form. The student still sees the fraction format line.
export function fractionLineCoversFormat(en: string, zh: string): boolean {
  const text = `${en}\n${zh}`;
  const hasForm = /a\s*[/／]\s*b/i.test(text);
  const hasSimple = /simplest|lowest terms|最簡/.test(text);
  return hasForm && hasSimple;
}

export function fractionFormatWarning(input: {
  type: string | null | undefined;
  overrideEn: string;
  overrideZh: string;
  explainsFormat: boolean;
}): string | null {
  if (input.type !== "fraction" || !input.explainsFormat) return null;
  const en = trimLine(input.overrideEn);
  const zh = trimLine(input.overrideZh);
  if (!en && !zh) return null;
  if (fractionLineCoversFormat(en, zh)) return null;
  return "This line does not mention a/b in simplest form. Students still see the fraction format line. 這段說明未寫明以 a/b 最簡分數作答。學生仍會看到分數格式說明。";
}

export function sortTopicRows<T extends { subject: string; category: string }>(rows: T[]): T[] {
  const order = new Map(
    TOPIC_DEFAULTS.map((row, index) => [`${row.subject}\0${row.category}`, index]),
  );
  return [...rows].sort((a, b) => {
    if (a.subject !== b.subject) return a.subject === "Math" ? -1 : 1;
    const ai = order.get(`${a.subject}\0${a.category}`);
    const bi = order.get(`${b.subject}\0${b.category}`);
    if (ai !== undefined && bi !== undefined) return ai - bi;
    if (ai !== undefined) return -1;
    if (bi !== undefined) return 1;
    return a.category.localeCompare(b.category, "zh");
  });
}

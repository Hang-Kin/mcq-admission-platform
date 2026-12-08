export type SessionQuestion = {
  id: string;
  question_text: string;
  type: string;
  options: unknown;
  category: string;
  // From the start_session payload. A blank subject still uses the legacy
  // Math/math category inside MathText. question_text stays as stored.
  subject?: string | null;
  question_set: string;
  image_url?: string | null;
  // Resolved by exam_section_questions: question override, otherwise the topic line.
  instruction_en?: string | null;
  instruction_zh?: string | null;
  instruction_explains_format?: boolean | null;
};

export function isLastQuestion(index: number, total: number) {
  return total > 0 && index === total - 1;
}

export function isBlankAnswer(value: string | undefined) {
  return value === undefined || value.trim() === "";
}

export function unansweredCount(
  questions: readonly { id: string }[],
  answers: Readonly<Record<string, string>>,
) {
  let count = 0;
  for (const question of questions) {
    if (isBlankAnswer(answers[question.id])) count += 1;
  }
  return count;
}

/** Math and Chinese sections remind before a finish that still has blanks. */
export function isMathOrChineseSection(
  section: { label: string } | null,
  questions: readonly { subject?: string | null }[],
): boolean {
  if (!section) return false;
  const label = section.label.trim();
  if (label === "Math" || label === "Chinese") return true;

  let found: "Math" | "Chinese" | null = null;
  for (const question of questions) {
    const subject = question.subject?.trim() ?? "";
    if (!subject) continue;
    if (subject !== "Math" && subject !== "Chinese") return false;
    if (found && found !== subject) return false;
    found = subject;
  }
  return found !== null;
}

export function canFinishSection(
  index: number,
  total: number,
  hasSection: boolean,
) {
  return hasSection && isLastQuestion(index, total);
}

export function canSubmitExam(
  index: number,
  total: number,
  hasSection: boolean,
) {
  return !hasSection && isLastQuestion(index, total);
}

/** Admin mode: Pre S1 admission or Transfer student. */

export const EXAM_MODE_COOKIE = "exam-mode";

export const YEAR_LEVELS = ["Pre S1", "S1", "S2", "S3", "S4", "S5", "S6"] as const;

export type YearLevel = (typeof YEAR_LEVELS)[number];

export type ExamMode = "pre-s1" | "transfer";

export const PRE_S1_LEVEL: YearLevel = "Pre S1";

export const TRANSFER_LEVELS = YEAR_LEVELS.filter((level) => level !== PRE_S1_LEVEL);

const LEVEL_SET = new Set<string>(YEAR_LEVELS);

export function parseExamMode(value: string | null | undefined): ExamMode {
  return value === "transfer" ? "transfer" : "pre-s1";
}

/** Cookie for this browser. The student list and sitting list are rendered on the server, so the choice has to travel with the request. */
export function examModeCookie(mode: ExamMode): string {
  return `${EXAM_MODE_COOKIE}=${mode}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

export function isYearLevel(value: string | null | undefined): value is YearLevel {
  return typeof value === "string" && LEVEL_SET.has(value);
}

export function normalizeYearLevel(value: string | null | undefined): YearLevel {
  return isYearLevel(value) ? value : PRE_S1_LEVEL;
}

export function defaultCopies(mode: ExamMode): number {
  return mode === "transfer" ? 6 : 1;
}

export function defaultStartNewColumn(mode: ExamMode): boolean {
  return mode === "transfer";
}

export function levelsForMode(mode: ExamMode): readonly YearLevel[] {
  return mode === "transfer" ? TRANSFER_LEVELS : [PRE_S1_LEVEL];
}

/**
 * Before the level column exists, Pre S1 still shows every student.
 * Transfer shows nobody until the column is there to tell them apart.
 */
export function studentInMode(
  level: string | null | undefined,
  mode: ExamMode,
  levelReady: boolean,
): boolean {
  if (!levelReady) return mode === "pre-s1";
  const year = normalizeYearLevel(level);
  if (mode === "pre-s1") return year === PRE_S1_LEVEL;
  return year !== PRE_S1_LEVEL;
}

/**
 * Before the exam mode column exists, Pre S1 still shows every exam.
 * Transfer shows nobody until exams can be tagged.
 */
export function examInMode(
  stored: string | null | undefined,
  mode: ExamMode,
  modeReady: boolean,
): boolean {
  if (!modeReady) return mode === "pre-s1";
  return (stored === "transfer" ? "transfer" : "pre-s1") === mode;
}

export function examModeValue(mode: ExamMode): "pre-s1" | "transfer" {
  return mode === "transfer" ? "transfer" : "pre-s1";
}

export const TRANSFER_EXAM_REFUSED =
  "Transfer mode does not create exams. It only keeps student profiles and prints labels.";

/** Transfer mode never writes exams.mode. Pre S1 keeps the existing pre-s1 value. */
export function examInsertMode(mode: ExamMode): "pre-s1" | { error: string } {
  if (mode === "transfer") return { error: TRANSFER_EXAM_REFUSED };
  return "pre-s1";
}

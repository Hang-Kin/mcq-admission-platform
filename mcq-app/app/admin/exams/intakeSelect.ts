import { formatIntakeLabel } from "../students/intakeLabel";

import type { InstanceStatus } from "./qrTypes";

/** YYYY-MM, or null when the value cannot be an intake option. */
export function canonicalIntake(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return formatIntakeLabel(trimmed) ? trimmed : null;
}

export function intakesFromStudents(students: readonly { intake: string | null }[]): string[] {
  const values = new Set<string>();
  for (const student of students) {
    const intake = canonicalIntake(student.intake);
    if (intake) values.add(intake);
  }
  return [...values].sort((a, b) => b.localeCompare(a));
}

/**
 * The menu must show a value that is one of `intakes`.
 * A pick left over from an earlier roster is not in the list, and a browser
 * can report the visible label ("2026 December Entry") instead of YYYY-MM.
 * Either one would filter the roster down to nobody.
 */
export function chosenIntake(intakes: readonly string[], picked: string | null): string {
  if (picked) {
    const trimmed = picked.trim();
    if (intakes.includes(trimmed)) return trimmed;
    const byLabel = intakes.find((intake) => formatIntakeLabel(intake) === trimmed);
    if (byLabel) return byLabel;
  }
  return intakes[0] ?? "";
}

export function studentsInIntake<T extends { intake: string | null }>(
  students: readonly T[],
  intake: string,
): T[] {
  if (!intake) return [...students];
  return students.filter((student) => canonicalIntake(student.intake) === intake);
}

export function isPendingStudent(status: InstanceStatus): boolean {
  return status === "none" || status === "pending";
}

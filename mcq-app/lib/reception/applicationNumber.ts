import { APPLICATION_NUMBER_RE } from "@/app/admin/students/intakeLabel";

/**
 * Keep 提交編號 as text. Leading zeros stay when the cell was already text.
 * A numeric cell loses those zeros in Excel, so pad back to 4 digits.
 */
export function normalizeApplicationNumber(
  raw: string,
  parsedAsNumber: boolean,
): string {
  const trimmed = raw.trim();
  if (parsedAsNumber && /^[0-9]+$/.test(trimmed) && trimmed.length > 0 && trimmed.length <= 4) {
    return trimmed.padStart(4, "0");
  }
  return trimmed;
}

export function isApplicationNumber(value: string): boolean {
  return APPLICATION_NUMBER_RE.test(value);
}

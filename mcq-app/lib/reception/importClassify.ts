import { isApplicationNumber, normalizeApplicationNumber } from "./applicationNumber";
import { normalizeReferenceNo } from "./referenceNo";

export const REFERENCE_HEADER = "參考編號";
export const APPLICATION_HEADER = "提交編號";
export const ENGLISH_HEADER = "English Name";
export const CHINESE_HEADER = "Chinese Name";
export const MAX_RECEPTION_IMPORT_ROWS = 5000;

export type ReceptionInputRow = {
  line: number;
  referenceNo: string;
  applicationNumber: string;
  englishName: string;
  chineseName: string;
  applicationNumberNumeric: boolean;
};

export type ExistingReceptionStudent = {
  id: string;
  applicationNumber: string;
  name: string;
  chineseName: string;
  intake: string;
  level: string;
  referenceNo: string | null;
};

export type ReceptionProblem =
  | "blank"
  | "bad_reference"
  | "bad_application"
  | "duplicate_reference_in_file"
  | "duplicate_application_in_file"
  | "not_found"
  | "ambiguous_application"
  | "reference_taken";

export type ReceptionOutcome = "update" | "error";

export type ClassifiedReceptionRow = {
  line: number;
  referenceNo: string;
  applicationNumber: string;
  englishName: string;
  chineseName: string;
  studentId: string | null;
  intake: string;
  level: string;
  problems: ReceptionProblem[];
  outcome: ReceptionOutcome;
};

export type ReceptionPreviewCounts = {
  valid: number;
  duplicates: number;
  invalid: number;
  conflicts: number;
};

export const RECEPTION_PROBLEM_LABEL: Record<ReceptionProblem, string> = {
  blank: "Blank field",
  bad_reference: "參考編號 must be 2 letters and 4 digits",
  bad_application: "提交編號 must be 4 digits",
  duplicate_reference_in_file: "Duplicate 參考編號 in the file",
  duplicate_application_in_file: "Duplicate 提交編號 in the file",
  not_found: "No student has this 提交編號",
  ambiguous_application:
    "This 提交編號 matches more than one student. The unique key is intake, level, and 提交編號, so the row was not guessed.",
  reference_taken: "This 參考編號 already belongs to a different student",
};

export function cleanHeader(value: string): string {
  return value.replace(/^\uFEFF/, "").trim();
}

export function mapReceptionHeaders(
  headers: string[],
):
  | {
      ok: true;
      referenceIndex: number;
      applicationIndex: number;
      englishIndex: number;
      chineseIndex: number;
    }
  | { ok: false; error: string } {
  const cleaned = headers.map(cleanHeader);
  const referenceIndex = cleaned.indexOf(REFERENCE_HEADER);
  const applicationIndex = cleaned.indexOf(APPLICATION_HEADER);
  const englishIndex = cleaned.indexOf(ENGLISH_HEADER);
  const chineseIndex = cleaned.indexOf(CHINESE_HEADER);
  const missing: string[] = [];
  if (referenceIndex < 0) missing.push(REFERENCE_HEADER);
  if (applicationIndex < 0) missing.push(APPLICATION_HEADER);
  if (englishIndex < 0) missing.push(ENGLISH_HEADER);
  if (chineseIndex < 0) missing.push(CHINESE_HEADER);
  if (missing.length > 0) {
    return {
      ok: false,
      error: `The file needs columns named ${missing.join(", ")}. Columns are matched by header name, not position.`,
    };
  }
  return { ok: true, referenceIndex, applicationIndex, englishIndex, chineseIndex };
}

export function mapReceptionSheet(
  header: string[],
  rows: Array<{ line: number; cells: string[]; numeric: boolean[] }>,
): { ok: true; rows: ReceptionInputRow[] } | { ok: false; error: string } {
  const mapped = mapReceptionHeaders(header);
  if (!mapped.ok) return mapped;

  const parsed: ReceptionInputRow[] = [];
  for (const row of rows) {
    const referenceNo = row.cells[mapped.referenceIndex] ?? "";
    const applicationNumber = row.cells[mapped.applicationIndex] ?? "";
    const englishName = row.cells[mapped.englishIndex] ?? "";
    const chineseName = row.cells[mapped.chineseIndex] ?? "";
    if (
      referenceNo.trim() === "" &&
      applicationNumber.trim() === "" &&
      englishName.trim() === "" &&
      chineseName.trim() === ""
    ) {
      continue;
    }
    parsed.push({
      line: row.line,
      referenceNo,
      applicationNumber,
      englishName,
      chineseName,
      applicationNumberNumeric: row.numeric[mapped.applicationIndex] === true,
    });
  }

  if (parsed.length === 0) return { ok: false, error: "The file has no students." };
  if (parsed.length > MAX_RECEPTION_IMPORT_ROWS) {
    return { ok: false, error: `Import ${MAX_RECEPTION_IMPORT_ROWS} students or fewer at a time.` };
  }
  return { ok: true, rows: parsed };
}

function studentsByApplication(
  existing: ExistingReceptionStudent[],
): Map<string, ExistingReceptionStudent[]> {
  const map = new Map<string, ExistingReceptionStudent[]>();
  for (const student of existing) {
    const key = student.applicationNumber.trim();
    if (!isApplicationNumber(key)) continue;
    const list = map.get(key) ?? [];
    list.push(student);
    map.set(key, list);
  }
  return map;
}

function ownerOfReference(
  existing: ExistingReceptionStudent[],
): Map<string, ExistingReceptionStudent> {
  const map = new Map<string, ExistingReceptionStudent>();
  for (const student of existing) {
    const code = student.referenceNo ? normalizeReferenceNo(student.referenceNo) : null;
    if (code) map.set(code, student);
  }
  return map;
}

export function classifyReceptionRows(
  rows: ReceptionInputRow[],
  existing: ExistingReceptionStudent[],
): ClassifiedReceptionRow[] {
  const prepared = rows.map((row) => {
    const applicationNumber = normalizeApplicationNumber(
      row.applicationNumber,
      row.applicationNumberNumeric,
    );
    const referenceNo = row.referenceNo.trim().toUpperCase();
    return {
      line: row.line,
      referenceNo,
      applicationNumber,
      englishName: row.englishName.trim(),
      chineseName: row.chineseName.trim(),
    };
  });

  const referenceCounts = new Map<string, number>();
  const applicationCounts = new Map<string, number>();
  for (const row of prepared) {
    if (normalizeReferenceNo(row.referenceNo)) {
      referenceCounts.set(row.referenceNo, (referenceCounts.get(row.referenceNo) ?? 0) + 1);
    }
    if (isApplicationNumber(row.applicationNumber)) {
      applicationCounts.set(
        row.applicationNumber,
        (applicationCounts.get(row.applicationNumber) ?? 0) + 1,
      );
    }
  }

  const byApplication = studentsByApplication(existing);
  const byReference = ownerOfReference(existing);

  return prepared.map((row) => {
    const problems: ReceptionProblem[] = [];
    if (row.englishName === "" || row.referenceNo === "" || row.applicationNumber === "") {
      problems.push("blank");
    }
    if (row.referenceNo !== "" && !normalizeReferenceNo(row.referenceNo)) {
      problems.push("bad_reference");
    }
    if (row.applicationNumber !== "" && !isApplicationNumber(row.applicationNumber)) {
      problems.push("bad_application");
    }
    if (normalizeReferenceNo(row.referenceNo) && (referenceCounts.get(row.referenceNo) ?? 0) > 1) {
      problems.push("duplicate_reference_in_file");
    }
    if (
      isApplicationNumber(row.applicationNumber) &&
      (applicationCounts.get(row.applicationNumber) ?? 0) > 1
    ) {
      problems.push("duplicate_application_in_file");
    }

    const matches = isApplicationNumber(row.applicationNumber)
      ? (byApplication.get(row.applicationNumber) ?? [])
      : [];
    let studentId: string | null = null;
    let intake = "";
    let level = "";

    if (problems.length === 0) {
      if (matches.length === 0) problems.push("not_found");
      else if (matches.length > 1) problems.push("ambiguous_application");
      else {
        const student = matches[0]!;
        studentId = student.id;
        intake = student.intake;
        level = student.level;
        const owner = byReference.get(row.referenceNo);
        if (owner && owner.id !== student.id) problems.push("reference_taken");
      }
    }

    return {
      ...row,
      studentId,
      intake,
      level,
      problems,
      outcome: problems.length === 0 && studentId ? "update" : "error",
    };
  });
}

export function tallyReceptionPreview(rows: ClassifiedReceptionRow[]): ReceptionPreviewCounts {
  const counts: ReceptionPreviewCounts = { valid: 0, duplicates: 0, invalid: 0, conflicts: 0 };
  for (const row of rows) {
    if (row.outcome === "update") {
      counts.valid += 1;
      continue;
    }
    if (
      row.problems.includes("duplicate_reference_in_file") ||
      row.problems.includes("duplicate_application_in_file")
    ) {
      counts.duplicates += 1;
      continue;
    }
    if (
      row.problems.includes("not_found") ||
      row.problems.includes("ambiguous_application") ||
      row.problems.includes("reference_taken")
    ) {
      counts.conflicts += 1;
      continue;
    }
    counts.invalid += 1;
  }
  return counts;
}

export function formatReceptionSummary(input: {
  updated: number;
  skipped: number;
}): string {
  const skipWord = input.skipped === 1 ? "row" : "rows";
  return `${input.updated} updated, ${input.skipped} ${skipWord} skipped`;
}

export function rowsToUpdate(
  rows: ClassifiedReceptionRow[],
): Array<{
  studentId: string;
  referenceNo: string;
  englishName: string;
  chineseName: string;
}> {
  return rows.flatMap((row) =>
    row.outcome === "update" && row.studentId
      ? [
          {
            studentId: row.studentId,
            referenceNo: row.referenceNo,
            englishName: row.englishName,
            chineseName: row.chineseName,
          },
        ]
      : [],
  );
}

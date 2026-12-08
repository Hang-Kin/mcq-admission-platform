"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";

import {
  classifyRosterRows,
  formatImportSummary,
  MAX_IMPORT_ROWS,
  normalizeImportRows,
  rowsToInsert,
  tallyRoster,
} from "./importRoster";
import {
  classifyTransferRows,
  formatTransferSummary,
  normalizeTransferImportRows,
  transferRowsToInsert,
  transferStats,
  type ExistingTransferStudent,
} from "./importTransfer";
import { INTAKE_RE } from "./intakeLabel";
import { manualStudentInsert, parseManualStudent } from "./manualStudent";
import { INTAKE_WAITING_WRITE, isMissingSchema, LEVEL_WAITING_READ, LEVEL_WAITING_WRITE } from "./schemaError";
import { isYearLevel, PRE_S1_LEVEL, type YearLevel } from "@/app/admin/examMode";

export type CreateStudentResult = { error?: string } | void;

export type ImportStudentsResult = { summary?: string; error?: string };

function writeError(error: { code?: string; message?: string }): string {
  if (isMissingSchema(error)) return LEVEL_WAITING_WRITE;
  if (error.code === "23505") return "That 提交編號 is already in this intake at this year level.";
  if (error.code === "23514") return "提交編號 must be 4 digits.";
  return "Could not add this student. You may not have permission.";
}

async function insertStudentRows(
  supabase: Awaited<ReturnType<typeof createClient>>,
  rows: Array<ReturnType<typeof manualStudentInsert>>,
): Promise<{ error?: string; added: number }> {
  if (rows.length === 0) return { added: 0 };
  const first = await supabase.from("students").insert(rows);
  if (!first.error) return { added: rows.length };
  if (!isMissingSchema(first.error)) {
    if (first.error.code === "23505" && rows.length > 1) {
      let added = 0;
      for (const row of rows) {
        const result = await insertStudentRows(supabase, [row]);
        if (result.error && result.error !== "That 提交編號 is already in this intake at this year level.") {
          return { error: result.error, added };
        }
        if (!result.error) added += result.added;
      }
      return { added };
    }
    return { error: writeError(first.error), added: 0 };
  }
  if (rows.some((row) => row.level !== PRE_S1_LEVEL)) {
    return { error: LEVEL_WAITING_WRITE, added: 0 };
  }
  const stripped = rows.map((row) => ({
    name: row.name,
    chinese_name: row.chinese_name,
    application_number: row.application_number,
    intake: row.intake,
  }));
  const second = await supabase.from("students").insert(stripped);
  if (!second.error) return { added: rows.length };
  if (second.error.code === "23505" && stripped.length > 1) {
    let added = 0;
    for (const row of stripped) {
      const result = await supabase.from("students").insert(row);
      if (!result.error) added += 1;
      else if (result.error.code !== "23505") return { error: writeError(result.error), added };
    }
    return { added };
  }
  return { error: writeError(second.error), added: 0 };
}

export async function createStudent(formData: FormData): Promise<CreateStudentResult> {
  const parsed = parseManualStudent(formData);
  if ("error" in parsed) return { error: parsed.error };

  const supabase = await createClient();
  const inserted = await insertStudentRows(supabase, [manualStudentInsert(parsed)]);
  if (inserted.error) return { error: inserted.error };
  revalidatePath("/admin/students");
  revalidatePath("/admin/schedule");
}

export async function listIntakeNumbers(
  intake: string,
  level?: string,
): Promise<{ numbers?: string[]; error?: string }> {
  if (!INTAKE_RE.test(intake)) {
    return { error: "Choose an intake." };
  }

  const supabase = await createClient();
  const yearLevel = isYearLevel(level) ? level : null;
  if (yearLevel) {
    const scoped = await supabase
      .from("students")
      .select("application_number")
      .eq("intake", intake)
      .eq("level", yearLevel);
    if (!scoped.error) {
      return { numbers: numbersFrom(scoped.data) };
    }
    if (!isMissingSchema(scoped.error)) return { error: "Could not check this intake." };
  }

  const { data, error } = await supabase
    .from("students")
    .select("application_number")
    .eq("intake", intake);
  if (error) {
    if (isMissingSchema(error)) return { error: INTAKE_WAITING_WRITE };
    return { error: "Could not check this intake." };
  }
  return { numbers: numbersFrom(data) };
}

function numbersFrom(data: Array<{ application_number?: unknown }> | null): string[] {
  return (data ?? []).flatMap((row) =>
    typeof row.application_number === "string" ? [row.application_number] : [],
  );
}

export async function listTransferIntake(
  intake: string,
): Promise<{ students?: ExistingTransferStudent[]; error?: string }> {
  if (!INTAKE_RE.test(intake)) return { error: "Choose an intake." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("students")
    .select("application_number, level")
    .eq("intake", intake);
  if (error) {
    if (isMissingSchema(error)) return { error: LEVEL_WAITING_READ };
    return { error: "Could not check this intake." };
  }
  const students = (data ?? []).flatMap((row) => {
    const record = row as { application_number?: unknown; level?: unknown };
    const applicationNumber =
      typeof record.application_number === "string" ? record.application_number.trim() : "";
    const level = typeof record.level === "string" ? record.level.trim() : "";
    return applicationNumber ? [{ applicationNumber, level }] : [];
  });
  return { students };
}

async function importTransferStudents(input: {
  intake: string;
  rows: Array<{
    line?: unknown;
    applicationNumber?: unknown;
    name?: unknown;
    chineseName?: unknown;
    level?: unknown;
    applicationNumberNumeric?: unknown;
  }>;
}): Promise<ImportStudentsResult> {
  const intake = INTAKE_RE.test(input.intake) ? input.intake : null;
  if (!intake) return { error: "Choose an intake." };
  if (!Array.isArray(input.rows) || input.rows.length === 0) {
    return { error: "The file has no students." };
  }
  if (input.rows.length > MAX_IMPORT_ROWS) {
    return { error: `Import ${MAX_IMPORT_ROWS} students or fewer at a time.` };
  }

  const normalized = normalizeTransferImportRows(input.rows);
  if (normalized.rows.length === 0) {
    if (normalized.invalid === 0) return { error: "The file has no students." };
    return { summary: formatTransferSummary(transferStats([], normalized.invalid), "saved") };
  }

  const supabase = await createClient();
  const listed = await listTransferIntake(intake);
  if (listed.error) return { error: listed.error };
  const classified = classifyTransferRows(normalized.rows, listed.students ?? []);
  const toInsert = transferRowsToInsert(classified, intake);
  let added = 0;
  if (toInsert.length > 0) {
    const inserted = await insertStudentRows(supabase, toInsert);
    if (inserted.error) return { error: inserted.error };
    added = inserted.added;
  }

  const stats = transferStats(classified, normalized.invalid);
  const planned = stats.added;
  stats.added = added;
  stats.already += Math.max(0, planned - added);
  revalidatePath("/admin/students");
  revalidatePath("/admin/students/labels");
  revalidatePath("/admin/schedule");
  return { summary: formatTransferSummary(stats, "saved") };
}

export async function importStudents(input: {
  intake: string;
  level?: string;
  mode?: "pre-s1" | "transfer";
  rows: Array<{
    applicationNumber: unknown;
    name: unknown;
    chineseName?: unknown;
    level?: unknown;
    line?: unknown;
    applicationNumberNumeric?: unknown;
  }>;
}): Promise<ImportStudentsResult> {
  if (input.mode === "transfer") return importTransferStudents(input);
  const intake = INTAKE_RE.test(input.intake) ? input.intake : null;
  if (!intake) return { error: "Choose an intake." };
  const level: YearLevel = isYearLevel(input.level) ? input.level : PRE_S1_LEVEL;
  if (input.level != null && input.level !== "" && !isYearLevel(input.level)) {
    return { error: "Choose a year level." };
  }
  if (!Array.isArray(input.rows) || input.rows.length === 0) {
    return { error: "The file has no students." };
  }
  if (input.rows.length > MAX_IMPORT_ROWS) {
    return { error: `Import ${MAX_IMPORT_ROWS} students or fewer at a time.` };
  }

  const normalized = normalizeImportRows(input.rows);
  const invalidCount = normalized.filter((row) => "invalid" in row).length;
  const valid = normalized.flatMap((row) => ("invalid" in row ? [] : [row]));
  const supabase = await createClient();
  const listed = await listIntakeNumbers(intake, level);
  if (listed.error) return { error: listed.error };
  const existing = new Set(listed.numbers ?? []);
  const classified = classifyRosterRows(
    valid.map((row, index) => ({
      line: index + 2,
      applicationNumber: row.applicationNumber,
      name: row.name,
      chineseName: row.chineseName,
    })),
    existing,
  );
  const toInsert = rowsToInsert(classified);
  let added = 0;

  if (toInsert.length > 0) {
    const payload = toInsert.map((row) => ({
      name: row.name,
      chinese_name: row.chineseName.length > 0 ? row.chineseName : null,
      application_number: row.applicationNumber,
      intake,
      level,
    }));
    const inserted = await insertStudentRows(supabase, payload);
    if (inserted.error) return { error: inserted.error };
    added = inserted.added;
  }

  const tally = tallyRoster(classified, invalidCount);
  tally.added = added;
  tally.alreadyThere += Math.max(0, toInsert.length - added);
  revalidatePath("/admin/students");
  revalidatePath("/admin/schedule");
  return { summary: formatImportSummary(tally) };
}

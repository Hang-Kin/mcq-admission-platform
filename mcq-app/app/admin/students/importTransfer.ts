import type { YearLevel } from "@/app/admin/examMode";
import { TRANSFER_LEVELS } from "@/app/admin/examMode";

import { APPLICATION_NUMBER_RE } from "./intakeLabel";
import { MAX_IMPORT_ROWS } from "./importRoster";

/**
 * Transfer import reads the official 4-column workbook.
 * Pre S1 keeps mapRosterSheet / classifyRosterRows and does not call this file.
 *
 * A 4-digit number used at two levels is allowed by the unique key
 * (intake, level, application_number). It is a warning when it happens
 * inside the file or against a student already saved in the same intake.
 */

export type TransferInputRow = {
  line: number;
  applicationNumber: string;
  name: string;
  chineseName: string;
  level: string;
  applicationNumberNumeric: boolean;
};

export type TransferNote = {
  tone: "error" | "warning" | "already";
  id:
    | "students.page.transferBlank"
    | "students.page.transferDigits"
    | "students.page.transferLevel"
    | "students.page.transferDuplicate"
    | "students.page.transferAlready"
    | "students.page.transferPadded"
    | "students.page.transferOtherFile"
    | "students.page.transferOtherSaved";
  values: Record<string, string | number>;
};

export type ClassifiedTransferRow = {
  line: number;
  applicationNumber: string;
  name: string;
  chineseName: string;
  level: string;
  notes: TransferNote[];
  outcome: "add" | "already" | "error";
};

export type ExistingTransferStudent = {
  applicationNumber: string;
  level: string;
};

export type TransferInsertRow = {
  name: string;
  chinese_name: string | null;
  application_number: string;
  intake: string;
  level: YearLevel;
};

export type TransferStats = {
  read: number;
  valid: number;
  warnings: number;
  errors: number;
  added: number;
  already: number;
  s1: number;
  s2: number;
  s3: number;
  s4: number;
  s5: number;
  s6: number;
};

const LEVEL_ORDER = ["S1", "S2", "S3", "S4", "S5", "S6", "Pre S1"];

const LEVEL_STAT: Record<string, keyof Pick<TransferStats, "s1" | "s2" | "s3" | "s4" | "s5" | "s6">> = {
  S1: "s1",
  S2: "s2",
  S3: "s3",
  S4: "s4",
  S5: "s5",
  S6: "s6",
};

export function normalizeTransferHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .normalize("NFKC")
    .replace(/[\r\n\t ]+/g, " ")
    .trim()
    .toLowerCase();
}

export function displayTransferHeader(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .replace(/[\r\n\t\u3000 ]+/g, " ")
    .replace(/\.+\s+/g, " ")
    .trim();
}

export function transferHeaderError(missing: string[], found: string[]): string {
  const foundText = found.length > 0 ? found.map((header) => `「${header}」`).join(" ") : "(none)";
  return `The file needs the columns 提交編號, 組別 and 英文姓名. Missing: ${missing.join(", ")}. Headers found: ${foundText}. 中文姓名 is optional.`;
}

function isTransferLevel(value: string): value is YearLevel {
  return (TRANSFER_LEVELS as readonly string[]).includes(value);
}

function compareLevel(a: string, b: string): number {
  const ai = LEVEL_ORDER.indexOf(a);
  const bi = LEVEL_ORDER.indexOf(b);
  return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi) || a.localeCompare(b);
}

export function mapTransferHeaders(
  headers: string[],
):
  | { ok: true; codeIndex: number; levelIndex: number; nameIndex: number; chineseNameIndex: number | null }
  | { ok: false; error: string } {
  const normalized = headers.map(normalizeTransferHeader);
  const used = new Set<number>();
  const claim = (index: number) => {
    if (index >= 0) used.add(index);
    return index;
  };
  const findExact = (target: string) =>
    claim(normalized.findIndex((header, index) => !used.has(index) && header === target));
  const findContains = (token: string) =>
    claim(normalized.findIndex((header, index) => !used.has(index) && token !== "" && header.includes(token)));

  const codeIndex = findExact("提交編號");
  const levelIndex = findExact("組別");
  let nameIndex = findContains("英文姓名");
  if (nameIndex < 0) nameIndex = findExact("english name");
  if (nameIndex < 0) nameIndex = findExact("full english name");
  let chineseNameIndex = findContains("中文姓名");
  if (chineseNameIndex < 0) chineseNameIndex = findExact("chinese name");

  const missing: string[] = [];
  if (codeIndex < 0) missing.push("提交編號");
  if (levelIndex < 0) missing.push("組別");
  if (nameIndex < 0) missing.push("英文姓名");
  if (missing.length > 0) {
    const found = headers.map(displayTransferHeader).filter((header) => header !== "");
    return { ok: false, error: transferHeaderError(missing, found) };
  }
  return {
    ok: true,
    codeIndex,
    levelIndex,
    nameIndex,
    chineseNameIndex: chineseNameIndex >= 0 ? chineseNameIndex : null,
  };
}

export function mapTransferSheet(
  header: string[],
  rows: Array<{ line: number; cells: string[]; numeric?: boolean[] }>,
):
  | { ok: true; rows: TransferInputRow[] }
  | { ok: false; error: string } {
  const mapped = mapTransferHeaders(header);
  if (!mapped.ok) return mapped;

  const roster: TransferInputRow[] = [];
  for (const row of rows) {
    const applicationNumber = row.cells[mapped.codeIndex] ?? "";
    const level = row.cells[mapped.levelIndex] ?? "";
    const name = row.cells[mapped.nameIndex] ?? "";
    const chineseName =
      mapped.chineseNameIndex == null ? "" : (row.cells[mapped.chineseNameIndex] ?? "");
    if (
      applicationNumber.trim() === "" &&
      level.trim() === "" &&
      name.trim() === "" &&
      chineseName.trim() === ""
    ) {
      continue;
    }
    roster.push({
      line: row.line,
      applicationNumber,
      name,
      chineseName,
      level,
      applicationNumberNumeric: row.numeric?.[mapped.codeIndex] === true,
    });
  }

  if (roster.length === 0) return { ok: false, error: "The file has no students." };
  if (roster.length > MAX_IMPORT_ROWS) {
    return { ok: false, error: `Import ${MAX_IMPORT_ROWS} students or fewer at a time.` };
  }
  return { ok: true, rows: roster };
}

function cleanEnglishName(value: string): string {
  return value.trim().replace(/[ \t\r\n]+/g, " ").trim();
}

type PreparedTransferRow = {
  line: number;
  number: string;
  paddedFrom: string | null;
  numberError: "blank" | "digits" | null;
  name: string;
  chineseName: string;
  level: string;
  savedLevel: YearLevel | null;
};

function prepareTransferRow(row: TransferInputRow): PreparedTransferRow | null {
  const rawNumber = row.applicationNumber.trim();
  const rawLevel = row.level.trim();
  const rawName = row.name.trim();
  const chineseName = row.chineseName.trim();
  if (rawNumber === "" && rawLevel === "" && rawName === "" && chineseName === "") return null;

  let number = rawNumber;
  let paddedFrom: string | null = null;
  let numberError: "blank" | "digits" | null = null;
  if (rawNumber === "") numberError = "blank";
  else if (row.applicationNumberNumeric && /^[0-9]{1,3}$/.test(rawNumber)) {
    number = rawNumber.padStart(4, "0");
    paddedFrom = rawNumber;
  } else if (!APPLICATION_NUMBER_RE.test(rawNumber)) numberError = "digits";

  const upper = rawLevel.toUpperCase();
  const savedLevel = isTransferLevel(upper) ? upper : null;
  return {
    line: row.line,
    number,
    paddedFrom,
    numberError,
    name: cleanEnglishName(row.name),
    chineseName,
    level: savedLevel ?? rawLevel,
    savedLevel,
  };
}

function indexExisting(existing: readonly ExistingTransferStudent[]): Map<string, string[]> {
  const grouped = new Map<string, Set<string>>();
  for (const student of existing) {
    const number = student.applicationNumber.trim();
    const level = student.level.trim();
    if (!APPLICATION_NUMBER_RE.test(number) || level === "") continue;
    const levels = grouped.get(number) ?? new Set<string>();
    levels.add(level);
    grouped.set(number, levels);
  }
  const lists = new Map<string, string[]>();
  for (const [number, levels] of grouped) {
    lists.set(number, [...levels].sort(compareLevel));
  }
  return lists;
}

export function classifyTransferRows(
  rows: TransferInputRow[],
  existing: readonly ExistingTransferStudent[],
): ClassifiedTransferRow[] {
  const prepared = rows.flatMap((row) => {
    const item = prepareTransferRow(row);
    return item ? [item] : [];
  });
  const duplicates = new Map<string, number[]>();
  const fileLevels = new Map<string, Map<string, number[]>>();
  for (const row of prepared) {
    if (row.numberError != null) continue;
    const levelKey = row.savedLevel ?? row.level.toUpperCase();
    const dupKey = `${row.number}\t${levelKey}`;
    const lines = duplicates.get(dupKey) ?? [];
    lines.push(row.line);
    duplicates.set(dupKey, lines);
    if (!row.savedLevel) continue;
    const byLevel = fileLevels.get(row.number) ?? new Map<string, number[]>();
    const levelLines = byLevel.get(row.savedLevel) ?? [];
    levelLines.push(row.line);
    byLevel.set(row.savedLevel, levelLines);
    fileLevels.set(row.number, byLevel);
  }
  const saved = indexExisting(existing);

  return prepared.map((row) => {
    const notes: TransferNote[] = [];
    if (row.numberError === "blank") {
      notes.push({ tone: "error", id: "students.page.transferBlank", values: { row: row.line, column: "提交編號" } });
    } else if (row.numberError === "digits") {
      notes.push({ tone: "error", id: "students.page.transferDigits", values: { row: row.line, value: row.number } });
    } else if (row.paddedFrom) {
      notes.push({
        tone: "warning",
        id: "students.page.transferPadded",
        values: { row: row.line, value: row.paddedFrom, padded: row.number },
      });
    }

    if (!row.savedLevel) {
      notes.push(
        row.level === ""
          ? { tone: "error", id: "students.page.transferBlank", values: { row: row.line, column: "組別" } }
          : { tone: "error", id: "students.page.transferLevel", values: { row: row.line, value: row.level } },
      );
    }
    if (row.name === "") {
      notes.push({ tone: "error", id: "students.page.transferBlank", values: { row: row.line, column: "英文姓名" } });
    }

    if (row.numberError == null) {
      const levelKey = row.savedLevel ?? row.level.toUpperCase();
      const lines = [...(duplicates.get(`${row.number}\t${levelKey}`) ?? [])].sort((a, b) => a - b);
      if (lines.length > 1) {
        notes.push({
          tone: "error",
          id: "students.page.transferDuplicate",
          values: { row: row.line, value: row.number, rows: lines.join(", ") },
        });
      }
    }

    if (row.numberError == null && row.savedLevel) {
      const dbLevels = saved.get(row.number) ?? [];
      if (dbLevels.includes(row.savedLevel)) {
        notes.push({
          tone: "already",
          id: "students.page.transferAlready",
          values: { row: row.line, value: row.number, level: row.savedLevel },
        });
      }
      const otherFile: string[] = [];
      const byLevel = fileLevels.get(row.number);
      if (byLevel) {
        for (const level of [...byLevel.keys()].sort(compareLevel)) {
          if (level === row.savedLevel) continue;
          for (const line of [...(byLevel.get(level) ?? [])].sort((a, b) => a - b)) {
            otherFile.push(`${level} (${line})`);
          }
        }
      }
      if (otherFile.length > 0) {
        notes.push({
          tone: "warning",
          id: "students.page.transferOtherFile",
          values: { row: row.line, value: row.number, levels: otherFile.join(", ") },
        });
      }
      const otherSaved = dbLevels.filter((level) => level !== row.savedLevel);
      if (otherSaved.length > 0) {
        notes.push({
          tone: "warning",
          id: "students.page.transferOtherSaved",
          values: { row: row.line, value: row.number, levels: otherSaved.join(", ") },
        });
      }
    }

    const outcome = notes.some((note) => note.tone === "error")
      ? "error"
      : notes.some((note) => note.tone === "already")
        ? "already"
        : "add";
    return {
      line: row.line,
      applicationNumber: row.number,
      name: row.name,
      chineseName: row.chineseName,
      level: row.level,
      notes,
      outcome,
    };
  });
}

export function transferStats(rows: ClassifiedTransferRow[], extraErrors = 0): TransferStats {
  const stats: TransferStats = {
    read: rows.length + extraErrors,
    valid: 0,
    warnings: 0,
    errors: extraErrors,
    added: 0,
    already: 0,
    s1: 0,
    s2: 0,
    s3: 0,
    s4: 0,
    s5: 0,
    s6: 0,
  };
  for (const row of rows) {
    if (row.notes.some((note) => note.tone === "warning")) stats.warnings += 1;
    if (row.outcome === "error") {
      stats.errors += 1;
      continue;
    }
    stats.valid += 1;
    if (row.outcome === "already") stats.already += 1;
    else stats.added += 1;
    const key = LEVEL_STAT[row.level];
    if (key) stats[key] += 1;
  }
  return stats;
}

export function formatTransferSummary(stats: TransferStats, phase: "preview" | "saved"): string {
  const tail =
    phase === "preview"
      ? `${stats.added} to add, ${stats.already} already there.`
      : `${stats.added} added, ${stats.already} already there.`;
  return `${stats.read} rows read, ${stats.valid} valid, ${stats.warnings} with warnings, ${stats.errors} with errors. S1: ${stats.s1}, S2: ${stats.s2}, S3: ${stats.s3}, S4: ${stats.s4}, S5: ${stats.s5}, S6: ${stats.s6}. ${tail}`;
}

export function transferRowsToInsert(rows: ClassifiedTransferRow[], intake: string): TransferInsertRow[] {
  return rows.flatMap((row) => {
    if (row.outcome !== "add" || !isTransferLevel(row.level)) return [];
    return [
      {
        name: row.name,
        chinese_name: row.chineseName.length > 0 ? row.chineseName : null,
        application_number: row.applicationNumber,
        intake,
        level: row.level,
      },
    ];
  });
}

export function normalizeTransferImportRows(
  rows: Array<{
    line?: unknown;
    applicationNumber?: unknown;
    name?: unknown;
    chineseName?: unknown;
    level?: unknown;
    applicationNumberNumeric?: unknown;
  }>,
): { rows: TransferInputRow[]; invalid: number } {
  const parsed: TransferInputRow[] = [];
  let invalid = 0;
  for (const row of rows) {
    const chineseName = row.chineseName == null ? "" : row.chineseName;
    const level = row.level == null ? "" : row.level;
    const numericOk = row.applicationNumberNumeric == null || typeof row.applicationNumberNumeric === "boolean";
    if (
      typeof row.line !== "number" ||
      !Number.isInteger(row.line) ||
      row.line <= 0 ||
      typeof row.applicationNumber !== "string" ||
      typeof row.name !== "string" ||
      typeof chineseName !== "string" ||
      typeof level !== "string" ||
      !numericOk
    ) {
      invalid += 1;
      continue;
    }
    parsed.push({
      line: row.line,
      applicationNumber: row.applicationNumber,
      name: row.name,
      chineseName,
      level,
      applicationNumberNumeric: row.applicationNumberNumeric === true,
    });
  }
  return { rows: parsed, invalid };
}

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { strToU8, zipSync } from "fflate";

import { t } from "../../../lib/i18n/index.ts";
import { phrase } from "../translate.ts";
import {
  classifyTransferRows,
  formatTransferSummary,
  mapTransferSheet,
  normalizeTransferHeader,
  normalizeTransferImportRows,
  transferRowsToInsert,
  transferStats,
  type TransferInputRow,
} from "./importTransfer.ts";
import { readRosterFile } from "./readSheet.ts";

const ENGLISH_HEADER = "學生個人資料\n學生姓名\n英文姓名";
const CHINESE_HEADER = "學生個人資料\n學生姓名\n中文姓名";

const PROFILES = [
  ["2001", "S1", "CHAN TAI MAN", "陳大文"],
  ["2002", "S1", "WONG SIU MING", "黃小明"],
  ["2003", "S2", "LEE KA YAN", "李嘉欣"],
  ["2004", "S3", "CHEUNG HO YIN", "張浩然"],
  ["2005", "S4", "LAM MEI LING", "林美玲"],
  ["2006", "S5", "NG WAI KEUNG", "吳偉強"],
  ["2007", "S6", "TSANG YUEN YEE", "曾婉儀"],
  ["2008", "S6", "HO CHI WANG", "何志宏"],
] as const;

const PRE_S1_HEADER_ERROR =
  "The file needs a column named English Name (or Full English name). ID and 參考編號 are ignored. Chinese Name is optional.";

function xml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function columnName(index: number): string {
  let n = index + 1;
  let name = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

type SheetCell = { text: string; numeric?: boolean };

function sheetXml(rows: Array<{ line: number; cells: Array<SheetCell | null> }>, strings: string[]): string {
  const indexOf = (value: string) => {
    let index = strings.indexOf(value);
    if (index < 0) {
      strings.push(value);
      index = strings.length - 1;
    }
    return index;
  };
  const body = rows.map((row) => {
    const cells = row.cells.map((cell, column) => {
      if (!cell) return "";
      const ref = `${columnName(column)}${row.line}`;
      if (cell.numeric) return `<c r="${ref}"><v>${xml(cell.text)}</v></c>`;
      return `<c r="${ref}" t="s"><v>${indexOf(cell.text)}</v></c>`;
    }).join("");
    return `<row r="${row.line}">${cells}</row>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${body}</sheetData>
</worksheet>`;
}

function workbook(sheets: Array<{ name: string; rows: Array<{ line: number; cells: Array<SheetCell | null> }> }>): Uint8Array {
  const strings: string[] = [];
  const files: Record<string, Uint8Array> = {};
  const sheetTags: string[] = [];
  const rels: string[] = [];
  sheets.forEach((sheet, index) => {
    const id = index + 1;
    files[`xl/worksheets/sheet${id}.xml`] = strToU8(sheetXml(sheet.rows, strings));
    sheetTags.push(`<sheet name="${xml(sheet.name)}" sheetId="${id}" r:id="rId${id}"/>`);
    rels.push(`<Relationship Id="rId${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${id}.xml"/>`);
  });
  files["xl/sharedStrings.xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${strings.map((value) => `<si><t xml:space="preserve">${xml(value)}</t></si>`).join("")}</sst>`);
  files["xl/workbook.xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${sheetTags.join("")}</sheets>
</workbook>`);
  files["xl/_rels/workbook.xml.rels"] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join("")}</Relationships>`);
  return zipSync(files);
}

function textCell(text: string): SheetCell {
  return { text };
}

function officialRows(): Array<{ line: number; cells: Array<SheetCell | null> }> {
  return [
    {
      line: 1,
      cells: [textCell("提交編號"), textCell("組別"), textCell(ENGLISH_HEADER), textCell(CHINESE_HEADER)],
    },
    ...PROFILES.map((profile, index) => ({
      line: index + 2,
      cells: profile.map((value) => textCell(value)),
    })),
  ];
}

function readOfficial() {
  const bytes = workbook([
    {
      name: "Official",
      rows: officialRows(),
    },
    {
      name: "Ignore me",
      rows: [{ line: 1, cells: [textCell("NOT A STUDENT")] }],
    },
  ]);
  return { bytes, result: readRosterFile("transfer_students_sample.xlsx", bytes, "transfer") };
}

test("header text collapses breaks, spaces, and full-width characters", () => {
  assert.equal(normalizeTransferHeader("\uFEFF提交編號"), "提交編號");
  assert.equal(normalizeTransferHeader(" \n\t提交編號\t "), "提交編號");
  assert.equal(normalizeTransferHeader("\u3000提交編號\u3000"), "提交編號");
  assert.equal(normalizeTransferHeader("Ｅｎｇｌｉｓｈ\u3000Ｎａｍｅ"), "english name");
  assert.equal(
    normalizeTransferHeader("學生個人資料 \n 學生姓名 \n 英文姓名"),
    "學生個人資料 學生姓名 英文姓名",
  );
});

test("the sample file imports eight transfer profiles with levels from the file", () => {
  const { result } = readOfficial();
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(JSON.stringify(result).includes("NOT A STUDENT"), false);
  const classified = classifyTransferRows(result.rows, []);
  assert.deepEqual(
    classified.map((row) => [row.applicationNumber, row.level, row.name, row.chineseName, row.outcome]),
    PROFILES.map((profile) => [...profile, "add"]),
  );
  const stats = transferStats(classified);
  assert.equal(formatTransferSummary(stats, "preview"), "8 rows read, 8 valid, 0 with warnings, 0 with errors. S1: 2, S2: 1, S3: 1, S4: 1, S5: 1, S6: 2. 8 to add, 0 already there.");
  const inserted = transferRowsToInsert(classified, "2026-09");
  assert.equal(inserted.length, 8);
  assert.deepEqual(
    Object.keys(inserted[0] ?? {}).sort(),
    ["application_number", "chinese_name", "intake", "level", "name"],
  );
  assert.equal(inserted.filter((row) => row.level === "S1").length, 2);
  assert.equal(inserted.filter((row) => row.level === "S6").length, 2);
  assert.equal(inserted[0]?.chinese_name, "陳大文");
  assert.equal(inserted[0]?.intake, "2026-09");
  assert.equal(JSON.stringify(inserted).includes("token"), false);
  assert.equal(JSON.stringify(inserted).includes("exam"), false);
});

test("line breaks, extra spaces, full-width spaces, and column order are recognised", () => {
  const wideEnglish = "學生個人資料 \n 學生姓名 \n 英文姓名";
  const mapped = mapTransferSheet(
    ["\u3000中文姓名\u3000", wideEnglish, " \n組別\t", "\u3000提交編號\u3000", "備註"],
    [{
      line: 4,
      cells: ["陳大文", "CHAN  TAI   MAN", " s1 ", " 2001 ", "ignore me"],
    }],
  );
  assert.equal(mapped.ok, true);
  if (!mapped.ok) return;
  assert.equal(mapped.rows[0]?.applicationNumber, " 2001 ");
  assert.equal(mapped.rows[0]?.level, " s1 ");
  assert.equal(mapped.rows[0]?.name, "CHAN  TAI   MAN");
  const classified = classifyTransferRows(mapped.rows, []);
  assert.equal(classified[0]?.applicationNumber, "2001");
  assert.equal(classified[0]?.level, "S1");
  assert.equal(classified[0]?.name, "CHAN TAI MAN");
  assert.equal(classified[0]?.chineseName, "陳大文");
  assert.equal(classified[0]?.outcome, "add");

  const alias = mapTransferSheet(
    ["FULL ENGLISH NAME", "組別", "提交編號", "chinese name"],
    [{ line: 2, cells: ["CHAN TAI MAN", "S4", "2004", "陳"] }],
  );
  assert.equal(alias.ok, true);
  if (!alias.ok) return;
  assert.equal(classifyTransferRows(alias.rows, [])[0]?.name, "CHAN TAI MAN");
  assert.equal(classifyTransferRows(alias.rows, [])[0]?.level, "S4");
});

test("a missing English name column names the column and lists the headers found", () => {
  const mapped = mapTransferSheet(
    ["提交編號", "組別", CHINESE_HEADER, "備註"],
    [{ line: 2, cells: ["2001", "S1", "陳大文", "x"] }],
  );
  assert.equal(mapped.ok, false);
  if (mapped.ok) return;
  assert.match(mapped.error, /Missing: 英文姓名/);
  assert.match(mapped.error, /Headers found: 「提交編號」 「組別」 「學生個人資料 學生姓名 中文姓名」 「備註」/);
  assert.match(mapped.error, /中文姓名 is optional/);
  assert.equal(
    phrase(mapped.error, "zh-Hant"),
    "檔案需要提交編號、組別和英文姓名這些欄。缺少：英文姓名。找到的標題：「提交編號」 「組別」 「學生個人資料 學生姓名 中文姓名」 「備註」。中文姓名可留空。",
  );
});

test("a blank Chinese name is accepted and stored as null", () => {
  const classified = classifyTransferRows(
    [{ line: 2, applicationNumber: "2001", name: "CHAN TAI MAN", chineseName: "   ", level: "S2", applicationNumberNumeric: false }],
    [],
  );
  assert.equal(classified[0]?.outcome, "add");
  assert.equal(classified[0]?.chineseName, "");
  assert.equal(transferRowsToInsert(classified, "2026-09")[0]?.chinese_name, null);
  assert.equal(classified[0]?.notes.length, 0);
});

test("S7, Pre S1, and a blank level are row errors", () => {
  const rows: TransferInputRow[] = [
    { line: 3, applicationNumber: "2001", name: "CHAN TAI MAN", chineseName: "陳", level: "S7", applicationNumberNumeric: false },
    { line: 4, applicationNumber: "2002", name: "WONG SIU MING", chineseName: "黃", level: "Pre S1", applicationNumberNumeric: false },
    { line: 9, applicationNumber: "2003", name: "LEE KA YAN", chineseName: "李", level: "  ", applicationNumberNumeric: false },
  ];
  const classified = classifyTransferRows(rows, []);
  assert.deepEqual(classified.map((row) => row.outcome), ["error", "error", "error"]);
  assert.equal(classified[0]?.notes[0]?.id, "students.page.transferLevel");
  assert.equal(classified[0]?.notes[0]?.values.value, "S7");
  assert.equal(classified[0]?.notes[0]?.values.row, 3);
  assert.equal(classified[1]?.notes[0]?.values.value, "Pre S1");
  assert.equal(classified[1]?.notes[0]?.values.row, 4);
  assert.equal(classified[2]?.notes[0]?.id, "students.page.transferBlank");
  assert.equal(classified[2]?.notes[0]?.values.column, "組別");
  assert.equal(classified[2]?.notes[0]?.values.row, 9);
  assert.equal(transferRowsToInsert(classified, "2026-09").length, 0);
  assert.equal(
    t("students.page.transferLevel", "zh-Hant").replaceAll("{row}", "3").replaceAll("{value}", "S7"),
    "第 3 列，組別：S7 不是 S1、S2、S3、S4、S5 或 S6。",
  );
});

test("a duplicate number at the same level lists both Excel rows", () => {
  const classified = classifyTransferRows(
    [
      { line: 2, applicationNumber: "2001", name: "CHAN TAI MAN", chineseName: "陳", level: "S1", applicationNumberNumeric: false },
      { line: 5, applicationNumber: "2001", name: "WONG SIU MING", chineseName: "黃", level: "S1", applicationNumberNumeric: false },
    ],
    [],
  );
  assert.deepEqual(classified.map((row) => row.outcome), ["error", "error"]);
  assert.equal(classified[0]?.notes[0]?.values.rows, "2, 5");
  assert.equal(classified[1]?.notes[0]?.values.rows, "2, 5");
  assert.equal(classified[0]?.notes[0]?.values.value, "2001");
  assert.equal(transferRowsToInsert(classified, "2026-09").length, 0);
});

test("a numeric cell 101 is padded with a warning and a 5-digit number is rejected", () => {
  const bytes = workbook([{
    name: "Numbers",
    rows: [
      { line: 1, cells: [textCell("提交編號"), textCell("組別"), textCell(ENGLISH_HEADER), textCell(CHINESE_HEADER)] },
      { line: 2, cells: [{ text: "101", numeric: true }, textCell("S3"), textCell("CHAN TAI MAN"), textCell("陳")] },
      { line: 3, cells: [textCell("12345"), textCell("S3"), textCell("WONG SIU MING"), textCell("黃")] },
      { line: 4, cells: [{ text: "123456", numeric: true }, textCell("S3"), textCell("LEE KA YAN"), null] },
      { line: 5, cells: [textCell("101"), textCell("S3"), textCell("LAM MEI LING"), textCell("林")] },
    ],
  }]);
  const result = readRosterFile("numbers.xlsx", bytes, "transfer");
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.rows[0]?.applicationNumberNumeric, true);
  assert.equal(result.rows[1]?.applicationNumberNumeric, false);
  assert.equal(result.rows[3]?.applicationNumberNumeric, false);
  const classified = classifyTransferRows(result.rows, []);
  assert.equal(classified[0]?.applicationNumber, "0101");
  assert.equal(classified[0]?.outcome, "add");
  assert.equal(classified[0]?.notes[0]?.tone, "warning");
  assert.equal(classified[0]?.notes[0]?.values.value, "101");
  assert.equal(classified[0]?.notes[0]?.values.padded, "0101");
  assert.equal(classified[1]?.outcome, "error");
  assert.equal(classified[1]?.notes[0]?.values.value, "12345");
  assert.equal(classified[2]?.outcome, "error");
  assert.equal(classified[2]?.notes[0]?.values.value, "123456");
  assert.equal(classified[3]?.outcome, "error");
  assert.equal(classified[3]?.notes.some((note) => note.tone === "warning"), false);
  const inserted = transferRowsToInsert(classified, "2026-09");
  assert.deepEqual(inserted.map((row) => row.application_number), ["0101"]);
});

test("the same number at two levels is a warning and both rows can be saved", () => {
  const classified = classifyTransferRows(
    [
      { line: 2, applicationNumber: "2001", name: "CHAN TAI MAN", chineseName: "陳", level: "S1", applicationNumberNumeric: false },
      { line: 6, applicationNumber: "2001", name: "WONG SIU MING", chineseName: "黃", level: "S4", applicationNumberNumeric: false },
    ],
    [{ applicationNumber: "2001", level: "S6" }],
  );
  assert.deepEqual(classified.map((row) => row.outcome), ["add", "add"]);
  assert.equal(classified[0]?.notes.every((note) => note.tone === "warning"), true);
  assert.match(String(classified[0]?.notes[0]?.values.levels), /S4 \(6\)/);
  assert.match(String(classified[0]?.notes[1]?.values.levels), /S6/);
  assert.equal(classified[0]?.notes.some((note) => note.tone === "error"), false);
  assert.equal(transferRowsToInsert(classified, "2026-09").length, 2);
  const stats = transferStats(classified);
  assert.equal(stats.errors, 0);
  assert.equal(stats.warnings, 2);
  assert.equal(stats.valid, 2);
});

test("the same number at the same level is already in the intake and is not inserted", () => {
  const classified = classifyTransferRows(
    [{ line: 2, applicationNumber: "2001", name: "CHAN TAI MAN", chineseName: "陳", level: "S1", applicationNumberNumeric: false }],
    [{ applicationNumber: "2001", level: "S1" }],
  );
  assert.equal(classified[0]?.outcome, "already");
  assert.equal(classified[0]?.notes[0]?.tone, "already");
  assert.equal(classified[0]?.notes[0]?.values.level, "S1");
  assert.equal(transferRowsToInsert(classified, "2026-09").length, 0);
  const stats = transferStats(classified);
  assert.equal(stats.already, 1);
  assert.equal(stats.errors, 0);
  assert.equal(stats.s1, 1);
});

test("extra columns and trailing blank rows are ignored", () => {
  const bytes = workbook([{
    name: "Official",
    rows: [
      {
        line: 1,
        cells: [textCell("ID"), textCell("提交編號"), textCell("組別"), textCell(ENGLISH_HEADER), textCell(CHINESE_HEADER), textCell("參考編號")],
      },
      {
        line: 2,
        cells: [textCell("77"), textCell("2001"), textCell("S2"), textCell("CHAN TAI MAN"), textCell("陳大文"), textCell("REF-99")],
      },
      { line: 3, cells: [null, textCell("   "), null, null, null, textCell("   ")] },
      { line: 8, cells: [textCell("only a note"), null, null, null, null, textCell("still extra")] },
    ],
  }]);
  const result = readRosterFile("extra.xlsx", bytes, "transfer");
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0]?.line, 2);
  assert.equal(result.rows[0]?.applicationNumber, "2001");
  assert.equal(JSON.stringify(result).includes("REF-99"), false);
  assert.equal(JSON.stringify(result).includes("only a note"), false);
});

test("a bad row is skipped and a valid row in the same file is still saved", () => {
  const classified = classifyTransferRows(
    [
      { line: 2, applicationNumber: "2001", name: "CHAN TAI MAN", chineseName: "陳", level: "S1", applicationNumberNumeric: false },
      { line: 3, applicationNumber: "20 01", name: "WONG SIU MING", chineseName: "黃", level: "S2", applicationNumberNumeric: false },
      { line: 4, applicationNumber: "ABCD", name: "", chineseName: "李 嘉欣", level: "S9", applicationNumberNumeric: false },
    ],
    [],
  );
  assert.equal(classified[1]?.notes[0]?.values.value, "20 01");
  assert.equal(classified[2]?.chineseName, "李 嘉欣");
  assert.deepEqual(
    transferRowsToInsert(classified, "2026-09").map((row) => row.application_number),
    ["2001"],
  );
});

test("transfer mode keeps the Excel row number when blank rows sit above the student", () => {
  const bytes = workbook([{
    name: "Official",
    rows: [
      { line: 1, cells: [textCell("提交編號"), textCell("組別"), textCell(ENGLISH_HEADER)] },
      { line: 2, cells: [textCell(""), textCell(""), textCell("")] },
      { line: 6, cells: [textCell("2008"), textCell("S6"), textCell("HO CHI WANG")] },
    ],
  }]);
  const result = readRosterFile("gap.xlsx", bytes, "transfer");
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0]?.line, 6);
  assert.equal(result.rows[0]?.chineseName, "");
});

test("a transfer CSV uses the official headers and ignores a trailing blank line", () => {
  const csv = `"提交編號","組別","${ENGLISH_HEADER}","${CHINESE_HEADER}"\n"2001","S1","CHAN TAI MAN","陳大文"\n,,,\n`;
  const result = readRosterFile("transfer.csv", strToU8(csv), "transfer");
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0]?.line, 2);
  assert.equal(result.rows[0]?.applicationNumberNumeric, false);
  assert.equal(classifyTransferRows(result.rows, [])[0]?.outcome, "add");
});

test("Pre S1 does not pad a numeric 101 cell", () => {
  const bytes = workbook([{
    name: "Roster",
    rows: [
      { line: 1, cells: [textCell("提交編號"), textCell("English Name")] },
      { line: 2, cells: [{ text: "101", numeric: true }, textCell("Ada Wong")] },
    ],
  }]);
  const result = readRosterFile("pre.xlsx", bytes);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.rows[0]?.applicationNumber, "101");
  assert.equal(result.rows[0]?.name, "Ada Wong");
});

test("Pre S1 import still rejects the official transfer file with the old message", () => {
  const { bytes } = readOfficial();
  const result = readRosterFile("transfer_students_sample.xlsx", bytes);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.error, PRE_S1_HEADER_ERROR);
  assert.equal(
    phrase(result.error, "zh-Hant"),
    "The file needs a column named English Name（或 英文全名）。 ID and 參考編號 are ignored。 中文 Name is optional。",
  );
  assert.equal(
    phrase("42 added, 3 already there, 1 error", "zh-Hant"),
    "已加入 42 位，3 位已存在，1 個問題",
  );
  assert.equal(
    phrase("4 to add, 1 already there, 2 errors", "zh-Hant"),
    "4 位待加入，1 位已存在，2 個問題",
  );
});

test("the transfer summary is Traditional Chinese in one piece", () => {
  const summary = "8 rows read, 8 valid, 1 with warnings, 0 with errors. S1: 2, S2: 1, S3: 1, S4: 1, S5: 1, S6: 2. 8 to add, 0 already there.";
  assert.equal(phrase(summary, "en"), summary);
  assert.equal(
    phrase(summary, "zh-Hant"),
    "讀取 8 列，8 列有效，1 列有提示，0 列有問題。S1：2，S2：1，S3：1，S4：1，S5：1，S6：2。8 位待加入，0 位已存在。",
  );
});

test("a non-text code sent to the server is rejected instead of padded", () => {
  const normalized = normalizeTransferImportRows([
    { line: 2, applicationNumber: 101, name: "CHAN TAI MAN", level: "S1", applicationNumberNumeric: true },
    { line: 3, applicationNumber: "0101", name: "WONG SIU MING", chineseName: "黃", level: "S2" },
  ]);
  assert.equal(normalized.invalid, 1);
  assert.equal(normalized.rows.length, 1);
  assert.equal(normalized.rows[0]?.applicationNumberNumeric, false);
});

test("transfer import writes only student rows", () => {
  const actions = readFileSync(new URL("./actions.ts", import.meta.url), "utf8");
  const transferFn = actions.slice(
    actions.indexOf("async function importTransferStudents"),
    actions.indexOf("export async function importStudents"),
  );
  const insertFn = actions.slice(
    actions.indexOf("async function insertStudentRows"),
    actions.indexOf("export async function createStudent"),
  );
  const transferFile = readFileSync(new URL("./importTransfer.ts", import.meta.url), "utf8");
  assert.equal(transferFn.includes("tokens"), false);
  assert.equal(transferFn.includes("test_instances"), false);
  assert.equal(transferFn.includes("exams"), false);
  assert.match(transferFn, /insertStudentRows/);
  assert.equal(transferFile.includes("tokens"), false);
  assert.equal(transferFile.includes("test_instances"), false);
  assert.equal(transferFile.includes("from(\"exams\")"), false);
  const tables = [...insertFn.matchAll(/\.from\("([^"]+)"\)/g)].map((match) => match[1]);
  assert.deepEqual([...new Set(tables)], ["students"]);
  const preview = readFileSync(new URL("./TransferPreview.tsx", import.meta.url), "utf8");
  assert.match(preview, /min-w-0/);
  assert.match(preview, /overflow-auto/);
  assert.match(preview, /break-words/);
  assert.match(preview, /text-destructive/);
  assert.match(preview, /text-warning/);
  const form = readFileSync(new URL("./ImportRosterForm.tsx", import.meta.url), "utf8");
  assert.match(form, /students\.page\.columns/);
  assert.match(form, /YearLevelField/);
  assert.match(form, /students\.page\.levelFromFile/);
  assert.match(form, /mode: "transfer"/);
});

import assert from "node:assert/strict";
import test from "node:test";

import ExcelJS from "exceljs";

import { readReceptionFile } from "./readFile.ts";

test("xlsx columns are read by header name and a numeric 提交編號 is marked numeric", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Sheet1");
  sheet.addRow(["ID", "Chinese Name", "English Name", "提交編號", "參考編號"]);
  sheet.addRow([1, "陳大文", "CHAN TAI MAN", 101, "ke192949"]);
  const buffer = await workbook.xlsx.writeBuffer();
  const result = await readReceptionFile("list.xlsx", new Uint8Array(buffer));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0]?.referenceNo, "ke192949");
  assert.equal(result.rows[0]?.applicationNumber, "101");
  assert.equal(result.rows[0]?.applicationNumberNumeric, true);
  assert.equal(result.rows[0]?.englishName, "CHAN TAI MAN");
  assert.equal(result.rows[0]?.chineseName, "陳大文");
});

test("csv keeps 提交編號 as text, including a leading zero", async () => {
  const csv = "參考編號,提交編號,English Name,Chinese Name\nKE192949,0101,CHAN TAI MAN,陳大文\n";
  const result = await readReceptionFile("list.csv", new TextEncoder().encode(csv));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.rows[0]?.applicationNumber, "0101");
  assert.equal(result.rows[0]?.applicationNumberNumeric, false);
});

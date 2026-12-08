import assert from "node:assert/strict";
import test from "node:test";

import { layoutLabelSheet } from "./labelSheet.ts";
import { buildTransferLabels, splitLabelGroups, type TransferPrintRow } from "./transferSheet.ts";

function row(index: number, extra: Partial<TransferPrintRow> = {}): TransferPrintRow {
  return {
    id: `s${index}`,
    englishName: "CHAN TAI MAN",
    chineseName: index === 2 ? "" : "陳大文",
    applicationNumber: String(1000 + index).padStart(4, "0"),
    level: "S2",
    intake: "2026-09",
    ...extra,
  };
}

test("transfer labels store the three data lines and six copies", () => {
  const built = buildTransferLabels([row(1)], {});
  assert.ok(!("error" in built));
  if ("error" in built) return;
  assert.equal(built.labels.length, 1);
  assert.equal(built.labels[0]?.copies, 6);
  assert.equal(built.labels[0]?.qrUrl, "EN: CHAN TAI MAN\nZH: 陳大文\nNO: 1001");
  assert.equal(built.labels[0]?.level, "S2");
});

test("a Pre S1 student is refused and an empty number is refused", () => {
  const pre = buildTransferLabels([row(1, { level: "Pre S1" })], {});
  assert.deepEqual(pre, { error: "not_transfer", id: "s1" });
  const blank = buildTransferLabels([row(1, { applicationNumber: "  " })], {});
  assert.deepEqual(blank, { error: "incomplete", id: "s1" });
});

test("two students with six copies fill one page, one column each", () => {
  const built = buildTransferLabels([row(1), row(2), row(3)], {});
  assert.ok(!("error" in built));
  if ("error" in built) return;
  const two = layoutLabelSheet(built.labels.slice(0, 2), {
    skipFirst: 0,
    startEachStudentInNewColumn: true,
    cutGuides: false,
    measure: () => 10,
  });
  assert.equal(two.pageCount, 1);
  assert.equal(two.pages[0]?.labels.filter((label) => label.studentId === "s1").length, 6);
  assert.equal(two.pages[0]?.labels.filter((label) => label.studentId === "s2").length, 6);
  const three = layoutLabelSheet(built.labels, {
    skipFirst: 0,
    startEachStudentInNewColumn: true,
    cutGuides: false,
    measure: () => 10,
  });
  assert.equal(three.pageCount, 2);
  assert.equal(three.pages[1]?.labels[0]?.studentId, "s3");
});

test("students per file splits only when asked", () => {
  const items = [1, 2, 3, 4, 5];
  assert.deepEqual(splitLabelGroups(items, null), [items]);
  assert.deepEqual(splitLabelGroups(items, 5), [items]);
  assert.deepEqual(splitLabelGroups(items, 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(splitLabelGroups([], 2), []);
});

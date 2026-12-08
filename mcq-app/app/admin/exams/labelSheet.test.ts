import assert from "node:assert/strict";
import test from "node:test";

import {
  assignLabelSlots,
  estimateMeasure,
  LABEL_HEIGHT_MM,
  LABEL_PAD_MM,
  LABEL_WIDTH_MM,
  LABELS_PER_PAGE,
  layoutLabelSheet,
  MARGIN_BOTTOM_MM,
  MARGIN_LEFT_MM,
  MARGIN_RIGHT_MM,
  MARGIN_TOP_MM,
  PAGE_HEIGHT_MM,
  PAGE_WIDTH_MM,
  parseCopies,
  parseSkip,
  QR_QUIET_MM,
  QR_SIZE_MM,
  ROW_BANDS_MM,
  sessionQrUrl,
  textColumnWidthMm,
  type LabelStudent,
} from "./labelSheet.ts";

function student(id: string, copies: number, extra: Partial<LabelStudent> = {}): LabelStudent {
  return {
    id,
    englishName: extra.englishName ?? `Student ${id}`,
    chineseName: extra.chineseName ?? "陳大文",
    applicationNumber: extra.applicationNumber ?? id.padStart(4, "0"),
    level: extra.level ?? "Pre S1",
    qrUrl: extra.qrUrl ?? "https://example.test/session/token",
    copies,
  };
}

function sheet(students: LabelStudent[], extra: Partial<Parameters<typeof layoutLabelSheet>[1]> = {}) {
  return layoutLabelSheet(students, {
    skipFirst: 0,
    startEachStudentInNewColumn: false,
    cutGuides: false,
    measure: (text) => text.length * 4,
    ...extra,
  });
}

test("the A4 grid is 210 by 297 with the stated margins and 12 labels", () => {
  assert.equal(PAGE_WIDTH_MM, 210);
  assert.equal(PAGE_HEIGHT_MM, 297);
  assert.equal(MARGIN_TOP_MM, 21);
  assert.equal(MARGIN_BOTTOM_MM, 21);
  assert.equal(MARGIN_LEFT_MM, 8.5);
  assert.equal(MARGIN_RIGHT_MM, 8.5);
  assert.equal(LABEL_WIDTH_MM, 96.5);
  assert.equal(LABEL_HEIGHT_MM, 42.5);
  assert.equal(LABELS_PER_PAGE, 12);
  assert.equal(MARGIN_LEFT_MM + LABEL_WIDTH_MM * 2 + MARGIN_RIGHT_MM, PAGE_WIDTH_MM);
  assert.equal(MARGIN_TOP_MM + LABEL_HEIGHT_MM * 6 + MARGIN_BOTTOM_MM, PAGE_HEIGHT_MM);
  assert.ok(textColumnWidthMm() > 40);
});

test("12 Pre S1 students with one copy fill one page", () => {
  const laid = sheet(Array.from({ length: 12 }, (_, index) => student(String(index + 1), 1)));
  assert.equal(laid.pageCount, 1);
  assert.equal(laid.labelCount, 12);
  assert.equal(laid.pages[0]?.labels.length, 12);
});

test("two transfer students with six copies take one column each", () => {
  const laid = sheet(
    [student("a", 6, { englishName: "Ada" }), student("b", 6, { englishName: "Bea" })],
    { startEachStudentInNewColumn: true },
  );
  assert.equal(laid.pageCount, 1);
  assert.equal(laid.labelCount, 12);
  const left = laid.pages[0]?.labels.filter((label) => label.column === 0) ?? [];
  const right = laid.pages[0]?.labels.filter((label) => label.column === 1) ?? [];
  assert.equal(left.length, 6);
  assert.equal(right.length, 6);
  assert.ok(left.every((label) => label.studentId === "a"));
  assert.ok(right.every((label) => label.studentId === "b"));
});

test("a third transfer student starts alone on the next page", () => {
  const laid = sheet(
    [student("a", 6), student("b", 6), student("c", 6)],
    { startEachStudentInNewColumn: true },
  );
  assert.equal(laid.pageCount, 2);
  const second = laid.pages[1]?.labels ?? [];
  assert.equal(second.length, 6);
  assert.ok(second.every((label) => label.studentId === "c" && label.column === 0));
});

test("nine copies of one student leave the rest of the page empty", () => {
  const laid = sheet([student("a", 9)]);
  assert.equal(laid.pageCount, 1);
  assert.equal(laid.labelCount, 9);
  assert.equal(laid.pages[0]?.labels.length, 9);
});

test("skipping the first three labels pushes 12 students onto two pages", () => {
  const laid = sheet(Array.from({ length: 12 }, (_, index) => student(String(index + 1), 1)), {
    skipFirst: 3,
  });
  assert.equal(laid.pageCount, 2);
  assert.equal(laid.labelCount, 12);
  assert.equal(laid.pages[0]?.labels[0]?.slotIndex, 3);
  assert.equal(assignLabelSlots([1, 1], { skipFirst: 3, startEachStudentInNewColumn: false })[0]?.slotIndex, 3);
});

test("an empty Chinese name keeps the number and the year level in place", () => {
  const withName = sheet([student("a", 1, { chineseName: "陳大文" })]);
  const without = sheet([student("a", 1, { chineseName: "" })]);
  const numberWith = withName.pages[0]?.labels[0]?.lines.find((line) => line.role === "number");
  const numberWithout = without.pages[0]?.labels[0]?.lines.find((line) => line.role === "number");
  const levelWith = withName.pages[0]?.labels[0]?.lines.find((line) => line.role === "level");
  const levelWithout = without.pages[0]?.labels[0]?.lines.find((line) => line.role === "level");
  assert.ok(numberWith && numberWithout && levelWith && levelWithout);
  assert.equal(numberWith?.baselineFromTopMm, numberWithout?.baselineFromTopMm);
  assert.equal(levelWith?.baselineFromTopMm, levelWithout?.baselineFromTopMm);
  assert.equal(without.pages[0]?.labels[0]?.lines.some((line) => line.role === "chinese"), false);
  assert.ok(ROW_BANDS_MM.number.top > ROW_BANDS_MM.chinese.top);
  assert.ok(ROW_BANDS_MM.level.top > ROW_BANDS_MM.number.top);
});

test("copies share one url and stay inside 1 to 24", () => {
  const laid = sheet([student("a", 3, { qrUrl: "https://school.test/session/same" })]);
  assert.equal(laid.labelCount, 3);
  assert.ok(laid.pages[0]?.labels.every((label) => label.qrUrl === "https://school.test/session/same"));
  assert.equal(parseCopies(0), null);
  assert.equal(parseCopies(25), null);
  assert.equal(parseCopies(6), 6);
  assert.equal(parseSkip(11), 11);
  assert.equal(parseSkip(12), null);
  assert.equal(sessionQrUrl("https://school.test/", "abc"), "https://school.test/session/abc");
});

test("the QR square is 28 mm and the text stays on the 35 mm column", () => {
  assert.equal(QR_SIZE_MM, 28);
  assert.equal(QR_SIZE_MM / 35, 0.8);
  assert.equal(QR_QUIET_MM, 2);
  assert.equal(textColumnWidthMm(), 53.5);

  const laid = layoutLabelSheet(
    [
      student("a", 1, {
        englishName: "Ada Wong",
        chineseName: "陳大文",
        applicationNumber: "0101",
        level: "Pre S1",
      }),
      student("b", 1, {
        englishName: "Alexandra Christopher Jonathan Montgomery-Worthington the Third of Hong Kong",
        chineseName: "歐陽非常非常長的中文名字用來檢查不會撞到二維碼",
        applicationNumber: "2408",
        level: "S3",
      }),
    ],
    {
      skipFirst: 0,
      startEachStudentInNewColumn: false,
      cutGuides: false,
      measure: estimateMeasure,
    },
  );
  const first = laid.pages[0]?.labels[0];
  const second = laid.pages[0]?.labels[1];
  assert.ok(first && second);
  // Baselines and line breaks are the ones produced when the text column still cleared a 35 mm QR.
  assert.equal(first.xMm, MARGIN_LEFT_MM);
  assert.equal(first.yMm, MARGIN_TOP_MM);
  assert.equal(first.widthMm, LABEL_WIDTH_MM);
  assert.equal(first.heightMm, LABEL_HEIGHT_MM);
  assert.equal(first.qr.sizeMm, 28);
  assert.equal(first.qr.xMm, first.xMm + LABEL_WIDTH_MM - QR_QUIET_MM - QR_SIZE_MM);
  assert.equal(first.qr.yMm, first.yMm + (LABEL_HEIGHT_MM - QR_SIZE_MM) / 2);
  assert.equal(first.qr.xMm + first.qr.sizeMm, first.xMm + LABEL_WIDTH_MM - QR_QUIET_MM);
  assert.deepEqual(
    first.lines.map((line) => [line.role, line.text, line.sizePt, line.xMm, line.baselineFromTopMm]),
    [
      ["english", "Ada Wong", 12, first.xMm + LABEL_PAD_MM, 29.4525],
      ["chinese", "陳大文", 13, first.xMm + LABEL_PAD_MM, 37.031875],
      ["number", "0101", 14, first.xMm + LABEL_PAD_MM, 43.95111111111111],
      ["level", "Pre S1", 24, first.xMm + LABEL_PAD_MM, 54.405],
    ],
  );
  assert.deepEqual(
    second.lines.map((line) => [line.role, line.text, line.sizePt, line.xMm, line.baselineFromTopMm]),
    [
      ["english", "Alexandra Christopher Jonathan Montgo", 8, second.xMm + LABEL_PAD_MM, 71.635],
      ["chinese", "歐陽非常非常長的中文名字", 12.5, second.xMm + LABEL_PAD_MM, 78.02777777777777],
      ["chinese", "用來檢查不會撞到二維碼", 12.5, second.xMm + LABEL_PAD_MM, 83.09895833333333],
      ["number", "2408", 14, second.xMm + LABEL_PAD_MM, 86.45111111111112],
      ["level", "S3", 24, second.xMm + LABEL_PAD_MM, 96.90499999999999],
    ],
  );
  assert.equal(second.qr.sizeMm, 28);
  assert.equal(second.qr.xMm - second.xMm, first.qr.xMm - first.xMm);
  assert.equal(second.qr.yMm - second.yMm, first.qr.yMm - first.yMm);
});

test("text stays to the left of the QR box", () => {
  const wide = (text: string) => text.length * 20;
  const laid = sheet(
    [
      student("a", 1, {
        englishName: "Alexandra Christopher Jonathan Montgomery-Worthington the Third of Hong Kong",
        chineseName: "歐陽非常非常長的中文名字用來檢查不會撞到二維碼",
      }),
    ],
    { measure: wide },
  );
  const label = laid.pages[0]?.labels[0];
  assert.ok(label);
  for (const line of label?.lines ?? []) {
    assert.ok(line.xMm + line.widthMm <= label!.qr.xMm + 0.05, line.text);
  }
});

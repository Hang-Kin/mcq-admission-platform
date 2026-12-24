import assert from "node:assert/strict";
import test from "node:test";

import {
  classifyReceptionRows,
  mapReceptionHeaders,
  tallyReceptionPreview,
  type ExistingReceptionStudent,
} from "./importClassify.ts";

const students: ExistingReceptionStudent[] = [
  {
    id: "a",
    applicationNumber: "0101",
    name: "Ada",
    chineseName: "陳",
    intake: "2027-09",
    level: "Pre S1",
    referenceNo: null,
  },
  {
    id: "b",
    applicationNumber: "0101",
    name: "Bea",
    chineseName: "李",
    intake: "2027-09",
    level: "S1",
    referenceNo: null,
  },
  {
    id: "c",
    applicationNumber: "0202",
    name: "Cy",
    chineseName: "黃",
    intake: "2027-09",
    level: "Pre S1",
    referenceNo: "KE100001",
  },
];

test("headers are matched by name, not position", () => {
  const mapped = mapReceptionHeaders([
    "Chinese Name",
    "English Name",
    "提交編號",
    "參考編號",
    "ID",
  ]);
  assert.equal(mapped.ok, true);
  if (!mapped.ok) return;
  assert.equal(mapped.chineseIndex, 0);
  assert.equal(mapped.referenceIndex, 3);
});

test("a unique 提交編號 is a valid update, and a numeric cell is padded", () => {
  const classified = classifyReceptionRows(
    [
      {
        line: 2,
        referenceNo: " ke192949 ",
        applicationNumber: "202",
        englishName: " Cy New ",
        chineseName: " 黃新 ",
        applicationNumberNumeric: true,
      },
    ],
    students,
  );
  assert.equal(classified[0]?.outcome, "update");
  assert.equal(classified[0]?.applicationNumber, "0202");
  assert.equal(classified[0]?.referenceNo, "KE192949");
  assert.equal(classified[0]?.studentId, "c");
});

test("the same 提交編號 at two levels is a conflict and is not guessed", () => {
  const classified = classifyReceptionRows(
    [
      {
        line: 2,
        referenceNo: "KE192949",
        applicationNumber: "0101",
        englishName: "Ada",
        chineseName: "陳",
        applicationNumberNumeric: false,
      },
    ],
    students,
  );
  assert.equal(classified[0]?.outcome, "error");
  assert.ok(classified[0]?.problems.includes("ambiguous_application"));
  assert.equal(classified[0]?.studentId, null);
  assert.equal(tallyReceptionPreview(classified).conflicts, 1);
});

test("duplicates, invalid codes, and a 參考編號 owned by someone else are counted", () => {
  const classified = classifyReceptionRows(
    [
      {
        line: 2,
        referenceNo: "KE100001",
        applicationNumber: "0101",
        englishName: "Ada",
        chineseName: "",
        applicationNumberNumeric: false,
      },
      {
        line: 3,
        referenceNo: "BAD",
        applicationNumber: "12",
        englishName: "",
        chineseName: "",
        applicationNumberNumeric: false,
      },
      {
        line: 4,
        referenceNo: "KE222222",
        applicationNumber: "0303",
        englishName: "Dee",
        chineseName: "",
        applicationNumberNumeric: false,
      },
      {
        line: 5,
        referenceNo: "KE222222",
        applicationNumber: "0404",
        englishName: "Eve",
        chineseName: "",
        applicationNumberNumeric: false,
      },
    ],
    students,
  );
  const counts = tallyReceptionPreview(classified);
  assert.equal(counts.valid, 0);
  assert.equal(counts.duplicates, 2);
  assert.equal(counts.invalid, 1);
  assert.equal(counts.conflicts, 1);
});

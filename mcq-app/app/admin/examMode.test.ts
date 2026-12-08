import assert from "node:assert/strict";
import test from "node:test";

import {
  defaultCopies,
  defaultStartNewColumn,
  examInMode,
  parseExamMode,
  studentInMode,
} from "./examMode.ts";

test("the mode defaults to Pre S1", () => {
  assert.equal(parseExamMode(undefined), "pre-s1");
  assert.equal(parseExamMode(""), "pre-s1");
  assert.equal(parseExamMode("transfer"), "transfer");
  assert.equal(parseExamMode("other"), "pre-s1");
});

test("Pre S1 shows the current roster until year levels exist", () => {
  assert.equal(studentInMode(null, "pre-s1", false), true);
  assert.equal(studentInMode("S3", "pre-s1", false), true);
  assert.equal(studentInMode(null, "transfer", false), false);
  assert.equal(examInMode(null, "pre-s1", false), true);
  assert.equal(examInMode("transfer", "transfer", false), false);
});

test("a saved level filters each mode", () => {
  assert.equal(studentInMode("Pre S1", "pre-s1", true), true);
  assert.equal(studentInMode("S4", "pre-s1", true), false);
  assert.equal(studentInMode("S4", "transfer", true), true);
  assert.equal(studentInMode("Pre S1", "transfer", true), false);
  assert.equal(studentInMode(null, "pre-s1", true), true);
  assert.equal(examInMode("pre-s1", "pre-s1", true), true);
  assert.equal(examInMode("transfer", "pre-s1", true), false);
  assert.equal(examInMode(null, "pre-s1", true), true);
});

test("label defaults follow the mode", () => {
  assert.equal(defaultCopies("pre-s1"), 1);
  assert.equal(defaultCopies("transfer"), 6);
  assert.equal(defaultStartNewColumn("pre-s1"), false);
  assert.equal(defaultStartNewColumn("transfer"), true);
});

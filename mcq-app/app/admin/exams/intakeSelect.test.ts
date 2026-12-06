import assert from "node:assert/strict";
import test from "node:test";

import {
  canonicalIntake,
  chosenIntake,
  intakesFromStudents,
  isPendingStudent,
  studentsInIntake,
} from "./intakeSelect.ts";

const december = Array.from({ length: 10 }, (_, index) => ({
  id: `s${index}`,
  intake: "2026-12",
  instanceStatus: "none" as const,
}));

test("2026-12 is an intake option and the ten pending students stay in it", () => {
  assert.equal(canonicalIntake("2026-12"), "2026-12");
  assert.equal(canonicalIntake(" 2026-12 "), "2026-12");
  assert.deepEqual(intakesFromStudents(december), ["2026-12"]);
  assert.equal(studentsInIntake(december, "2026-12").length, 10);
  assert.equal(studentsInIntake([{ id: "a", intake: " 2026-12 " }], "2026-12").length, 1);
  assert.equal(december.filter((student) => isPendingStudent(student.instanceStatus)).length, 10);
});

test("a pick from an earlier roster falls back to the current intake", () => {
  const intakes = intakesFromStudents(december);
  assert.equal(chosenIntake(intakes, "2026-10"), "2026-12");
  assert.equal(chosenIntake(intakes, null), "2026-12");
  assert.equal(studentsInIntake(december, chosenIntake(intakes, "2026-10")).length, 10);
});

test("a menu that reports the visible label still selects YYYY-MM", () => {
  assert.equal(chosenIntake(["2026-12"], "2026 December Entry"), "2026-12");
});

test("an intake that is not YYYY-MM is not offered, and an empty roster stays empty", () => {
  assert.equal(canonicalIntake("2026-12-01"), null);
  assert.equal(canonicalIntake("Dec 2026"), null);
  assert.deepEqual(intakesFromStudents([{ intake: null }]), []);
  assert.equal(chosenIntake([], "2026-12"), "");
  assert.equal(studentsInIntake([], "").length, 0);
});

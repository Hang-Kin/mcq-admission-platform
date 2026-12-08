import assert from "node:assert/strict";
import test from "node:test";

import { isTransferHiddenRoute } from "./transferRoutes.ts";

test("transfer mode hides exams, questions, marking, and settings", () => {
  assert.equal(isTransferHiddenRoute("/admin/schedule"), true);
  assert.equal(isTransferHiddenRoute("/admin/schedule#codes"), true);
  assert.equal(isTransferHiddenRoute("/admin/exams/exam-1/qr"), true);
  assert.equal(isTransferHiddenRoute("/admin/bank/Math"), true);
  assert.equal(isTransferHiddenRoute("/admin/questions/import"), true);
  assert.equal(isTransferHiddenRoute("/admin/review/instance-1"), true);
  assert.equal(isTransferHiddenRoute("/admin/settings/"), true);
  assert.equal(isTransferHiddenRoute("/admin/advanced"), true);
});

test("transfer mode keeps home, students, and the label page", () => {
  assert.equal(isTransferHiddenRoute("/admin"), false);
  assert.equal(isTransferHiddenRoute("/admin/students"), false);
  assert.equal(isTransferHiddenRoute("/admin/students/import"), false);
  assert.equal(isTransferHiddenRoute("/admin/students/labels"), false);
  assert.equal(isTransferHiddenRoute("/admin/students/labels?intake=2026-09"), false);
});

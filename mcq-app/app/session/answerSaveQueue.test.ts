import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  answersOnQuestionChange,
  queuePendingAnswer,
  takePendingAnswers,
} from "./[token]/answerSaveQueue.ts";

test("a question number click saves the answer just entered before the next edit", () => {
  let pending = queuePendingAnswer(new Map(), "q1", "4");
  const byNumber = answersOnQuestionChange(pending, 0, 2);
  assert.deepEqual(byNumber.saves, [{ questionId: "q1", value: "4" }]);

  pending = queuePendingAnswer(byNumber.pending, "q3", "9");
  assert.equal(pending.has("q1"), false);
  assert.equal(pending.get("q3"), "9");
});

test("Next saves the latest value, and a fast answer on another question does not erase the first", () => {
  let pending = queuePendingAnswer(new Map(), "q1", "4");
  pending = queuePendingAnswer(pending, "q1", "5");
  const byNext = answersOnQuestionChange(pending, 0, 1);
  assert.deepEqual(byNext.saves, [{ questionId: "q1", value: "5" }]);

  const stayed = answersOnQuestionChange(
    queuePendingAnswer(new Map(), "q1", "4"),
    1,
    1,
  );
  assert.deepEqual(stayed.saves, []);
  assert.equal(stayed.pending.get("q1"), "4");

  const fast = queuePendingAnswer(
    queuePendingAnswer(new Map(), "q1", "4"),
    "q2",
    "8",
  );
  assert.equal(fast.get("q1"), "4");
  assert.equal(fast.get("q2"), "8");
  assert.deepEqual(takePendingAnswers(fast).saves, [
    { questionId: "q1", value: "4" },
    { questionId: "q2", value: "8" },
  ]);
});

test("the exam screen sends a waiting answer before the question changes or the section submits", () => {
  const source = readFileSync(
    new URL("./[token]/SessionExam.tsx", import.meta.url),
    "utf8",
  );
  const goTo = source.slice(
    source.indexOf("function goToQuestion"),
    source.indexOf("if (loading)"),
  );
  const saveAt = goTo.indexOf("answersOnQuestionChange");
  const indexAt = goTo.indexOf("setIndex(bounded)");
  assert.ok(saveAt > -1 && indexAt > saveAt);

  const advance = source.slice(
    source.indexOf("const advanceSection"),
    source.indexOf("useEffect(() => {\n    if (!shouldAutoAdvance"),
  );
  const advanceFlush = advance.indexOf("await flushAnswersRef.current?.()");
  const advanceRpc = advance.indexOf('supabase.rpc("advance_section"');
  assert.ok(advanceFlush > -1 && advanceRpc > advanceFlush);

  const submit = source.slice(
    source.indexOf("const submitExam"),
    source.indexOf("useEffect(() => {\n    if (!shouldAutoSubmitExam"),
  );
  const submitFlush = submit.indexOf("await flushAnswersRef.current?.()");
  const submitRpc = submit.indexOf('supabase.rpc("submit_exam"');
  assert.ok(submitFlush > -1 && submitRpc > submitFlush);
});

// An answer waits briefly so each keystroke is not its own request.
// A later edit replaces only that question. The waiting value is sent when
// the student leaves the question or finishes the section. Clearing it
// without sending is what left filled-in answers blank on the results.

export type AnswerToSave = {
  questionId: string;
  value: string;
};

export function queuePendingAnswer(
  pending: ReadonlyMap<string, string>,
  questionId: string,
  value: string,
): Map<string, string> {
  const next = new Map(pending);
  next.set(questionId, value);
  return next;
}

export function dropPendingAnswer(
  pending: ReadonlyMap<string, string>,
  questionId: string,
): Map<string, string> {
  if (!pending.has(questionId)) return new Map(pending);
  const next = new Map(pending);
  next.delete(questionId);
  return next;
}

export function takePendingAnswers(pending: ReadonlyMap<string, string>): {
  saves: AnswerToSave[];
  pending: Map<string, string>;
} {
  return {
    saves: [...pending.entries()].map(([questionId, value]) => ({
      questionId,
      value,
    })),
    pending: new Map(),
  };
}

/**
 * Question number, Next, and Previous. Staying on the same question keeps
 * the waiting save on its timer.
 */
export function answersOnQuestionChange(
  pending: ReadonlyMap<string, string>,
  fromIndex: number,
  toIndex: number,
): { saves: AnswerToSave[]; pending: Map<string, string> } {
  if (fromIndex === toIndex) {
    return { saves: [], pending: new Map(pending) };
  }
  return takePendingAnswers(pending);
}

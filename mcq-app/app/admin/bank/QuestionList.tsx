import { T, TText } from "@/app/admin/T";
import Link from "next/link";

import { QuestionInstructionBlock } from "@/components/QuestionInstructionBlock";
import { MathText } from "@/components/MathText";
import { resolveInstructionPair, topicLineKey, type TopicLineLookup } from "@/lib/questionInstruction";
import { textToPlain } from "@/lib/mathText";
import { Button } from "@/components/ui/button";

import { deleteBankQuestion } from "./actions";
import { answerKindLabel } from "./bankValidation";
import { DeleteBankQuestionButton } from "./DeleteBankQuestionButton";
import type { BankQuestionRow } from "./loadBank";
import type { SubjectId } from "./subjects";

function preview(question: BankQuestionRow): string {
  const answer = textToPlain(question.correct_answer?.trim() ?? "");
  if (question.type === "radio") return answer ? `Correct: ${answer}` : "No correct choice yet";
  if (question.type === "numeric" || question.type === "fraction") {
    return answer ? `Answer: ${answer}` : "No answer yet";
  }
  if (question.type === "text") return "Written answer";
  return answer;
}

export function QuestionList({
  questions,
  editHref,
  returnTo,
  topicLines = {},
  emptyLabel = "No questions in this topic yet.",
}: {
  questions: BankQuestionRow[];
  editHref: (id: string) => string;
  returnTo: string;
  topicLines?: TopicLineLookup;
  emptyLabel?: string;
}) {
  if (questions.length === 0) {
    return <p className="text-sm text-muted-foreground"><TText text={emptyLabel} /></p>;
  }

  return (
    <ul className="divide-y divide-border">
      {questions.map((question) => {
        const lines = resolveInstructionPair(
          question.instruction_en,
          question.instruction_zh,
          topicLines[topicLineKey(question.subject, question.category)],
        );
        return (
        <li
          key={question.id}
          className="flex flex-col gap-4 py-5 sm:flex-row sm:items-start sm:justify-between"
        >
          <div className="min-w-0 space-y-2">
            <QuestionInstructionBlock
              subject={question.subject}
              category={question.category}
              type={question.type}
              instructionEn={lines.en}
              instructionZh={lines.zh}
              explainsFormat={question.instruction_explains_format === true}
            />
            <p className="text-base text-foreground">
              <MathText
                text={question.question_text}
                subject={question.subject}
                category={question.category}
              />
            </p>
            <p className="text-sm text-muted-foreground">
              <TText text={answerKindLabel(question.type)} />
              {" · "}
              <TText text={preview(question)} />
              {question.image_url ? (
                <>
                  {" · "}
                  <T id="shell.copy.fileAttached" />
                </>
              ) : null}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button asChild variant="outline" className="h-12 px-4 text-base">
              <Link href={editHref(question.id)}><T id="shell.copy.edit" /></Link>
            </Button>
            <DeleteBankQuestionButton
              id={question.id}
              returnTo={returnTo}
              action={deleteBankQuestion}
            />
          </div>
        </li>
        );
      })}
    </ul>
  );
}

export function questionEditHref(subject: SubjectId, topic: string, id: string) {
  return `/admin/bank/${subject}/${encodeURIComponent(topic)}/${id}/edit`;
}

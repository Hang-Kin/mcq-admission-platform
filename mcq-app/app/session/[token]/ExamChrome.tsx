"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ReactNode } from "react";

import { publicQuestionImagePath } from "@/app/admin/questions/questionImages";
import { QuestionInstructionBlock } from "@/components/QuestionInstructionBlock";
import { MathText } from "@/components/MathText";
import { cn } from "@/lib/utils";

import {
  canFinishSection,
  canSubmitExam,
  isBlankAnswer,
  isMathOrChineseSection,
  unansweredCount,
  type SessionQuestion,
} from "./examProgress";
import { ExamCopy } from "./ExamCopy";
import { FractionAnswerFields } from "./FractionAnswerFields";
import {
  examLabels,
  examLabelsZh,
  finishSectionButtonCopy,
  questionJumpCopy,
  questionProgressCopy,
  translateExamText,
  unansweredCountCopy,
} from "./labels.js";
import type { ExamSectionState } from "./sectionSession";

const touchButton =
  "h-auto min-h-11 touch-manipulation whitespace-normal px-4 py-2 text-center text-base";
const answerField = "h-11 min-h-11 text-base md:text-base";

type ExamChromeProps = {
  questions: SessionQuestion[];
  index: number;
  answers: Record<string, string>;
  section: ExamSectionState | null;
  remainingLabel: string;
  autosaveLabel: string;
  sectionNotice: string | null;
  advanceBusy: boolean;
  submitBusy: boolean;
  finishConfirmOpen: boolean;
  submitConfirmOpen: boolean;
  fraction: {
    numerator: string;
    denominator: string;
    message: string | null;
  } | null;
  onSelectQuestion: (index: number) => void;
  onPrevious: () => void;
  onNext: () => void;
  onAnswer: (questionId: string, value: string) => void;
  onFractionPart: (part: "numerator" | "denominator", value: string) => void;
  onOpenFinish: () => void;
  onOpenSubmit: () => void;
  onCancelFinish: () => void;
  onCancelSubmit: () => void;
  onConfirmFinish: () => void;
  onConfirmSubmit: () => void;
};

function optionList(options: unknown): string[] {
  if (Array.isArray(options)) {
    return options.map((option) => String(option)).filter((option) => option.length > 0);
  }
  if (typeof options === "string") {
    try {
      return optionList(JSON.parse(options));
    } catch {
      return [];
    }
  }
  return [];
}

function sanitizeNumeric(value: string) {
  let next = value.replace(/[^0-9.-]/g, "");
  const minus = next.startsWith("-") ? "-" : "";
  next = next.replace(/-/g, "");
  const parts = next.split(".");
  if (parts.length > 1) {
    next = `${parts[0]}.${parts.slice(1).join("")}`;
  }
  return minus + next;
}

function ConfirmDialog({
  titleId,
  title,
  body,
  extra,
  unanswered,
  cancelLabel,
  confirmLabel,
  busy,
  onCancel,
  onConfirm,
}: {
  titleId: string;
  title: ReactNode;
  body: ReactNode;
  extra: ReactNode | null;
  unanswered: ReactNode | null;
  cancelLabel: ReactNode;
  confirmLabel: ReactNode;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 p-4 sm:items-center sm:p-6">
      <Card
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md"
      >
        <CardHeader>
          <CardTitle id={titleId} className="text-xl leading-snug">
            {title}
          </CardTitle>
          <CardDescription className="text-base leading-relaxed text-foreground">
            {body}
          </CardDescription>
          {extra ? (
            <p className="text-base leading-relaxed text-foreground">{extra}</p>
          ) : null}
          {unanswered ? (
            <p className="text-base font-medium text-foreground">{unanswered}</p>
          ) : null}
        </CardHeader>
        <CardFooter className="grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="outline"
            className={touchButton}
            disabled={busy}
            autoFocus
            onClick={onCancel}
          >
            {cancelLabel}
          </Button>
          <Button type="button" className={touchButton} disabled={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}

export function ExamChrome({
  questions,
  index,
  answers,
  section,
  remainingLabel,
  autosaveLabel,
  sectionNotice,
  advanceBusy,
  submitBusy,
  finishConfirmOpen,
  submitConfirmOpen,
  fraction,
  onSelectQuestion,
  onPrevious,
  onNext,
  onAnswer,
  onFractionPart,
  onOpenFinish,
  onOpenSubmit,
  onCancelFinish,
  onCancelSubmit,
  onConfirmFinish,
  onConfirmSubmit,
}: ExamChromeProps) {
  const question = questions[index];
  if (!question) return null;

  const total = questions.length;
  const hasSection = section !== null;
  const showFinish = canFinishSection(index, total, hasSection);
  const showSubmit = canSubmitExam(index, total, hasSection);
  const missingCount = unansweredCount(questions, answers);
  const missingCopy =
    isMathOrChineseSection(section, questions) && missingCount > 0
      ? unansweredCountCopy(missingCount)
      : null;
  const showMissingReminder = missingCopy !== null;
  const unansweredCopy = showMissingReminder
    ? null
    : unansweredCountCopy(missingCount);
  const unanswered = unansweredCopy ? (
    <ExamCopy en={unansweredCopy.en} zh={unansweredCopy.zh} />
  ) : null;
  const progress = questionProgressCopy(index + 1, total);
  const finishCopy = section ? finishSectionButtonCopy(section.label) : null;
  const options = optionList(question.options);
  const value = answers[question.id] ?? "";
  const locked = advanceBusy;

  return (
    <main className="-mx-5 -my-10 flex min-h-svh min-w-0 flex-col sm:-mx-8">
      <header className="sticky top-0 z-20 border-b border-border bg-background px-5 py-4 sm:px-8">
        <div className="mx-auto w-full max-w-3xl">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            {section ? (
              <p className="break-words text-base font-medium text-primary">
                {section.label}
              </p>
            ) : null}
            <p className="text-sm text-muted-foreground">
              <ExamCopy en={progress.en} zh={progress.zh} />
            </p>
          </div>
          <p className="shrink-0 text-2xl font-medium tabular-nums text-primary sm:text-3xl">
            <span className="sr-only"><ExamCopy en={examLabels.timeRemaining} zh={examLabelsZh.timeRemaining} /> </span>
            {remainingLabel}
          </p>
        </div>
        <p className="mt-2 min-h-5 break-words text-sm text-muted-foreground">
          {autosaveLabel ? <ExamCopy en={autosaveLabel} zh={translateExamText(autosaveLabel)} /> : null}
        </p>
        <nav
          aria-labelledby="exam-question-nav"
          className="mt-3 flex max-h-40 flex-wrap gap-2 overflow-y-auto overscroll-contain"
        >
          <span id="exam-question-nav" className="sr-only">
            <ExamCopy en={examLabels.questions} zh={examLabelsZh.questions} />
          </span>
          {questions.map((item, itemIndex) => {
            const current = itemIndex === index;
            const answered = !isBlankAnswer(answers[item.id]);
            const jump = questionJumpCopy(itemIndex + 1, answered);
            return (
              <button
                key={item.id}
                type="button"
                aria-current={current ? "true" : undefined}
                disabled={locked}
                onClick={() => onSelectQuestion(itemIndex)}
                className={cn(
                  "inline-flex h-11 min-h-11 min-w-11 touch-manipulation items-center justify-center rounded-md border px-2 text-base font-medium tabular-nums",
                  "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                  "disabled:pointer-events-none disabled:opacity-50",
                  current
                    ? "border-primary bg-primary text-primary-foreground"
                    : answered
                      ? "border-primary bg-secondary text-secondary-foreground"
                      : "border-border bg-background text-foreground",
                )}
              >
                <span className="sr-only">
                  <ExamCopy en={jump.en} zh={jump.zh} />
                </span>
                <span aria-hidden="true">{itemIndex + 1}</span>
              </button>
            );
          })}
        </nav>
        </div>
      </header>

      <div className="min-w-0 flex-1 px-5 py-5 sm:px-8 sm:py-6">
        <div className="mx-auto w-full max-w-3xl">
        {sectionNotice ? (
          <p className="mb-4 break-words text-base text-muted-foreground">
            <ExamCopy en={sectionNotice} zh={translateExamText(sectionNotice)} />
          </p>
        ) : null}
        <Card className="w-full">
          <CardHeader className="p-5 sm:p-6">
            <QuestionInstructionBlock
              subject={question.subject}
              category={question.category}
              type={question.type}
              instructionEn={question.instruction_en}
              instructionZh={question.instruction_zh}
              explainsFormat={question.instruction_explains_format === true}
              className="mb-4"
            />
            <CardTitle className="break-words text-lg font-medium leading-relaxed sm:text-xl">
              <MathText
                text={question.question_text}
                subject={question.subject}
                category={question.category}
                className="whitespace-pre-wrap break-words"
              />
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 px-5 pb-5 sm:px-6 sm:pb-6">
            {question.image_url && publicQuestionImagePath(question.image_url) ? (
              // Public bucket URL from start_session. Loaded directly so it does not need a Next image host.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={question.image_url}
                alt=""
                className="mx-auto h-auto max-h-96 w-full max-w-full rounded-md object-contain"
              />
            ) : null}
            {question.type === "radio" ? (
              <fieldset className="space-y-3">
                <legend className="sr-only"><ExamCopy en={examLabels.chooseAnswer} zh={examLabelsZh.chooseAnswer} /></legend>
                {options.map((option) => {
                  const id = `${question.id}-${option}`;
                  const selected = value === option;
                  return (
                    <label
                      key={option}
                      htmlFor={id}
                      className={cn(
                        "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md border px-4 py-3 text-base leading-relaxed",
                        "focus-within:ring-1 focus-within:ring-ring",
                        selected
                          ? "border-primary bg-secondary text-secondary-foreground ring-1 ring-primary"
                          : "border-border bg-background",
                      )}
                    >
                      <input
                        id={id}
                        type="radio"
                        name={question.id}
                        value={option}
                        checked={selected}
                        disabled={locked}
                        onChange={() => onAnswer(question.id, option)}
                        className="size-5 shrink-0"
                      />
                      <span className="min-w-0 flex-1 break-words">
                        <MathText
                          text={option}
                          subject={question.subject}
                          category={question.category}
                          className="whitespace-pre-wrap break-words"
                        />
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            ) : null}

            {question.type === "numeric" ? (
              <div className="space-y-2">
                <Label htmlFor="numeric-answer" className="text-base">
                  <ExamCopy en={examLabels.numericAnswer} zh={examLabelsZh.numericAnswer} />
                </Label>
                <Input
                  id="numeric-answer"
                  inputMode="decimal"
                  autoComplete="off"
                  value={value}
                  disabled={locked}
                  className={answerField}
                  onChange={(event) =>
                    onAnswer(question.id, sanitizeNumeric(event.target.value))
                  }
                />
              </div>
            ) : null}

            {question.type === "fraction" && fraction ? (
              <FractionAnswerFields
                numerator={fraction.numerator}
                denominator={fraction.denominator}
                message={fraction.message}
                disabled={locked}
                onNumeratorChange={(next) => onFractionPart("numerator", next)}
                onDenominatorChange={(next) => onFractionPart("denominator", next)}
              />
            ) : null}

            {question.type === "text" ? (
              <div className="space-y-2">
                <Label htmlFor="text-answer" className="text-base">
                  <ExamCopy en={examLabels.textAnswer} zh={examLabelsZh.textAnswer} />
                </Label>
                <textarea
                  id="text-answer"
                  value={value}
                  disabled={locked}
                  onChange={(event) => onAnswer(question.id, event.target.value)}
                  className="min-h-32 w-full break-words rounded-md border border-input bg-background px-3 py-3 text-base text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>
            ) : null}
          </CardContent>
        </Card>
        </div>
      </div>

      <footer className="sticky bottom-0 z-20 mt-auto border-t border-border bg-background px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-8">
        <div className="mx-auto w-full max-w-3xl">
        <div className="grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="outline"
            className={touchButton}
            disabled={index === 0 || locked}
            onClick={onPrevious}
          >
            <ExamCopy en={examLabels.previous} zh={examLabelsZh.previous} />
          </Button>
          <Button
            type="button"
            variant="outline"
            className={touchButton}
            disabled={index >= total - 1 || locked}
            onClick={onNext}
          >
            <ExamCopy en={examLabels.next} zh={examLabelsZh.next} />
          </Button>
        </div>
        {showFinish && section ? (
          <div className="mt-3 w-full">
            <Button
              type="button"
              className={cn(touchButton, "w-full")}
              disabled={locked}
              onClick={onOpenFinish}
            >
              {locked ? (
                <ExamCopy en={examLabels.finishing} zh={examLabelsZh.finishing} />
              ) : finishCopy ? (
                <ExamCopy en={finishCopy.en} zh={finishCopy.zh} />
              ) : null}
            </Button>
          </div>
        ) : null}
        {showSubmit ? (
          <div className="mt-3 w-full">
            <Button
              type="button"
              className={cn(touchButton, "w-full")}
              disabled={submitBusy}
              onClick={onOpenSubmit}
            >
              {submitBusy ? (
                <ExamCopy en={examLabels.submitting} zh={examLabelsZh.submitting} />
              ) : (
                <ExamCopy en={examLabels.submitExam} zh={examLabelsZh.submitExam} />
              )}
            </Button>
          </div>
        ) : null}
        </div>
      </footer>

      {finishConfirmOpen && showFinish && section ? (
        <ConfirmDialog
          titleId="finish-section-title"
          title={
            showMissingReminder ? (
              <ExamCopy en={examLabels.missingTitle} zh={examLabelsZh.missingTitle} />
            ) : (
              <ExamCopy en={examLabels.finishTitle} zh={examLabelsZh.finishTitle} />
            )
          }
          body={
            showMissingReminder ? (
              <ExamCopy en={missingCopy.en} zh={missingCopy.zh} />
            ) : (
              <ExamCopy en={examLabels.finishBody} zh={examLabelsZh.finishBody} />
            )
          }
          extra={
            showMissingReminder ? (
              <>
                <ExamCopy en={examLabels.missingHint} zh={examLabelsZh.missingHint} />
                {section.isLast ? (
                  <>
                    {" "}
                    <ExamCopy
                      en={examLabels.finishSubmitsExam}
                      zh={examLabelsZh.finishSubmitsExam}
                    />
                  </>
                ) : null}
              </>
            ) : section.isLast ? (
              <ExamCopy en={examLabels.finishSubmitsExam} zh={examLabelsZh.finishSubmitsExam} />
            ) : null
          }
          unanswered={unanswered}
          cancelLabel={
            showMissingReminder ? (
              <ExamCopy en={examLabels.goBack} zh={examLabelsZh.goBack} />
            ) : (
              <ExamCopy en={examLabels.cancel} zh={examLabelsZh.cancel} />
            )
          }
          confirmLabel={
            advanceBusy ? (
              <ExamCopy en={examLabels.finishing} zh={examLabelsZh.finishing} />
            ) : showMissingReminder ? (
              <ExamCopy en={examLabels.submitAnyway} zh={examLabelsZh.submitAnyway} />
            ) : (
              <ExamCopy en={examLabels.finishNow} zh={examLabelsZh.finishNow} />
            )
          }
          busy={advanceBusy}
          onCancel={onCancelFinish}
          onConfirm={onConfirmFinish}
        />
      ) : null}

      {submitConfirmOpen && showSubmit ? (
        <ConfirmDialog
          titleId="submit-exam-title"
          title={<ExamCopy en={examLabels.submitTitle} zh={examLabelsZh.submitTitle} />}
          body={<ExamCopy en={examLabels.submitBody} zh={examLabelsZh.submitBody} />}
          extra={null}
          unanswered={unanswered}
          cancelLabel={<ExamCopy en={examLabels.cancel} zh={examLabelsZh.cancel} />}
          confirmLabel={submitBusy ? <ExamCopy en={examLabels.submitting} zh={examLabelsZh.submitting} /> : <ExamCopy en={examLabels.submitNow} zh={examLabelsZh.submitNow} />}
          busy={submitBusy}
          onCancel={onCancelSubmit}
          onConfirm={onConfirmSubmit}
        />
      ) : null}
    </main>
  );
}

"use client";

import type { ReactNode } from "react";

import { MathText } from "@/components/MathText";
import { cn } from "@/lib/utils";
import {
  buildInstructionView,
  instructionViewIsEmpty,
  type AnswerType,
} from "@/lib/questionInstruction";

const instructionText =
  "break-words text-lg font-medium leading-relaxed text-foreground sm:text-xl";
const formatText =
  "break-words text-lg font-medium leading-relaxed text-secondary-foreground sm:text-xl";

export function BilingualLabel({
  en,
  zh,
  className,
}: {
  en: string;
  zh: string;
  className?: string;
}) {
  return (
    <span className={className}>
      <span className="block">{en}</span>
      <span className="block">{zh}</span>
    </span>
  );
}

function Line({
  text,
  subject,
  category,
  className,
}: {
  text: string;
  subject?: string | null;
  category?: string | null;
  className: string;
}) {
  return (
    <p className={className}>
      <MathText
        text={text}
        subject={subject}
        category={category}
        className="whitespace-pre-wrap break-words"
      />
    </p>
  );
}

export function QuestionInstructionBlock({
  subject,
  category,
  type,
  instructionEn,
  instructionZh,
  explainsFormat,
  className,
}: {
  subject?: string | null;
  category?: string | null;
  type?: string | null;
  instructionEn?: string | null;
  instructionZh?: string | null;
  explainsFormat?: boolean | null;
  className?: string;
}) {
  const view = buildInstructionView({
    instructionEn,
    instructionZh,
    type,
    explainsFormat,
  });
  if (instructionViewIsEmpty(view)) return null;

  return (
    <div data-question-instruction="" className={cn("min-w-0 space-y-2", className)}>
      {view.instructionEn ? (
        <Line
          text={view.instructionEn}
          subject={subject}
          category={category}
          className={instructionText}
        />
      ) : null}
      {view.instructionZh ? (
        <Line
          text={view.instructionZh}
          subject={subject}
          category={category}
          className={instructionText}
        />
      ) : null}
      {view.formatEn || view.formatZh ? (
        <div className="min-w-0 space-y-1 rounded-md bg-secondary px-3 py-2">
          {view.formatEn ? (
            <Line
              text={view.formatEn}
              subject={subject}
              category={category}
              className={formatText}
            />
          ) : null}
          {view.formatZh ? (
            <Line
              text={view.formatZh}
              subject={subject}
              category={category}
              className={formatText}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function PreviewControl({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden="true" className="space-y-3">
      {children}
    </div>
  );
}

const quietField =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-base text-muted-foreground";

export function QuestionInstructionPreview({
  subject,
  category,
  type,
  instructionEn,
  instructionZh,
  explainsFormat = false,
  questionText,
  options,
}: {
  subject?: string | null;
  category?: string | null;
  type?: string | null;
  instructionEn?: string | null;
  instructionZh?: string | null;
  explainsFormat?: boolean | null;
  questionText: string;
  options?: string[];
}) {
  const choices = (options ?? []).map((option) => option.trim()).filter(Boolean);
  const previewType: AnswerType | "other" =
    type === "radio" || type === "numeric" || type === "text" || type === "fraction"
      ? type
      : "other";

  return (
    <div className="min-w-0 space-y-3 rounded-md border border-border bg-background p-4">
      <p className="text-sm text-muted-foreground">
        <span className="block">Student view</span>
        <span className="block">學生畫面</span>
      </p>
      <QuestionInstructionBlock
        subject={subject}
        category={category}
        type={type}
        instructionEn={instructionEn}
        instructionZh={instructionZh}
        explainsFormat={explainsFormat}
      />
      <div className={instructionText}>
        {questionText.trim() ? (
          <MathText
            text={questionText}
            subject={subject}
            category={category}
            className="whitespace-pre-wrap break-words"
          />
        ) : (
          <p className="text-base font-normal text-muted-foreground">
            <span className="block">The question text appears here.</span>
            <span className="block">題目內容顯示在這裡。</span>
          </p>
        )}
      </div>
      <PreviewControl>
        {previewType === "radio" ? (
          <div className="space-y-2">
            {(choices.length > 0 ? choices : ["A", "B"]).map((option) => (
              <div
                key={option}
                className="flex min-h-11 items-center gap-3 rounded-md border border-border px-4 py-3 text-base"
              >
                <span className="size-5 shrink-0 rounded-full border border-border" />
                <span className="min-w-0 break-words">{option}</span>
              </div>
            ))}
          </div>
        ) : null}
        {previewType === "numeric" ? <div className={cn(quietField, "h-11")} /> : null}
        {previewType === "fraction" ? (
          <div className="grid grid-cols-2 gap-3">
            <div className={cn(quietField, "h-11")} />
            <div className={cn(quietField, "h-11")} />
          </div>
        ) : null}
        {previewType === "text" ? <div className={cn(quietField, "min-h-24")} /> : null}
      </PreviewControl>
    </div>
  );
}

"use client";

import { useState } from "react";

import { BilingualLabel, QuestionInstructionPreview } from "@/components/QuestionInstructionBlock";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  fractionFormatWarning,
  instructionLength,
  INSTRUCTION_MAX,
  resolveInstructionLine,
  topicLineKey,
  type TopicLineLookup,
} from "@/lib/questionInstruction";

import type { SubjectId } from "./subjects";

const fieldClass =
  "w-full rounded-md border border-input bg-background px-3 py-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

type AnswerKind = "choice" | "number" | "fraction" | "text";

function typeFromKind(kind: AnswerKind): string {
  if (kind === "number") return "numeric";
  if (kind === "fraction") return "fraction";
  if (kind === "text") return "text";
  return "radio";
}

export function QuestionLineSection({
  subject,
  topic,
  topicLines,
  kind,
  questionText,
  options,
  instructionEn,
  instructionZh,
  explainsFormat,
  onInstructionEn,
  onInstructionZh,
  onExplainsFormat,
  onReset,
  initiallyOpen,
}: {
  subject: SubjectId;
  topic: string;
  topicLines: TopicLineLookup;
  kind: AnswerKind;
  questionText: string;
  options: string[];
  instructionEn: string;
  instructionZh: string;
  explainsFormat: boolean;
  onInstructionEn: (value: string) => void;
  onInstructionZh: (value: string) => void;
  onExplainsFormat: (value: boolean) => void;
  onReset: () => void;
  initiallyOpen: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const inherited = topicLines[topicLineKey(subject, topic)];
  const topicEn = inherited?.en ?? "";
  const topicZh = inherited?.zh ?? "";
  const answerType = typeFromKind(kind);
  const hasOverride = instructionEn.trim() !== "" || instructionZh.trim() !== "";
  const resolvedEn = resolveInstructionLine(instructionEn, topicEn);
  const resolvedZh = resolveInstructionLine(instructionZh, topicZh);
  const warning = fractionFormatWarning({
    type: answerType,
    overrideEn: instructionEn,
    overrideZh: instructionZh,
    explainsFormat,
  });

  return (
    <details
      className="rounded-md border border-border px-4 py-3"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="cursor-pointer text-base font-medium text-foreground">
        <BilingualLabel en="Question line (optional)" zh="題目說明（可留空）" />
      </summary>
      <div className="mt-4 flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">
          <span className="block">
            Leave a box empty to use that language&apos;s topic line. The answer-format line is added from the answer type.
          </span>
          <span className="block">留空即使用該語言的課題說明。作答格式會按答案類型加上。</span>
        </p>
        <div className="flex flex-col gap-2">
          <Label htmlFor="instruction_en">
            <BilingualLabel en="English line" zh="英文說明" />
          </Label>
          <textarea
            id="instruction_en"
            value={instructionEn}
            maxLength={INSTRUCTION_MAX}
            placeholder={topicEn || "No topic line"}
            onChange={(event) => onInstructionEn(event.target.value)}
            className={`${fieldClass} min-h-20`}
          />
          <p className="text-sm text-muted-foreground">
            {instructionLength(instructionEn.trim())}/{INSTRUCTION_MAX}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="instruction_zh">
            <BilingualLabel en="Traditional Chinese line" zh="中文說明" />
          </Label>
          <textarea
            id="instruction_zh"
            value={instructionZh}
            maxLength={INSTRUCTION_MAX}
            placeholder={topicZh || "沒有課題說明"}
            onChange={(event) => onInstructionZh(event.target.value)}
            className={`${fieldClass} min-h-20`}
          />
          <p className="text-sm text-muted-foreground">
            {instructionLength(instructionZh.trim())}/{INSTRUCTION_MAX}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" className="h-12 px-4 text-base" onClick={onReset}>
            <BilingualLabel en="Reset to topic default" zh="回復課題預設" />
          </Button>
        </div>
        <label className="flex min-h-11 items-start gap-3 text-base">
          <input
            type="checkbox"
            className="mt-1 size-5 shrink-0"
            checked={explainsFormat}
            onChange={(event) => onExplainsFormat(event.target.checked)}
          />
          <BilingualLabel
            en="My line already explains the answer format"
            zh="我的說明已包含作答格式"
          />
        </label>
        {answerType === "fraction" ? (
          <p className="text-sm text-foreground">
            <span className="block">
              Students are always told to answer a fraction as a/b in simplest form. A mixed number such as 2 1/8 is not accepted.
            </span>
            <span className="block">
              分數題一律告訴學生以 a/b 最簡分數作答。不可輸入帶分數，例如 2 1/8。
            </span>
          </p>
        ) : null}
        {warning ? <p className="text-sm text-destructive">{warning}</p> : null}
        <QuestionInstructionPreview
          subject={subject}
          category={topic}
          type={answerType}
          instructionEn={resolvedEn}
          instructionZh={resolvedZh}
          explainsFormat={explainsFormat && hasOverride}
          questionText={questionText}
          options={kind === "choice" ? options : undefined}
        />
      </div>
    </details>
  );
}

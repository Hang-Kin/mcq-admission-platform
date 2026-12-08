"use client";

import { useState, type FormEvent } from "react";

import { BilingualLabel, QuestionInstructionPreview } from "@/components/QuestionInstructionBlock";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  defaultPreviewType,
  instructionLength,
  INSTRUCTION_MAX,
  parseInstructionField,
  type AnswerType,
} from "@/lib/questionInstruction";

import { saveTopicInstruction } from "./actions";
import type { TopicLineDraft } from "../bank/loadTopicLines";

const fieldClass =
  "min-h-20 w-full rounded-md border border-input bg-background px-3 py-3 text-base text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

const PREVIEW_TYPES: Array<{ id: AnswerType; en: string; zh: string }> = [
  { id: "radio", en: "Choice", zh: "選擇" },
  { id: "numeric", en: "Number", zh: "數字" },
  { id: "fraction", en: "Fraction", zh: "分數" },
  { id: "text", en: "Written answer", zh: "文字" },
];

function sampleQuestion(subject: string, type: AnswerType): string {
  if (type === "fraction") return "1/2 + 1/4 =";
  if (subject === "Chinese") return "＿＿＿。";
  if (type === "radio") return "9 + 9 =";
  return "9 + 9 =";
}

function TopicLineCard({ topic }: { topic: TopicLineDraft }) {
  const [instructionEn, setInstructionEn] = useState(topic.instructionEn);
  const [instructionZh, setInstructionZh] = useState(topic.instructionZh);
  const [previewType, setPreviewType] = useState<AnswerType>(
    defaultPreviewType(topic.subject, topic.category),
  );
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    const en = parseInstructionField(instructionEn);
    if (!en.ok) {
      setError(en.error);
      return;
    }
    const zh = parseInstructionField(instructionZh);
    if (!zh.ok) {
      setError(zh.error);
      return;
    }
    const formData = new FormData();
    formData.set("subject", topic.subject);
    formData.set("category", topic.category);
    formData.set("instruction_en", instructionEn);
    formData.set("instruction_zh", instructionZh);
    setIsSubmitting(true);
    try {
      const result = await saveTopicInstruction(formData);
      if (result?.error) {
        setError(result.error);
        return;
      }
      setSuccess("Saved. 已儲存。");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-md border border-border p-4">
      <div>
        <h3 className="text-lg text-foreground">{topic.category}</h3>
        <p className="text-sm text-muted-foreground">{topic.subject}</p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${topic.subject}-${topic.category}-en`}>
          <BilingualLabel en="English line" zh="英文說明" />
        </Label>
        <textarea
          id={`${topic.subject}-${topic.category}-en`}
          value={instructionEn}
          maxLength={INSTRUCTION_MAX}
          onChange={(event) => setInstructionEn(event.target.value)}
          className={fieldClass}
        />
        <p className="text-sm text-muted-foreground">
          {instructionLength(instructionEn.trim())}/{INSTRUCTION_MAX}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${topic.subject}-${topic.category}-zh`}>
          <BilingualLabel en="Traditional Chinese line" zh="中文說明" />
        </Label>
        <textarea
          id={`${topic.subject}-${topic.category}-zh`}
          value={instructionZh}
          maxLength={INSTRUCTION_MAX}
          onChange={(event) => setInstructionZh(event.target.value)}
          className={fieldClass}
        />
        <p className="text-sm text-muted-foreground">
          {instructionLength(instructionZh.trim())}/{INSTRUCTION_MAX}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${topic.subject}-${topic.category}-preview`}>
          <BilingualLabel en="Preview as" zh="預覽類型" />
        </Label>
        <select
          id={`${topic.subject}-${topic.category}-preview`}
          value={previewType}
          onChange={(event) => setPreviewType(event.target.value as AnswerType)}
          className="h-12 rounded-md border border-input bg-background px-3 text-base text-foreground"
        >
          {PREVIEW_TYPES.map((item) => (
            <option key={item.id} value={item.id}>
              {item.en} / {item.zh}
            </option>
          ))}
        </select>
      </div>
      <QuestionInstructionPreview
        subject={topic.subject}
        category={topic.category}
        type={previewType}
        instructionEn={instructionEn}
        instructionZh={instructionZh}
        questionText={sampleQuestion(topic.subject, previewType)}
      />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {success ? (
        <p className="text-sm text-primary" role="status">
          {success}
        </p>
      ) : null}
      <Button type="submit" className="h-12 px-5 text-base" disabled={isSubmitting}>
        <BilingualLabel
          en={isSubmitting ? "Saving…" : "Save this line"}
          zh={isSubmitting ? "儲存中…" : "儲存這行"}
        />
      </Button>
    </form>
  );
}

export function TopicLinesForm({ topics }: { topics: TopicLineDraft[] }) {
  if (topics.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        <span className="block">No topics yet. Add a question in a topic, then its line appears here.</span>
        <span className="block">尚未有課題。在課題中新增題目後，說明會出現在這裡。</span>
      </p>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      {topics.map((topic) => (
        <TopicLineCard key={`${topic.subject}-${topic.category}`} topic={topic} />
      ))}
    </div>
  );
}

import { createClient } from "@/lib/supabase/server";
import {
  isMissingInstructionColumn,
  sortTopicRows,
  topicLineKey,
  trimLine,
  trimToNull,
  type TopicLineLookup,
} from "@/lib/questionInstruction";

import { isMissingSchema } from "./schemaError";
import { isRealTopic, parseSubject, type SubjectId } from "./subjects";

type Client = Awaited<ReturnType<typeof createClient>>;

export function topicLinesFromRows(
  rows: Array<{
    subject?: string | null;
    category?: string | null;
    instruction_en?: string | null;
    instruction_zh?: string | null;
  }>,
): TopicLineLookup {
  const lookup: Record<string, { en: string | null; zh: string | null }> = {};
  for (const row of rows) {
    const subject = trimLine(row.subject);
    const category = trimLine(row.category);
    if (!subject || !category) continue;
    lookup[topicLineKey(subject, category)] = {
      en: trimToNull(row.instruction_en),
      zh: trimToNull(row.instruction_zh),
    };
  }
  return lookup;
}

export async function loadTopicLineLookup(supabase: Client): Promise<TopicLineLookup> {
  const result = await supabase
    .from("topic_instruction_lines")
    .select("subject, category, instruction_en, instruction_zh");
  if (result.error || !result.data) return {};
  return topicLinesFromRows(result.data);
}

export type TopicLineDraft = {
  subject: SubjectId;
  category: string;
  instructionEn: string;
  instructionZh: string;
};

export async function loadTopicLineDrafts(): Promise<
  | { status: "missing"; topics: TopicLineDraft[] }
  | { status: "failed"; topics: TopicLineDraft[] }
  | { status: "ready"; topics: TopicLineDraft[] }
> {
  const supabase = await createClient();
  const [linesResult, questionsResult] = await Promise.all([
    supabase
      .from("topic_instruction_lines")
      .select("subject, category, instruction_en, instruction_zh"),
    supabase.from("questions").select("subject, category").in("subject", ["Math", "Chinese"]),
  ]);

  if (
    isMissingSchema(linesResult.error) ||
    isMissingInstructionColumn(linesResult.error?.message)
  ) {
    return { status: "missing", topics: [] };
  }
  if (linesResult.error) return { status: "failed", topics: [] };

  const topics = new Map<string, TopicLineDraft>();
  for (const row of linesResult.data ?? []) {
    const subject = parseSubject(row.subject);
    const category = trimLine(row.category);
    if (!subject || !isRealTopic(category)) continue;
    topics.set(topicLineKey(subject, category), {
      subject,
      category,
      instructionEn: trimLine(row.instruction_en),
      instructionZh: trimLine(row.instruction_zh),
    });
  }

  if (!questionsResult.error) {
    for (const row of questionsResult.data ?? []) {
      const subject = parseSubject(row.subject);
      const category = trimLine(row.category);
      if (!subject || !isRealTopic(category)) continue;
      const key = topicLineKey(subject, category);
      if (topics.has(key)) continue;
      topics.set(key, {
        subject,
        category,
        instructionEn: "",
        instructionZh: "",
      });
    }
  }

  return { status: "ready", topics: sortTopicRows([...topics.values()]) };
}

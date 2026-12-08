import { createClient } from "@/lib/supabase/server";
import { isMissingInstructionColumn, type TopicLineLookup } from "@/lib/questionInstruction";

import { isMissingSchema } from "./schemaError";
import { topicLinesFromRows } from "./loadTopicLines";
import {
  questionsPerTopic,
  type SubjectId,
} from "./subjects";
import { type TopicOrderRow } from "./topicOrder";

export type BankQuestionRow = {
  id: string;
  question_text: string;
  category: string | null;
  type: string;
  subject: string | null;
  options: unknown;
  correct_answer: string | null;
  image_url: string | null;
  created_at: string | null;
  instruction_en?: string | null;
  instruction_zh?: string | null;
  instruction_explains_format?: boolean | null;
};

const QUESTION_COLUMNS =
  "id, question_text, category, type, subject, options, correct_answer, image_url, created_at";
const QUESTION_LINE_COLUMNS =
  "instruction_en, instruction_zh, instruction_explains_format";

export async function loadSubjectBank(subject: SubjectId) {
  const supabase = await createClient();
  const [questionsResult, settingsResult, orderResult, linesResult] = await Promise.all([
    selectSubjectQuestions(supabase, subject),
    supabase
      .from("subject_settings")
      .select("questions_per_category")
      .eq("subject", subject)
      .maybeSingle(),
    supabase
      .from("subject_topics")
      .select("category, display_order")
      .eq("subject", subject),
    supabase
      .from("topic_instruction_lines")
      .select("subject, category, instruction_en, instruction_zh")
      .eq("subject", subject),
  ]);
  const topicLines: TopicLineLookup = linesResult.error
    ? {}
    : topicLinesFromRows(linesResult.data ?? []);

  const orders: TopicOrderRow[] = orderResult.error
    ? []
    : (orderResult.data ?? []).map((row) => ({
        category: String(row.category),
        display_order: Number(row.display_order),
      }));

  return {
    missing: isMissingSchema(questionsResult.error),
    loadFailed: Boolean(questionsResult.error) && !isMissingSchema(questionsResult.error),
    questions: (questionsResult.error ? [] : (questionsResult.data ?? [])) as BankQuestionRow[],
    perTopic: questionsPerTopic(settingsResult.data?.questions_per_category),
    orders,
    topicLines,
  };
}

async function selectSubjectQuestions(
  supabase: Awaited<ReturnType<typeof createClient>>,
  subject: SubjectId,
) {
  const withLines = await supabase
    .from("questions")
    .select(`${QUESTION_COLUMNS}, ${QUESTION_LINE_COLUMNS}`)
    .eq("subject", subject)
    .order("created_at", { ascending: true });
  if (withLines.error && isMissingInstructionColumn(withLines.error.message)) {
    return supabase
      .from("questions")
      .select(QUESTION_COLUMNS)
      .eq("subject", subject)
      .order("created_at", { ascending: true });
  }
  return withLines;
}

export async function loadQuestion(id: string) {
  const supabase = await createClient();
  const withLines = await supabase
    .from("questions")
    .select(`${QUESTION_COLUMNS}, ${QUESTION_LINE_COLUMNS}`)
    .eq("id", id)
    .maybeSingle();
  const loaded =
    withLines.error && isMissingInstructionColumn(withLines.error.message)
      ? await supabase.from("questions").select(QUESTION_COLUMNS).eq("id", id).maybeSingle()
      : withLines;

  return {
    missing: isMissingSchema(loaded.error),
    question: (loaded.error ? null : loaded.data) as BankQuestionRow | null,
  };
}

import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";

import { EXAM_MODE_COOKIE, examModeValue, parseExamMode, type ExamMode } from "@/app/admin/examMode";
import { isMissingSchema } from "@/app/admin/students/schemaError";

export const TRANSFER_EXAM_WAITING =
  "Transfer exams are waiting for a database update. Nothing was saved.";

export async function currentExamMode(): Promise<ExamMode> {
  const jar = await cookies();
  return parseExamMode(jar.get(EXAM_MODE_COOKIE)?.value);
}

export async function insertExam(
  supabase: SupabaseClient,
  fields: { name: string; duration_minutes: number },
): Promise<{ id: string } | { error: string }> {
  const mode = await currentExamMode();
  const withMode = await supabase
    .from("exams")
    .insert({ ...fields, mode: examModeValue(mode) })
    .select("id")
    .single();
  if (!withMode.error && withMode.data) return { id: String(withMode.data.id) };
  if (withMode.error && isMissingSchema(withMode.error)) {
    if (mode === "transfer") return { error: TRANSFER_EXAM_WAITING };
    const plain = await supabase.from("exams").insert(fields).select("id").single();
    if (!plain.error && plain.data) return { id: String(plain.data.id) };
  }
  return { error: "Could not create this exam. You may not have permission." };
}

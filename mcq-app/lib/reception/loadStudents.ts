import type { SupabaseClient } from "@supabase/supabase-js";

import type { ExistingReceptionStudent } from "./importClassify";
import { isMissingReferenceColumn } from "./schema";

export type ReceptionStudent = ExistingReceptionStudent;

type QueryError = { code?: string; message?: string } | null;

function mapStudent(row: Record<string, unknown>): ReceptionStudent | null {
  const id = typeof row.id === "string" ? row.id : "";
  const applicationNumber =
    typeof row.application_number === "string" ? row.application_number.trim() : "";
  if (!id || !applicationNumber) return null;
  return {
    id,
    applicationNumber,
    name: typeof row.name === "string" ? row.name : "",
    chineseName: typeof row.chinese_name === "string" ? row.chinese_name : "",
    intake: typeof row.intake === "string" ? row.intake : "",
    level: typeof row.level === "string" ? row.level : "",
    referenceNo: typeof row.reference_no === "string" ? row.reference_no : null,
  };
}

export async function loadReceptionStudents(
  supabase: SupabaseClient,
): Promise<{ students: ReceptionStudent[]; error: QueryError; waiting: boolean }> {
  const withReference = await supabase
    .from("students")
    .select("id, name, chinese_name, application_number, intake, level, reference_no")
    .order("intake", { ascending: false })
    .order("application_number", { ascending: true });

  if (!withReference.error) {
    return {
      students: (withReference.data ?? []).flatMap((row) => {
        const mapped = mapStudent(row as Record<string, unknown>);
        return mapped ? [mapped] : [];
      }),
      error: null,
      waiting: false,
    };
  }

  if (isMissingReferenceColumn(withReference.error)) {
    return { students: [], error: withReference.error, waiting: true };
  }
  return { students: [], error: withReference.error, waiting: false };
}

export async function findByReferenceNo(
  supabase: SupabaseClient,
  referenceNo: string,
): Promise<{
  students: ReceptionStudent[];
  error: QueryError;
  waiting: boolean;
}> {
  const { data, error } = await supabase
    .from("students")
    .select("id, name, chinese_name, application_number, intake, level, reference_no")
    .eq("reference_no", referenceNo);
  if (error) {
    return { students: [], error, waiting: isMissingReferenceColumn(error) };
  }
  return {
    students: (data ?? []).flatMap((row) => {
      const mapped = mapStudent(row as Record<string, unknown>);
      return mapped ? [mapped] : [];
    }),
    error: null,
    waiting: false,
  };
}

function safeSearch(value: string): string {
  return value.replace(/[%_,]/g, " ").trim();
}

export async function searchReceptionStudents(
  supabase: SupabaseClient,
  query: string,
): Promise<{ students: ReceptionStudent[]; error: QueryError; waiting: boolean }> {
  const trimmed = safeSearch(query);
  if (trimmed === "") return { students: [], error: null, waiting: false };

  const loaded = await loadReceptionStudents(supabase);
  if (loaded.error) return loaded;

  const needle = trimmed.toLowerCase();
  const students = loaded.students.filter((student) => {
    if (student.applicationNumber === trimmed) return true;
    if (student.name.toLowerCase().includes(needle)) return true;
    if (student.chineseName.toLowerCase().includes(needle)) return true;
    return false;
  });
  return { students, error: null, waiting: false };
}

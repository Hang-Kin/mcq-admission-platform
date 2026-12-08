import type { SupabaseClient } from "@supabase/supabase-js";

import { isMissingSchema } from "./schemaError";

export type RosterRecord = {
  id: string;
  name: string | null;
  chinese_name: string | null;
  application_number: string;
  intake: string | null;
  level: string | null;
  created_at: string | null;
};

type QueryError = { code?: string; message?: string } | null;

export async function loadStudentRoster(supabase: SupabaseClient): Promise<{
  students: RosterRecord[];
  levelReady: boolean;
  intakeReady: boolean;
  error: QueryError;
}> {
  const withLevel = await supabase
    .from("students")
    .select("id, name, chinese_name, application_number, intake, level, created_at")
    .order("intake", { ascending: false })
    .order("application_number", { ascending: true });
  if (!isMissingSchema(withLevel.error)) {
    return {
      students: mapRows(withLevel.data, true),
      levelReady: !withLevel.error,
      intakeReady: !withLevel.error,
      error: withLevel.error,
    };
  }

  const withoutLevel = await supabase
    .from("students")
    .select("id, name, chinese_name, application_number, intake, created_at")
    .order("intake", { ascending: false })
    .order("application_number", { ascending: true });
  if (!isMissingSchema(withoutLevel.error)) {
    return {
      students: mapRows(withoutLevel.data, false),
      levelReady: false,
      intakeReady: !withoutLevel.error,
      error: withoutLevel.error,
    };
  }

  const basic = await supabase
    .from("students")
    .select("id, name, application_number, created_at")
    .order("created_at", { ascending: false });
  return {
    students: mapRows(basic.data, false),
    levelReady: false,
    intakeReady: false,
    error: basic.error,
  };
}

function mapRows(data: unknown[] | null, keepLevel: boolean): RosterRecord[] {
  return (data ?? []).map((row) => {
    const record = row as Record<string, unknown>;
    return {
      id: String(record.id ?? ""),
      name: typeof record.name === "string" ? record.name : null,
      chinese_name: typeof record.chinese_name === "string" ? record.chinese_name : null,
      application_number: typeof record.application_number === "string" ? record.application_number : "",
      intake: typeof record.intake === "string" ? record.intake : null,
      level: keepLevel && typeof record.level === "string" ? record.level : null,
      created_at: typeof record.created_at === "string" ? record.created_at : null,
    };
  });
}

export type ExamRecord = {
  id: string;
  name: string | null;
  created_at: string | null;
  mode: string | null;
};

/** Reads exams.mode when the column exists. Lists do not filter on it. */
export async function loadExamRows(supabase: SupabaseClient): Promise<{
  exams: ExamRecord[];
  modeReady: boolean;
  error: QueryError;
}> {
  const withMode = await supabase
    .from("exams")
    .select("id, name, created_at, mode")
    .order("created_at", { ascending: false });
  if (!isMissingSchema(withMode.error)) {
    return {
      exams: mapExams(withMode.data, true),
      modeReady: !withMode.error,
      error: withMode.error,
    };
  }
  const plain = await supabase.from("exams").select("id, name, created_at").order("created_at", { ascending: false });
  return {
    exams: mapExams(plain.data, false),
    modeReady: false,
    error: plain.error,
  };
}

function mapExams(data: unknown[] | null, keepMode: boolean): ExamRecord[] {
  return (data ?? []).map((row) => {
    const record = row as Record<string, unknown>;
    return {
      id: String(record.id ?? ""),
      name: typeof record.name === "string" ? record.name : null,
      created_at: typeof record.created_at === "string" ? record.created_at : null,
      mode: keepMode && typeof record.mode === "string" ? record.mode : null,
    };
  });
}

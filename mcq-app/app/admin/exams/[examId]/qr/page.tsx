import { T } from "@/app/admin/T";
import Link from "next/link";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

import { isHiddenAdminRoute } from "@/app/admin/hiddenRoutes";
import { transferGate } from "@/app/admin/transferGate";
import { studentInMode } from "@/app/admin/examMode";
import { currentExamMode } from "@/app/admin/exams/examInsert";
import { resolveSheetOrigin } from "@/app/admin/exams/labelSheet";
import { loadStudentRoster } from "@/app/admin/students/loadRoster";

import { QrGeneratorClient } from "../../QrGeneratorClient";
import {
  normalizeInstanceStatus,
  type QrStudent,
  type QuestionSetOption,
} from "../../qrTypes";

export const instant = false;

export default async function ExamQrPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const { examId } = await params;
  const held = await transferGate(`/admin/exams/${examId}/qr`);
  if (held) return held;
  if (isHiddenAdminRoute(`/admin/exams/${examId}/qr`)) redirect("/admin");
  const mode = await currentExamMode();
  const supabase = await createClient();

  const { data: exam, error: examError } = await supabase
    .from("exams")
    .select("id, name, duration_minutes")
    .eq("id", examId)
    .single();

  const roster = await loadStudentRoster(supabase);
  const intakeMissing = !roster.intakeReady;
  const studentRows = roster.students.filter((student) => studentInMode(student.level, mode, roster.levelReady));

  const { data: instanceRows } = await supabase
    .from("test_instances")
    .select("student_id, status, access_token")
    .eq("exam_id", examId);

  const { count: sectionCount, error: sectionError } = await supabase
    .from("exam_sections")
    .select("id", { count: "exact", head: true })
    .eq("exam_id", examId);

  const usesSections = !sectionError && (sectionCount ?? 0) > 0;

  const { data: questionRows } = usesSections
    ? { data: [] }
    : await supabase.from("questions").select("question_set");

  const statusByStudent = new Map<string, string>();
  const tokenByStudent = new Map<string, string>();
  for (const instance of instanceRows ?? []) {
    statusByStudent.set(instance.student_id, instance.status);
    if (typeof instance.access_token === "string" && instance.access_token.length > 0) {
      tokenByStudent.set(instance.student_id, instance.access_token);
    }
  }

  const students: QrStudent[] = studentRows.map((student) => ({
    id: student.id,
    name: student.name,
    chineseName: student.chinese_name,
    application_number: student.application_number,
    intake: typeof student.intake === "string" ? student.intake : null,
    level: student.level,
    instanceStatus: normalizeInstanceStatus(statusByStudent.get(student.id)),
    accessToken: tokenByStudent.get(student.id) ?? null,
  }));

  const counts = new Map<string, number>();
  for (const question of questionRows ?? []) {
    const name = question.question_set?.trim();
    if (!name) continue;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const questionSets: QuestionSetOption[] = [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, count]) => ({ name, count }));

  return (
    <main className="space-y-8">
      {examError || !exam ? (
        <h1 className="text-2xl"><T id="shell.copy.examNotFound" /></h1>
      ) : (
        <>
          <header className="space-y-2">
            <p className="text-sm text-muted-foreground">
              <Link href="/admin/exams" className="hover:underline"><T id="shell.group.exams" /></Link>
              {" · "}
              <Link href={`/admin/exams/${exam.id}/timeslots`} className="hover:underline"><T id="shell.item.checklistSittings" /></Link>
            </p>
            <h1 className="text-2xl">{exam.name}</h1>
            <p className="text-sm text-muted-foreground">
              {exam.duration_minutes === 1 ? (
                <T id="shell.copy.oneMinute" />
              ) : (
                <T id="shell.copy.nMinutes" values={{ count: exam.duration_minutes }} />
              )}
            </p>
          </header>
          {intakeMissing ? (
            <p className="rounded-md border border-border bg-muted px-4 py-3 text-sm text-foreground">
              <T id="shell.copy.codesLeave" />
            </p>
          ) : roster.error ? (
            <p className="text-sm text-destructive"><T id="schedule.page.couldNotLoadStudents" /></p>
          ) : (
            <QrGeneratorClient
              examId={exam.id}
              students={students}
              questionSets={questionSets}
              usesSections={usesSections}
              mode={mode}
              sheetOrigin={resolveSheetOrigin(process.env.NEXT_PUBLIC_SITE_URL, "")}
            />
          )}
        </>
      )}
    </main>
  );
}

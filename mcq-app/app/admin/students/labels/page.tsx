import Link from "next/link";

import { T } from "@/app/admin/T";
import { studentInMode } from "@/app/admin/examMode";
import { currentExamMode } from "@/app/admin/exams/examInsert";
import { t } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";

import { loadStudentRoster } from "../loadRoster";
import { TransferLabelsClient, type TransferLabelRow } from "./TransferLabelsClient";

export const instant = false;

export default async function TransferLabelsPage() {
  const mode = await currentExamMode();
  if (mode !== "transfer") {
    return (
      <main className="max-w-2xl space-y-4">
        <h1 className="text-2xl"><T id="students.page.transferLabelsTitle" /></h1>
        <p className="text-sm text-foreground">{t("shell.copy.transferLabelsPreS1", "en")}</p>
        <p className="text-sm text-foreground">{t("shell.copy.transferLabelsPreS1", "zh-Hant")}</p>
        <p>
          <Link href="/admin/students" className="text-primary underline-offset-4 hover:underline">
            <T id="shell.item.studentList" />
          </Link>
        </p>
      </main>
    );
  }

  const supabase = await createClient();
  const loaded = await loadStudentRoster(supabase);
  const rows: TransferLabelRow[] = loaded.students.flatMap((student) => {
    if (!studentInMode(student.level, "transfer", loaded.levelReady)) return [];
    if (!student.application_number) return [];
    return [
      {
        id: student.id,
        englishName: student.name ?? "",
        chineseName: student.chinese_name ?? "",
        applicationNumber: student.application_number,
        intake: student.intake ?? "",
        level: student.level ?? "",
      },
    ];
  });

  return (
    <main className="space-y-8">
      <div className="max-w-2xl space-y-2">
        <h1 className="text-2xl"><T id="students.page.transferLabelsTitle" /></h1>
        <p className="text-sm text-muted-foreground"><T id="students.page.transferLabelsIntro" /></p>
      </div>
      {loaded.error ? (
        <p className="text-sm text-destructive"><T id="students.page.loadFailed" /></p>
      ) : (
        <TransferLabelsClient students={rows} />
      )}
    </main>
  );
}

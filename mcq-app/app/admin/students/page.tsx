import { T, TText } from "@/app/admin/T";
import Link from "next/link";
import { studentInMode } from "@/app/admin/examMode";
import { currentExamMode } from "@/app/admin/exams/examInsert";
import { readServerPreferences } from "@/lib/preferences/server";
import { createClient } from "@/lib/supabase/server";

import { Button } from "@/components/ui/button";

import { formatAddedAt } from "./addedAt";
import { createStudent } from "./actions";
import { ImportStudentsLink } from "./ImportStudentsLink";
import { IntakeFilterForm } from "./IntakeFilterForm";
import { formatIntakeLabel, INTAKE_RE } from "./intakeLabel";
import { loadStudentRoster } from "./loadRoster";
import { INTAKE_WAITING_READ, LEVEL_WAITING_READ } from "./schemaError";
import { StudentForm } from "./StudentForm";

export const instant = false;

export default async function AdminStudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ intake?: string }>;
}) {
  const prefs = await readServerPreferences();
  const mode = await currentExamMode();
  const { intake: intakeParam } = await searchParams;
  const selectedIntake = intakeParam && INTAKE_RE.test(intakeParam) ? intakeParam : "";
  const supabase = await createClient();
  const loaded = await loadStudentRoster(supabase);
  const intakeReady = loaded.intakeReady;
  const students = loaded.students.filter((student) => studentInMode(student.level, mode, loaded.levelReady));
  const intakes = [
    ...new Set(
      students.flatMap((student) =>
        student.intake && INTAKE_RE.test(student.intake) ? [student.intake] : [],
      ),
    ),
  ].sort((a, b) => b.localeCompare(a));
  const visible = selectedIntake
    ? students.filter((student) => student.intake === selectedIntake)
    : students;

  return (
    <main className="space-y-8">
      <div className="max-w-2xl space-y-4">
        <h1 className="text-2xl"><T id="shell.nav.students" /></h1>
        <div className="flex flex-wrap gap-3">
          <ImportStudentsLink />
          {mode === "transfer" ? (
            <Button asChild size="lg" className="h-12 w-full px-8 text-base sm:w-fit">
              <Link href="/admin/students/labels"><T id="students.page.transferLabelsLink" /></Link>
            </Button>
          ) : null}
        </div>
        <p className="text-sm text-muted-foreground"><T id="students.page.intro" /></p>
      </div>

      {!intakeReady ? (
        <p className="rounded-md border border-border bg-muted px-4 py-3 text-sm text-foreground">
          {INTAKE_WAITING_READ}
        </p>
      ) : (
        <IntakeFilterForm intakes={intakes} selectedIntake={selectedIntake} />
      )}
      {mode === "transfer" && !loaded.levelReady ? (
        <p className="rounded-md border border-border bg-muted px-4 py-3 text-sm text-foreground">
          {LEVEL_WAITING_READ}
        </p>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-lg"><T id="students.page.addOne" /></h2>
        <StudentForm action={createStudent} mode={mode} />
      </section>

      <h2 className="text-lg"><T id="students.page.roster" /></h2>
      {loaded.error ? (
        <p className="text-sm text-destructive"><T id="students.page.loadFailed" /></p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {selectedIntake ? (
            <T id="schedule.page.noStudentsIntake" />
          ) : mode === "transfer" ? (
            <T id="students.page.noTransfer" />
          ) : (
            <T id="students.page.noneYet" />
          )}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr>
                {intakeReady ? <th className="border-b py-3 pr-4"><T id="shell.copy.intake" /></th> : null}
                <th className="border-b py-3 pr-4"><T id="students.page.englishName" /></th>
                {intakeReady ? <th className="border-b py-3 pr-4"><T id="students.page.chineseName" /></th> : null}
                <th className="border-b py-3 pr-4"><T id="students.page.code" /></th>
                {loaded.levelReady ? <th className="border-b py-3 pr-4"><T id="students.page.level" /></th> : null}
                <th className="border-b py-3"><T id="students.page.added" /></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((student) => (
                <tr key={student.id}>
                  {intakeReady ? (
                    <td className="border-b py-3 pr-4">
                      {student.intake ? (
                        <TText text={formatIntakeLabel(student.intake) ?? student.intake} />
                      ) : (
                        ""
                      )}
                    </td>
                  ) : null}
                  <td className="border-b py-3 pr-4">{student.name ?? ""}</td>
                  {intakeReady ? (
                    <td className="border-b py-3 pr-4">{student.chinese_name ?? ""}</td>
                  ) : null}
                  <td className="border-b py-3 pr-4">{student.application_number}</td>
                  {loaded.levelReady ? <td className="border-b py-3 pr-4">{student.level ?? ""}</td> : null}
                  <td className="border-b py-3">
                    {student.created_at ? formatAddedAt(student.created_at, prefs.locale) : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}

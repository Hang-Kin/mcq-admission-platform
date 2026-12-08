"use client";

import { T, TText } from "@/app/admin/T";
import { OptionText } from "@/app/admin/usePhrase";

import { useMemo, useState } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { fieldClassName } from "../students/fieldClass";
import { formatIntakeLabel } from "../students/intakeLabel";
import {
  chosenIntake,
  intakesFromStudents,
  isPendingStudent,
  studentsInIntake,
} from "./intakeSelect";
import { LabelSheetEditor } from "./LabelSheetEditor";
import { sessionQrUrl } from "./labelSheet";
import { orderedLabelStudents } from "./labelSettings";
import type { LabelSettings } from "./labelSettings";
import type { ExamMode } from "@/app/admin/examMode";
import { PRE_S1_LEVEL } from "@/app/admin/examMode";
import { API_ERROR_COPY, validateGeneratePicker } from "./qrValidation";
import type { QrStudent, QuestionSetOption } from "./qrTypes";

function studentLabel(student: QrStudent) {
  return student.name?.trim() || student.application_number;
}

function statusLabel(status: QrStudent["instanceStatus"], plainLanguage: boolean) {
  if (plainLanguage) {
    switch (status) {
      case "none":
        return "no code yet";
      case "pending":
        return "code ready";
      case "in_progress":
        return "already started";
      case "submitted":
        return "finished";
      default:
        return status;
    }
  }
  switch (status) {
    case "none":
      return "no sitting yet";
    case "pending":
      return "pending (can regenerate)";
    case "in_progress":
      return "already in progress";
    case "submitted":
      return "already submitted";
    default:
      return status;
  }
}

export function QrGeneratorClient({
  examId,
  students,
  questionSets,
  usesSections = false,
  plainLanguage = false,
  primaryAction = "create",
  mode = "pre-s1",
  sheetOrigin = "",
}: {
  examId: string;
  students: QrStudent[];
  questionSets: QuestionSetOption[];
  usesSections?: boolean;
  plainLanguage?: boolean;
  primaryAction?: "create" | "print" | "none";
  mode?: ExamMode;
  sheetOrigin?: string;
}) {
  const intakes = useMemo(() => intakesFromStudents(students), [students]);
  // Remember a choice only. The value shown is derived so a roster change
  // cannot keep filtering on an intake that is no longer in the menu.
  const [picked, setPicked] = useState<string | null>(null);
  const intake = chosenIntake(intakes, picked);
  const visible = studentsInIntake(students, intake);

  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [selectedSets, setSelectedSets] = useState<string[]>(
    questionSets[0] ? [questionSets[0].name] : [],
  );
  const [questionCount, setQuestionCount] = useState("5");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isWorking, setIsWorking] = useState(false);

  const availableQuestionCount = questionSets
    .filter((set) => selectedSets.includes(set.name))
    .reduce((sum, set) => sum + set.count, 0);

  function toggleStudent(id: string, checked: boolean) {
    setSelectedStudentIds((current) =>
      checked ? [...current, id] : current.filter((value) => value !== id),
    );
  }

  function toggleSet(name: string, checked: boolean) {
    setSelectedSets((current) =>
      checked ? [...current, name] : current.filter((value) => value !== name),
    );
  }

  function selectAllPending() {
    setSelectedStudentIds(
      visible
        .filter((student) => isPendingStudent(student.instanceStatus))
        .map((student) => student.id),
    );
  }

  function changeIntake(value: string) {
    setPicked(chosenIntake(intakes, value));
    setSelectedStudentIds([]);
    setError(null);
    setMessage(null);
  }

  async function downloadPdf(settings: LabelSettings) {
    setError(null);
    setMessage(null);
    const studentIds = selectedStudentIds.filter((id) => visible.some((student) => student.id === id));
    const printableIds = studentIds.filter((id) => {
      const student = visible.find((item) => item.id === id);
      return student ? isPendingStudent(student.instanceStatus) : false;
    });
    const parsedCount = Number(questionCount);
    const validation = validateGeneratePicker({
      studentIds: printableIds,
      questionSetNames: selectedSets,
      questionCount: parsedCount,
      availableQuestionCount,
      usesSections,
    });
    if (!validation.ok) {
      setError(validation.error);
      return;
    }
    const confirmed = window.confirm(
      "Download the sheet? This creates or replaces QR codes for students who have not started. Students who already started keep their code. Extra copies use the same code.",
    );
    if (!confirmed) return;

    setIsWorking(true);
    try {
      const response = await fetch("/api/admin/qr-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          usesSections
            ? {
                examId,
                studentIds: printableIds,
                mode: "create",
                copies: settings.copiesById,
                skipFirst: settings.skipFirst,
                startEachStudentInNewColumn: settings.startEachStudentInNewColumn,
                cutGuides: settings.cutGuides,
              }
            : {
                examId,
                studentIds: printableIds,
                mode: "create",
                copies: settings.copiesById,
                skipFirst: settings.skipFirst,
                startEachStudentInNewColumn: settings.startEachStudentInNewColumn,
                cutGuides: settings.cutGuides,
                questionSetNames: selectedSets,
                questionCount: parsedCount,
              },
        ),
      });
      const contentType = response.headers.get("content-type") ?? "";
      if (!response.ok || !contentType.includes("application/pdf")) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: string; message?: string }
          | null;
        const code = payload?.error ?? "unknown";
        if (
          (code === "font_missing_glyphs" || code === "name_does_not_fit") &&
          payload?.message
        ) {
          setError(payload.message);
        } else if (code === "nothing_to_print") {
          setError("No new codes. Students who already started were skipped.");
        } else {
          setError(API_ERROR_COPY[code] ?? "Could not download the QR codes. Try again.");
        }
        return;
      }

      const count = Number(response.headers.get("X-Qr-Count") ?? "0");
      const started = Number(response.headers.get("X-Qr-Skipped-Started") ?? "0");
      const missing = Number(response.headers.get("X-Qr-Skipped-Missing") ?? "0");
      const failed = Number(response.headers.get("X-Qr-Skipped-Failed") ?? "0");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      const match = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "");
      anchor.href = objectUrl;
      anchor.download = match?.[1] || "qr-codes.pdf";
      anchor.click();
      URL.revokeObjectURL(objectUrl);

      const parts = [`${count} ${count === 1 ? "code" : "codes"} downloaded.`];
      if (started > 0) {
        parts.push(
          started === 1
            ? "1 student was skipped because they already started."
            : `${started} students were skipped because they already started.`,
        );
      }
      if (missing > 0) {
        parts.push(missing === 1 ? "1 student has no code yet." : `${missing} students have no code yet.`);
      }
      if (failed > 0) {
        parts.push(failed === 1 ? "1 code could not be created." : `${failed} codes could not be created.`);
      }
      setMessage(parts.join(" "));
    } catch {
      setError("Could not download the QR codes. Try again.");
    } finally {
      setIsWorking(false);
    }
  }

  const origin = sheetOrigin || (typeof window === "undefined" ? "" : window.location.origin);
  const selected = visible.filter((student) => selectedStudentIds.includes(student.id));
  const printable = orderedLabelStudents(
    selected
      .filter((student) => isPendingStudent(student.instanceStatus))
      .map((student) => ({
        id: student.id,
        englishName: student.name?.trim() || "",
        chineseName: student.chineseName?.trim() || "",
        applicationNumber: student.application_number,
        level: student.level?.trim() || PRE_S1_LEVEL,
        qrUrl: student.accessToken ? sessionQrUrl(origin, student.accessToken) : null,
        copies: 1,
      })),
  );
  const skippedNames = selected
    .filter((student) => !isPendingStudent(student.instanceStatus))
    .map((student) => studentLabel(student));
  const sheetEditor = (
    <LabelSheetEditor
      examId={examId}
      mode={mode}
      students={printable}
      skippedNames={skippedNames}
      isWorking={isWorking}
      error={error}
      message={message}
      onDownload={(settings) => void downloadPdf(settings)}
    />
  );

  return (
    <div className="space-y-8" data-primary-action={primaryAction}>
      <Card>
        <CardHeader>
          <CardTitle><T id="shell.nav.students" /></CardTitle>
          <CardDescription>
            <T id="shell.copy.qrHelp" />
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {intakes.length > 0 ? (
            <div className="flex max-w-xs flex-col gap-2">
              <Label htmlFor="qr-intake"><T id="shell.copy.intake" /></Label>
              <select
                id="qr-intake"
                className={fieldClassName}
                value={intake}
                onChange={(event) => changeIntake(event.target.value)}
              >
                {intakes.map((value) => (
                  <option key={value} value={value}>
                    <OptionText text={formatIntakeLabel(value) ?? value} />
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <Button type="button" variant="outline" onClick={selectAllPending}>
            <T id="shell.copy.selectPending" />
          </Button>
          {visible.length === 0 ? (
            <p className="text-sm text-muted-foreground"><T id="schedule.page.noStudentsIntake" /></p>
          ) : (
            <ul className="space-y-3">
              {visible.map((student) => {
                const id = `student-${student.id}`;
                const blocked = !isPendingStudent(student.instanceStatus);
                return (
                  <li key={student.id} className="flex items-start gap-3">
                    <Checkbox
                      id={id}
                      checked={selectedStudentIds.includes(student.id)}
                      onCheckedChange={(value) => toggleStudent(student.id, value === true)}
                    />
                    <Label htmlFor={id} className="font-normal leading-snug">
                      <span className="block">{studentLabel(student)}</span>
                      <span className="block text-sm text-muted-foreground">
                        {student.intake ? (
                          <TText text={formatIntakeLabel(student.intake) ?? student.intake} />
                        ) : null}
                        {student.intake && student.application_number ? " · " : null}
                        {student.application_number}
                        {" · "}
                        <TText text={statusLabel(student.instanceStatus, plainLanguage)} />
                        {blocked ? (
                          <>
                            {" — "}
                            <TText text="a new code will skip this student" />
                          </>
                        ) : null}
                      </span>
                    </Label>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {usesSections ? (
        <Card>
          <CardContent className="space-y-4">
            {plainLanguage ? (
              <p><T id="schedule.page.plainCodes" /></p>
            ) : (
              <p>
                <T id="shell.copy.sectionsConfigured" />{" "}
                <Link href={`/admin/exams/${examId}/sections`} className="hover:underline">
                  <T id="shell.copy.sectionsPage" />
                </Link>
                .
              </p>
            )}
            {sheetEditor}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle><T id="schedule.page.questionDraw" /></CardTitle>
            <CardDescription>
              {availableQuestionCount} question
              {availableQuestionCount === 1 ? "" : "s"} in the selected set(s).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {questionSets.length === 0 ? (
              <p><T id="schedule.page.noSets" /></p>
            ) : (
              <ul className="space-y-3">
                {questionSets.map((set) => {
                  const id = `set-${set.name}`;
                  return (
                    <li key={set.name} className="flex items-center gap-3">
                      <Checkbox
                        id={id}
                        checked={selectedSets.includes(set.name)}
                        onCheckedChange={(value) => toggleSet(set.name, value === true)}
                      />
                      <Label htmlFor={id} className="font-normal">
                        {set.name} ({set.count})
                      </Label>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="max-w-xs space-y-2">
              <Label htmlFor="question-count"><T id="schedule.page.perStudent" /></Label>
              <Input
                id="question-count"
                inputMode="numeric"
                value={questionCount}
                onChange={(event) => setQuestionCount(event.target.value)}
              />
            </div>
            {sheetEditor}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

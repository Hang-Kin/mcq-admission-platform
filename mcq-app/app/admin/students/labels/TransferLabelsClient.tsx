"use client";

import { useMemo, useState } from "react";

import { T } from "@/app/admin/T";
import { LabelSheetEditor } from "@/app/admin/exams/LabelSheetEditor";
import { copiesFor, type LabelSettings } from "@/app/admin/exams/labelSettings";
import type { LabelStudent } from "@/app/admin/exams/labelSheet";
import { transferQrPayload } from "@/app/admin/exams/transferQr";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { formatIntakeLabel, INTAKE_RE } from "../intakeLabel";

export type TransferLabelRow = {
  id: string;
  englishName: string;
  chineseName: string;
  applicationNumber: string;
  intake: string;
  level: string;
};

function saveBlob(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(objectUrl);
}

export function TransferLabelsClient({ students }: { students: TransferLabelRow[] }) {
  const intakes = useMemo(
    () =>
      [...new Set(students.flatMap((student) => (INTAKE_RE.test(student.intake) ? [student.intake] : [])))].sort(
        (a, b) => b.localeCompare(a),
      ),
    [students],
  );
  const [intake, setIntake] = useState(intakes[0] ?? "");
  const visible = useMemo(
    () => (intake ? students.filter((student) => student.intake === intake) : students),
    [intake, students],
  );
  const [picked, setPicked] = useState<string[] | null>(null);
  const selectedIds = (picked ?? visible.map((student) => student.id)).filter((id) =>
    visible.some((student) => student.id === id),
  );
  const selected = visible.filter((student) => selectedIds.includes(student.id));
  const [perFile, setPerFile] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isWorking, setIsWorking] = useState(false);

  const labels: LabelStudent[] = selected.map((student) => ({
    id: student.id,
    englishName: student.englishName,
    chineseName: student.chineseName,
    applicationNumber: student.applicationNumber,
    level: student.level,
    qrUrl: transferQrPayload(student),
    copies: 6,
  }));

  function changeIntake(value: string) {
    setIntake(value);
    setPicked(null);
    setError(null);
  }

  function toggle(id: string, checked: boolean) {
    const current = selectedIds;
    setPicked(checked ? [...current, id] : current.filter((value) => value !== id));
  }

  async function download(settings: LabelSettings) {
    setError(null);
    const trimmed = perFile.trim();
    const studentsPerFile = trimmed === "" ? undefined : Number(trimmed);
    if (trimmed !== "" && (!Number.isInteger(studentsPerFile) || (studentsPerFile ?? 0) < 1)) {
      setError(
        "Students per file must be a whole number, or leave it blank for one PDF. 每個檔案的學生人數必須是整數，留空則下載一個 PDF。",
      );
      return;
    }
    const copies: Record<string, number> = {};
    for (const student of selected) copies[student.id] = copiesFor(settings, student.id);
    setIsWorking(true);
    try {
      const response = await fetch("/api/admin/transfer-labels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentIds: selected.map((student) => student.id),
          copies,
          skipFirst: settings.skipFirst,
          startEachStudentInNewColumn: settings.startEachStudentInNewColumn,
          cutGuides: settings.cutGuides,
          studentsPerFile,
        }),
      });
      const contentType = response.headers.get("content-type") ?? "";
      if (!response.ok || (!contentType.includes("application/pdf") && !contentType.includes("application/zip"))) {
        const payload = (await response.json().catch(() => null)) as { error?: string; message?: string } | null;
        setError(payload?.message || "Could not download the labels. Try again. 未能下載標籤。請再試一次。");
        return;
      }
      const blob = await response.blob();
      const match = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "");
      saveBlob(blob, match?.[1] || (contentType.includes("zip") ? "transfer-labels.zip" : "transfer-labels.pdf"));
    } catch {
      setError("Could not download the labels. Try again. 未能下載標籤。請再試一次。");
    } finally {
      setIsWorking(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex w-56 flex-col gap-2">
          <Label htmlFor="transfer-intake"><T id="shell.copy.intake" /></Label>
          <select
            id="transfer-intake"
            className="h-11 rounded-md border border-border bg-background px-3 text-sm text-foreground"
            value={intake}
            onChange={(event) => changeIntake(event.target.value)}
          >
            {intakes.length === 0 ? <option value="">{""}</option> : null}
            {intakes.map((value) => (
              <option key={value} value={value}>
                {formatIntakeLabel(value) ?? value}
              </option>
            ))}
          </select>
        </div>
        <div className="flex w-40 flex-col gap-2">
          <Label htmlFor="students-per-file"><T id="students.page.studentsPerFile" /></Label>
          <Input
            id="students-per-file"
            inputMode="numeric"
            value={perFile}
            onChange={(event) => setPerFile(event.target.value)}
          />
        </div>
      </div>
      <p className="text-sm text-muted-foreground"><T id="students.page.studentsPerFileHelp" /></p>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg"><T id="students.page.chooseStudents" /></h2>
          <Button type="button" variant="outline" onClick={() => setPicked(visible.map((student) => student.id))}>
            <T id="students.page.selectAll" />
          </Button>
          <Button type="button" variant="outline" onClick={() => setPicked([])}>
            <T id="students.page.clearSelection" />
          </Button>
        </div>
        {visible.length === 0 ? (
          <p className="text-sm text-muted-foreground"><T id="students.page.noTransfer" /></p>
        ) : (
          <ul className="max-h-80 space-y-2 overflow-auto rounded-md border border-border p-3">
            {visible.map((student) => (
              <li key={student.id}>
                <label className="flex items-center gap-3 text-sm text-foreground">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={selectedIds.includes(student.id)}
                    onChange={(event) => toggle(student.id, event.target.checked)}
                  />
                  <span>
                    {student.applicationNumber} {student.englishName}
                    {student.chineseName ? ` ${student.chineseName}` : ""} {student.level}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>

      <LabelSheetEditor
        examId={`transfer:${intake || "all"}`}
        mode="transfer"
        students={labels}
        skippedNames={[]}
        isWorking={isWorking}
        error={error}
        message={null}
        onDownload={(settings) => void download(settings)}
        rasterPreview
        showReplaceNote={false}
      />
    </div>
  );
}

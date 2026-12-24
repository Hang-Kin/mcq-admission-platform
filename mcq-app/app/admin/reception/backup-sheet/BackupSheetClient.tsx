"use client";

import { useMemo, useState } from "react";

import { YEAR_LEVELS } from "@/app/admin/examMode";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { fieldClassName } from "@/app/admin/students/fieldClass";
import { formatIntakeLabel, INTAKE_RE } from "@/app/admin/students/intakeLabel";
import type { ReceptionStudent } from "@/lib/reception/loadStudents";

import { ReceptionLabel } from "@/app/staff/reception/ReceptionLabel";
import "@/app/staff/reception/print.css";

export function BackupSheetClient({ students }: { students: ReceptionStudent[] }) {
  const intakes = useMemo(
    () =>
      [...new Set(students.flatMap((student) => (INTAKE_RE.test(student.intake) ? [student.intake] : [])))].sort(
        (a, b) => b.localeCompare(a),
      ),
    [students],
  );
  const [intake, setIntake] = useState("");
  const [level, setLevel] = useState("");

  const visible = students.filter((student) => {
    if (intake && student.intake !== intake) return false;
    if (level && student.level !== level) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <style>{`@media print { @page { size: A4; margin: 10mm; } }`}</style>
      <div className="reception-no-print flex max-w-3xl flex-wrap items-end gap-3">
        <div className="flex min-w-48 flex-col gap-2">
          <Label htmlFor="backup-intake">Intake</Label>
          <select
            id="backup-intake"
            className={fieldClassName}
            value={intake}
            onChange={(event) => setIntake(event.target.value)}
          >
            <option value="">All intakes</option>
            {intakes.map((value) => (
              <option key={value} value={value}>
                {formatIntakeLabel(value) ?? value}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-40 flex-col gap-2">
          <Label htmlFor="backup-level">Year level</Label>
          <select
            id="backup-level"
            className={fieldClassName}
            value={level}
            onChange={(event) => setLevel(event.target.value)}
          >
            <option value="">All levels</option>
            {YEAR_LEVELS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <Button type="button" onClick={() => window.print()}>
          Print A4 sheet
        </Button>
      </div>
      <p className="reception-no-print text-sm text-muted-foreground">
        {visible.length} student{visible.length === 1 ? "" : "s"} on this sheet. Use it if the
        reception scan is unavailable.
      </p>
      <div className="reception-backup-sheet reception-print-root grid grid-cols-2 gap-3 md:grid-cols-3">
        {visible.map((student) => (
          <div key={student.id} className="border border-border p-1">
            <ReceptionLabel
              student={{
                englishName: student.name,
                chineseName: student.chineseName,
                applicationNumber: student.applicationNumber,
              }}
            />
            <p className="reception-no-print mt-1 text-xs text-muted-foreground">
              {student.intake} · {student.level}
              {student.referenceNo ? ` · ${student.referenceNo}` : ""}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

"use client";

import { T, TText } from "@/app/admin/T";
import { usePhrase } from "@/app/admin/usePhrase";

import { useEffect, useState, useTransition, type ChangeEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { importStudents, listIntakeNumbers } from "./actions";
import { IntakeFields } from "./IntakeFields";
import {
  classifyRosterRows,
  CHINESE_NAME_HEADER,
  CODE_HEADER,
  ENGLISH_NAME_HEADER,
  PROBLEM_LABEL,
  tallyRoster,
  type ClassifiedRosterRow,
  type RosterInputRow,
} from "./importRoster";
import { composeIntake, formatIntakeLabel } from "./intakeLabel";
import { readRosterFile } from "./readSheet";
import { YearLevelField } from "./YearLevelField";
import type { ExamMode } from "@/app/admin/examMode";
import { PRE_S1_LEVEL, type YearLevel } from "@/app/admin/examMode";

export function ImportRosterForm({ mode = "pre-s1" }: { mode?: ExamMode }) {
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [level, setLevel] = useState<YearLevel>(mode === "transfer" ? "S1" : PRE_S1_LEVEL);
  const [rows, setRows] = useState<RosterInputRow[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [existing, setExisting] = useState<string[]>([]);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const tx = usePhrase();

  const intake = composeIntake(year, month);

  useEffect(() => {
    if (!intake) {
      setExisting([]);
      setLookupError(null);
      setChecking(false);
      return;
    }
    let cancelled = false;
    setChecking(true);
    setLookupError(null);
    void listIntakeNumbers(intake, level).then((result) => {
      if (cancelled) return;
      setChecking(false);
      if (result.error) {
        setLookupError(result.error);
        setExisting([]);
        return;
      }
      setExisting(result.numbers ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, [intake, level]);

  const preview: ClassifiedRosterRow[] = classifyRosterRows(rows, new Set(existing));
  const tally = tallyRoster(preview);
  const previewSummary =
    rows.length > 0
      ? `${tally.added} to add, ${tally.alreadyThere} already there, ${tally.errors} ${tally.errors === 1 ? "error" : "errors"}`
      : null;

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setFileError(null);
    setSummary(null);
    setImportError(null);
    setRows([]);
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = readRosterFile(file.name, bytes);
    if (!result.ok) {
      setFileError(result.error);
      return;
    }
    setRows(result.rows);
  }

  function handleImport() {
    if (!intake || rows.length === 0 || checking || lookupError || isPending) return;
    setImportError(null);
    setSummary(null);
    const intakeNow = intake;
    startTransition(async () => {
      try {
        const result = await importStudents({
          intake: intakeNow,
          level,
          rows: rows.map((row) => ({
            applicationNumber: row.applicationNumber,
            name: row.name,
            chineseName: row.chineseName ?? "",
          })),
        });
        if (result.error) {
          setImportError(result.error);
          return;
        }
        const fresh = await listIntakeNumbers(intakeNow, level);
        if (fresh.numbers) setExisting(fresh.numbers);
        setSummary(result.summary ?? null);
      } catch {
        setImportError("Could not import these students. Try again.");
      }
    });
  }

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <IntakeFields year={year} month={month} onYear={setYear} onMonth={setMonth} idPrefix="import-intake" />
      <YearLevelField mode={mode} id="import-level" value={level} onChange={(value) => setLevel(value as YearLevel)} named={false} />
      {intake ? (
        <p className="text-sm text-foreground"><TText text={formatIntakeLabel(intake) ?? ""} /></p>
      ) : (
        <p className="text-sm text-muted-foreground"><T id="students.page.chooseYearMonth" /></p>
      )}

      <div className="flex max-w-xl flex-col gap-2">
        <Label htmlFor="roster-file"><T id="students.page.spreadsheet" /></Label>
        <Input
          id="roster-file"
          type="file"
          accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(event) => void handleFile(event)}
        />
        <p className="text-sm text-muted-foreground">
          <T
            id="students.page.columns"
            values={{
              code: CODE_HEADER,
              english: ENGLISH_NAME_HEADER,
              chinese: CHINESE_NAME_HEADER,
            }}
          />
        </p>
      </div>

      {fileError ? <p className="text-sm text-destructive"><TText text={fileError} /></p> : null}
      {lookupError ? <p className="text-sm text-destructive"><TText text={lookupError} /></p> : null}
      {checking ? <p className="text-sm text-muted-foreground"><T id="students.page.checking" /></p> : null}

      {preview.length > 0 ? (
        <div className="space-y-3">
          <p className="text-sm text-foreground"><TText text={previewSummary ?? ""} /></p>
          <div className="max-h-[32rem] overflow-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr>
                  <th className="border-b py-3 pr-4"><T id="shell.copy.row" /></th>
                  <th className="border-b py-3 pr-4">{CODE_HEADER}</th>
                  <th className="border-b py-3 pr-4">{ENGLISH_NAME_HEADER}</th>
                  <th className="border-b py-3 pr-4">{CHINESE_NAME_HEADER}</th>
                  <th className="border-b py-3"><T id="students.page.problems" /></th>
                </tr>
              </thead>
              <tbody>
                {preview.map((row) => (
                  <tr key={`${row.line}-${row.applicationNumber}-${row.name}-${row.chineseName}`} className={row.outcome === "error" ? "text-destructive" : undefined}>
                    <td className="border-b py-3 pr-4">{row.line}</td>
                    <td className="border-b py-3 pr-4">{row.applicationNumber}</td>
                    <td className="border-b py-3 pr-4">{row.name}</td>
                    <td className="border-b py-3 pr-4">{row.chineseName}</td>
                    <td className="border-b py-3">
                      {row.problems.map((problem) => PROBLEM_LABEL[problem]).join(", ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {summary ? <p className="text-sm text-foreground"><TText text={summary} /></p> : null}
      {importError ? <p className="text-sm text-destructive"><TText text={importError} /></p> : null}

      <Button
        type="button"
        className="h-12 px-8 text-base"
        pending={isPending}
        pendingLabel={tx("Importing…")}
        disabled={!intake || rows.length === 0 || checking || Boolean(lookupError)}
        onClick={handleImport}
      ><T id="shell.copy.import" /></Button>
    </div>
  );
}

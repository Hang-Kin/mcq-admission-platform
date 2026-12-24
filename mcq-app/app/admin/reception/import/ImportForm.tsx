"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  RECEPTION_PROBLEM_LABEL,
  type ClassifiedReceptionRow,
  type ReceptionPreviewCounts,
} from "@/lib/reception/importClassify";

import { confirmReceptionImport, previewReceptionImport } from "./actions";

export function ReceptionImportForm() {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [counts, setCounts] = useState<ReceptionPreviewCounts | null>(null);
  const [rows, setRows] = useState<ClassifiedReceptionRow[]>([]);
  const [summary, setSummary] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function formData(): FormData | null {
    if (!file) {
      setError("Choose a .xlsx or .csv file.");
      return null;
    }
    const data = new FormData();
    data.set("file", file);
    return data;
  }

  function preview() {
    const data = formData();
    if (!data) return;
    setSummary(null);
    startTransition(async () => {
      const result = await previewReceptionImport(data);
      if (result.error) {
        setError(result.error);
        setCounts(null);
        setRows([]);
        return;
      }
      setError(null);
      setCounts(result.counts ?? null);
      setRows(result.rows ?? []);
    });
  }

  function confirm() {
    const data = formData();
    if (!data) return;
    startTransition(async () => {
      const result = await confirmReceptionImport(data);
      if (result.error) {
        setError(result.error);
        return;
      }
      setError(null);
      setSummary(result.summary ?? null);
    });
  }

  return (
    <div className="space-y-6">
      <div className="max-w-xl space-y-2">
        <Label htmlFor="reception-import-file">Spreadsheet</Label>
        <Input
          id="reception-import-file"
          type="file"
          accept=".xlsx,.csv"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setCounts(null);
            setRows([]);
            setSummary(null);
            setError(null);
          }}
        />
        <p className="text-sm text-muted-foreground">
          Headers must include 參考編號, 提交編號, English Name, and Chinese Name. Nothing is
          written until you confirm. A 提交編號 that matches more than one student is reported
          and skipped.
        </p>
      </div>
      <div className="flex gap-2">
        <Button type="button" onClick={preview} disabled={pending}>
          Preview
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={confirm}
          disabled={pending || !counts || counts.valid === 0}
        >
          Confirm
        </Button>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {summary ? <p className="text-sm text-foreground">{summary}</p> : null}
      {counts ? (
        <p className="text-sm text-foreground">
          {counts.valid} valid, {counts.duplicates} duplicates, {counts.invalid} invalid,{" "}
          {counts.conflicts} conflicts
        </p>
      ) : null}
      {rows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th className="py-2 pr-3">Line</th>
                <th className="py-2 pr-3">參考編號</th>
                <th className="py-2 pr-3">提交編號</th>
                <th className="py-2 pr-3">English Name</th>
                <th className="py-2 pr-3">Chinese Name</th>
                <th className="py-2 pr-3">Result</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.line}-${row.applicationNumber}-${row.referenceNo}`} className="border-t border-border">
                  <td className="py-2 pr-3">{row.line}</td>
                  <td className="py-2 pr-3">{row.referenceNo}</td>
                  <td className="py-2 pr-3">{row.applicationNumber}</td>
                  <td className="py-2 pr-3">{row.englishName}</td>
                  <td className="py-2 pr-3">{row.chineseName}</td>
                  <td className="py-2 pr-3">
                    {row.outcome === "update"
                      ? `Update ${row.intake} ${row.level}`
                      : row.problems.map((problem) => RECEPTION_PROBLEM_LABEL[problem]).join("; ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

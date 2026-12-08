"use client";

import { QRCodeSVG } from "qrcode.react";
import { useEffect, useMemo, useState, type CSSProperties } from "react";

import { T, TText } from "@/app/admin/T";
import type { ExamMode } from "@/app/admin/examMode";
import { defaultCopies } from "@/app/admin/examMode";
import {
  copiesFor,
  initialLabelSettings,
  readLabelSettings,
  settingsStorageKey,
  type LabelSettings,
} from "@/app/admin/exams/labelSettings";
import {
  estimateMeasure,
  layoutLabelSheet,
  MAX_COPIES,
  MAX_SKIP,
  MIN_COPIES,
  PAGE_HEIGHT_MM,
  PAGE_WIDTH_MM,
  parseCopies,
  type LabelStudent,
  type LaidOutLine,
} from "@/app/admin/exams/labelSheet";
import { LabelRasterPreview } from "@/app/admin/exams/LabelRasterPreview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const PLACEHOLDER_QR = "NO-CODE-YET";

function percent(mm: number, total: number): string {
  return `${(mm / total) * 100}%`;
}

function fontSize(sizePt: number): string {
  return `${(sizePt * 25.4 * 100) / (72 * PAGE_WIDTH_MM)}cqw`;
}

function lineStyle(line: LaidOutLine): { className: string; style: CSSProperties } {
  const cjk = line.font === "noto";
  return {
    className: "absolute whitespace-nowrap text-foreground",
    style: {
      left: percent(line.xMm, PAGE_WIDTH_MM),
      top: percent(line.baselineFromTopMm, PAGE_HEIGHT_MM),
      fontSize: fontSize(line.sizePt),
      fontWeight: line.font === "times-bold" ? 700 : 400,
      fontFamily: cjk
        ? '"Noto Sans HK", "Noto Sans SC", "Noto Sans TC", "PingFang HK", "Microsoft JhengHei", sans-serif'
        : '"Times New Roman", Times, serif',
      lineHeight: 1,
      transform: "translateY(-0.8em)",
    },
  };
}

export function LabelSheetEditor({
  examId,
  mode,
  students,
  skippedNames,
  isWorking,
  error,
  message,
  onDownload,
  rasterPreview = false,
  showReplaceNote = true,
}: {
  examId: string;
  mode: ExamMode;
  students: LabelStudent[];
  skippedNames: string[];
  isWorking: boolean;
  error: string | null;
  message: string | null;
  onDownload: (settings: LabelSettings) => void;
  /** Low-resolution pages for a large transfer sheet. Pre S1 keeps the vector preview. */
  rasterPreview?: boolean;
  /** The exam download replaces tokens. Transfer labels do not. */
  showReplaceNote?: boolean;
}) {
  const [settings, setSettings] = useState<LabelSettings>(() => initialLabelSettings(mode));
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(settingsStorageKey(examId));
      setSettings(readLabelSettings(stored, mode));
    } catch {
      setSettings(initialLabelSettings(mode));
    }
    setReady(true);
  }, [examId, mode]);

  useEffect(() => {
    if (!ready) return;
    try {
      sessionStorage.setItem(settingsStorageKey(examId), JSON.stringify(settings));
    } catch {
      // The preview still works if the browser refuses storage.
    }
  }, [examId, ready, settings]);

  const placed = useMemo(
    () =>
      students.map((student) => ({
        ...student,
        copies: copiesFor(settings, student.id),
      })),
    [settings, students],
  );

  const sheet = useMemo(
    () =>
      layoutLabelSheet(placed, {
        skipFirst: settings.skipFirst,
        startEachStudentInNewColumn: settings.startEachStudentInNewColumn,
        cutGuides: settings.cutGuides,
        measure: estimateMeasure,
      }),
    [placed, settings.cutGuides, settings.skipFirst, settings.startEachStudentInNewColumn],
  );

  function setCopies(studentId: string, raw: string) {
    const parsed = parseCopies(raw);
    setSettings((current) => ({
      ...current,
      copiesById: parsed
        ? { ...current.copiesById, [studentId]: parsed }
        : current.copiesById,
    }));
  }

  function setAll(count: number) {
    const copiesById: Record<string, number> = {};
    for (const student of students) copiesById[student.id] = count;
    setSettings((current) => ({ ...current, defaultCopies: count, copiesById }));
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-base"><T id="schedule.page.labelHeading" /></h3>
        <p className="text-sm text-muted-foreground"><T id="schedule.page.labelHelp" /></p>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div className="flex w-28 flex-col gap-2">
          <Label htmlFor="label-default-copies"><T id="schedule.page.defaultCopies" /></Label>
          <Input
            id="label-default-copies"
            inputMode="numeric"
            value={String(settings.defaultCopies)}
            onChange={(event) => {
              const parsed = parseCopies(event.target.value);
              if (parsed) setSettings((current) => ({ ...current, defaultCopies: parsed }));
            }}
          />
        </div>
        <Button type="button" variant="outline" onClick={() => setAll(settings.defaultCopies)}>
          <T id="schedule.page.setAll" />
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            const count = defaultCopies(mode);
            const copiesById: Record<string, number> = {};
            for (const student of students) copiesById[student.id] = count;
            setSettings((current) => ({
              ...current,
              defaultCopies: count,
              copiesById,
              startEachStudentInNewColumn: mode === "transfer",
            }));
          }}
        >
          <T id="schedule.page.resetCopies" />
        </Button>
        <div className="flex w-28 flex-col gap-2">
          <Label htmlFor="label-skip"><T id="schedule.page.skipFirst" /></Label>
          <Input
            id="label-skip"
            inputMode="numeric"
            min={0}
            max={MAX_SKIP}
            value={String(settings.skipFirst)}
            onChange={(event) => {
              const parsed = Number(event.target.value);
              if (Number.isInteger(parsed) && parsed >= 0 && parsed <= MAX_SKIP) {
                setSettings((current) => ({ ...current, skipFirst: parsed }));
              }
            }}
          />
        </div>
      </div>

      <label className="flex items-center gap-3 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={settings.startEachStudentInNewColumn}
          onChange={(event) =>
            setSettings((current) => ({ ...current, startEachStudentInNewColumn: event.target.checked }))
          }
        />
        <T id="schedule.page.newColumn" />
      </label>
      <label className="flex items-center gap-3 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={settings.cutGuides}
          onChange={(event) => setSettings((current) => ({ ...current, cutGuides: event.target.checked }))}
        />
        <T id="schedule.page.cutGuides" />
      </label>

      <p className="text-sm text-foreground">
        <T
          id="schedule.page.totals"
          values={{ students: students.length, labels: sheet.labelCount, pages: sheet.pageCount }}
        />
      </p>

      {students.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr>
                <th className="border-b py-3 pr-4"><T id="students.page.englishName" /></th>
                <th className="border-b py-3 pr-4"><T id="students.page.code" /></th>
                <th className="border-b py-3 pr-4"><T id="students.page.level" /></th>
                <th className="border-b py-3"><T id="schedule.page.copies" /></th>
              </tr>
            </thead>
            <tbody>
              {placed.map((student) => (
                <tr key={student.id}>
                  <td className="border-b py-3 pr-4">{student.englishName}</td>
                  <td className="border-b py-3 pr-4">{student.applicationNumber}</td>
                  <td className="border-b py-3 pr-4">{student.level}</td>
                  <td className="border-b py-3">
                    <Input
                      aria-label={`${student.englishName} copies`}
                      className="w-20"
                      inputMode="numeric"
                      min={MIN_COPIES}
                      max={MAX_COPIES}
                      value={String(student.copies)}
                      onChange={(event) => setCopies(student.id, event.target.value)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground"><T id="schedule.page.selectStudent" /></p>
      )}

      {skippedNames.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          <T id="schedule.page.skippedStarted" />: {skippedNames.join(", ")}
        </p>
      ) : null}

      {rasterPreview ? (
        <LabelRasterPreview sheet={sheet} />
      ) : (
      <div className="space-y-6">
        {sheet.pages.map((page) => (
          <figure key={page.pageIndex} className="mx-auto w-full max-w-[210mm]">
            <div
              className="relative aspect-[210/297] w-full overflow-hidden border border-border bg-background text-foreground"
              style={{ containerType: "inline-size" }}
            >
              {page.guides.map((guide, index) => {
                const horizontal = guide.y1Mm === guide.y2Mm;
                return (
                  <div
                    key={`${page.pageIndex}-${index}`}
                    className={
                      horizontal
                        ? "absolute border-t border-dashed border-foreground/40"
                        : "absolute border-l border-dashed border-foreground/40"
                    }
                    style={
                      horizontal
                        ? {
                            left: percent(guide.x1Mm, PAGE_WIDTH_MM),
                            width: percent(guide.x2Mm - guide.x1Mm, PAGE_WIDTH_MM),
                            top: percent(guide.y1Mm, PAGE_HEIGHT_MM),
                          }
                        : {
                            left: percent(guide.x1Mm, PAGE_WIDTH_MM),
                            top: percent(guide.y1Mm, PAGE_HEIGHT_MM),
                            height: percent(guide.y2Mm - guide.y1Mm, PAGE_HEIGHT_MM),
                          }
                    }
                  />
                );
              })}
              {page.labels.map((label) => (
                <div key={label.slotIndex}>
                  {label.lines.map((line, index) => {
                    const painted = lineStyle(line);
                    return (
                      <span key={`${label.slotIndex}-${line.role}-${index}`} className={painted.className} style={painted.style}>
                        {line.text}
                      </span>
                    );
                  })}
                  <div
                    className="absolute text-foreground"
                    style={{
                      left: percent(label.qr.xMm, PAGE_WIDTH_MM),
                      top: percent(label.qr.yMm, PAGE_HEIGHT_MM),
                      width: percent(label.qr.sizeMm, PAGE_WIDTH_MM),
                      height: percent(label.qr.sizeMm, PAGE_HEIGHT_MM),
                    }}
                  >
                    <QRCodeSVG
                      value={label.qrUrl ?? PLACEHOLDER_QR}
                      level="M"
                      fgColor="currentColor"
                      bgColor="transparent"
                      aria-label={label.qrUrl ? "QR code" : "No code yet"}
                      className="h-full w-full"
                    />
                  </div>
                </div>
              ))}
            </div>
            <figcaption className="mt-2 text-sm text-muted-foreground">
              <T id="schedule.page.pageOf" values={{ page: page.pageIndex + 1, pages: sheet.pageCount }} />
            </figcaption>
          </figure>
        ))}
      </div>
      )}

      {showReplaceNote ? (
        <p className="text-sm text-muted-foreground"><T id="schedule.page.downloadNote" /></p>
      ) : null}
      {students.some((student) => !student.qrUrl) ? (
        <p className="text-sm text-muted-foreground"><T id="schedule.page.placeholderNote" /></p>
      ) : null}
      {error ? <p className="text-sm text-destructive"><TText text={error} /></p> : null}
      {message ? <p className="text-sm text-foreground"><TText text={message} /></p> : null}
      <Button
        type="button"
        className="h-12 px-5 text-base"
        disabled={isWorking || students.length === 0}
        onClick={() => onDownload(settings)}
      >
        {isWorking ? <T id="shell.copy.working" /> : <T id="schedule.page.downloadPdf" />}
      </Button>
    </div>
  );
}

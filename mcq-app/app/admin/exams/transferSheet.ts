import { defaultCopies, studentInMode } from "@/app/admin/examMode";
import { compareLabelStudents, type LabelStudent } from "@/app/admin/exams/labelSheet";
import { transferQrPayload } from "@/app/admin/exams/transferQr";

export type TransferPrintRow = {
  id: string;
  englishName: string;
  chineseName: string;
  applicationNumber: string;
  level: string;
  intake: string;
};

export type TransferLabelError = { error: "not_transfer" | "incomplete"; id: string };

/** Build label rows for a transfer sheet. The QR text is the three data lines, not an exam link. */
export function buildTransferLabels(
  rows: TransferPrintRow[],
  copies: Record<string, number>,
): { labels: LabelStudent[] } | TransferLabelError {
  const labels: LabelStudent[] = [];
  for (const row of rows) {
    if (!studentInMode(row.level, "transfer", true)) {
      return { error: "not_transfer", id: row.id };
    }
    const number = row.applicationNumber.replace(/[\r\n\u2028\u2029]+/g, " ").trim();
    if (!number || !row.id) return { error: "incomplete", id: row.id };
    labels.push({
      id: row.id,
      englishName: row.englishName,
      chineseName: row.chineseName,
      applicationNumber: number,
      level: row.level,
      qrUrl: transferQrPayload({
        englishName: row.englishName,
        chineseName: row.chineseName,
        applicationNumber: number,
      }),
      copies: copies[row.id] ?? defaultCopies("transfer"),
    });
  }
  labels.sort(compareLabelStudents);
  return { labels };
}

/** `null` means one file. A positive size splits the already-sorted list. */
export function splitLabelGroups<T>(items: T[], perFile: number | null): T[][] {
  if (items.length === 0) return [];
  if (perFile == null || perFile >= items.length) return [items];
  const groups: T[][] = [];
  for (let index = 0; index < items.length; index += perFile) {
    groups.push(items.slice(index, index + perFile));
  }
  return groups;
}

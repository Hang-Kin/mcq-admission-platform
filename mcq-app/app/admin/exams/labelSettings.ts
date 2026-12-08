import { defaultCopies, defaultStartNewColumn, type ExamMode } from "@/app/admin/examMode";
import { parseCopies, parseSkip, type LabelStudent } from "@/app/admin/exams/labelSheet";

export type LabelSettings = {
  defaultCopies: number;
  skipFirst: number;
  startEachStudentInNewColumn: boolean;
  cutGuides: boolean;
  copiesById: Record<string, number>;
};

export function initialLabelSettings(mode: ExamMode): LabelSettings {
  return {
    defaultCopies: defaultCopies(mode),
    skipFirst: 0,
    startEachStudentInNewColumn: defaultStartNewColumn(mode),
    cutGuides: false,
    copiesById: {},
  };
}

export function readLabelSettings(raw: string | null, mode: ExamMode): LabelSettings {
  const base = initialLabelSettings(mode);
  if (!raw) return base;
  try {
    const parsed = JSON.parse(raw) as Partial<LabelSettings>;
    const copies = parseCopies(parsed.defaultCopies);
    const skip = parseSkip(parsed.skipFirst);
    const copiesById: Record<string, number> = {};
    if (parsed.copiesById && typeof parsed.copiesById === "object") {
      for (const [id, value] of Object.entries(parsed.copiesById)) {
        const count = parseCopies(value);
        if (count) copiesById[id] = count;
      }
    }
    return {
      defaultCopies: copies ?? base.defaultCopies,
      skipFirst: skip ?? 0,
      startEachStudentInNewColumn:
        typeof parsed.startEachStudentInNewColumn === "boolean"
          ? parsed.startEachStudentInNewColumn
          : base.startEachStudentInNewColumn,
      cutGuides: parsed.cutGuides === true,
      copiesById,
    };
  } catch {
    return base;
  }
}

export function copiesFor(settings: LabelSettings, studentId: string): number {
  return settings.copiesById[studentId] ?? settings.defaultCopies;
}

export function settingsStorageKey(examId: string): string {
  return `qr-label-settings:${examId}`;
}

export function orderedLabelStudents(
  students: LabelStudent[],
): LabelStudent[] {
  return [...students].sort((a, b) =>
    a.applicationNumber.localeCompare(b.applicationNumber) || a.englishName.localeCompare(b.englishName),
  );
}

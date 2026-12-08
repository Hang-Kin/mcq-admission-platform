"use client";

import { T } from "@/app/admin/T";
import { levelsForMode, PRE_S1_LEVEL, type ExamMode } from "@/app/admin/examMode";
import { Label } from "@/components/ui/label";

import { fieldClassName } from "./fieldClass";

export function YearLevelField({
  mode,
  id,
  value,
  onChange,
  named = true,
}: {
  mode: ExamMode;
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** When false, the control is only for React state. The import form reads that state itself. */
  named?: boolean;
}) {
  const fixed = mode !== "transfer";
  const levels = levelsForMode(mode);
  const shown = fixed ? PRE_S1_LEVEL : value;
  return (
    <div className="flex max-w-xs flex-col gap-2">
      <Label htmlFor={id}><T id="students.page.level" /></Label>
      {fixed && named ? <input type="hidden" name="level" value={PRE_S1_LEVEL} /> : null}
      <select
        id={id}
        name={!fixed && named ? "level" : undefined}
        className={fieldClassName}
        value={shown}
        disabled={fixed}
        onChange={(event) => onChange(event.target.value)}
      >
        {levels.map((level) => (
          <option key={level} value={level}>
            {level}
          </option>
        ))}
      </select>
      <p className="text-sm text-muted-foreground">
        {fixed ? <T id="students.page.levelFixed" /> : <T id="students.page.levelHelp" />}
      </p>
    </div>
  );
}

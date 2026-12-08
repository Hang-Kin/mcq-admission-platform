"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { T } from "@/app/admin/T";
import { examModeCookie, type ExamMode } from "@/app/admin/examMode";

export function ExamModeSwitch({ initialMode = "pre-s1" }: { initialMode?: ExamMode }) {
  const router = useRouter();
  const [mode, setMode] = useState<ExamMode>(initialMode);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  function choose(next: ExamMode) {
    document.cookie = examModeCookie(next);
    setMode(next);
    router.refresh();
  }

  return (
    <div role="group" aria-label="Exam mode" className="inline-flex rounded-md border border-primary-foreground/40">
      <ModeButton active={mode === "pre-s1"} onClick={() => choose("pre-s1")} id="shell.copy.modePre" />
      <ModeButton active={mode === "transfer"} onClick={() => choose("transfer")} id="shell.copy.modeTransfer" />
    </div>
  );
}

function ModeButton({
  active,
  onClick,
  id,
}: {
  active: boolean;
  onClick: () => void;
  id: "shell.copy.modePre" | "shell.copy.modeTransfer";
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={
        active
          ? "h-11 rounded-md bg-primary-foreground px-3 text-sm font-semibold text-primary"
          : "h-11 rounded-md bg-transparent px-3 text-sm text-primary-foreground"
      }
    >
      <T id={id} />
    </button>
  );
}

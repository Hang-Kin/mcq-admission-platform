import { Suspense, type ReactNode } from "react";

import { currentExamMode } from "@/app/admin/exams/examInsert";
import type { ExamMode } from "@/app/admin/examMode";
import { Nav } from "@/components/nav";
import { PreferencesProvider } from "@/components/nav-preferences";
import { StaffNavGate } from "@/components/staff-nav-gate";
import { staffNavVisible } from "@/components/staff-nav";
import { DEFAULT_PREFERENCES, type Preferences } from "@/lib/preferences/preferences";
import { readServerPreferences } from "@/lib/preferences/server";

function NavChrome({
  initial,
  examMode = "pre-s1",
}: {
  initial: Preferences;
  examMode?: ExamMode;
}) {
  return (
    <PreferencesProvider initial={initial}>
      <Nav examMode={examMode} />
    </PreferencesProvider>
  );
}

async function SavedNavChrome() {
  const initial = await readServerPreferences();
  const examMode = await currentExamMode();
  return <NavChrome initial={initial} examMode={examMode} />;
}

export function SiteFrame({
  pathname,
  children,
}: {
  pathname: string;
  children: ReactNode;
}) {
  const showNav = staffNavVisible(pathname);
  return (
    <StaffNavGate
      pathname={pathname}
      nav={
        showNav ? (
          <Suspense fallback={<NavChrome initial={DEFAULT_PREFERENCES} />}>
            <SavedNavChrome />
          </Suspense>
        ) : null
      }
    >
      {children}
    </StaffNavGate>
  );
}

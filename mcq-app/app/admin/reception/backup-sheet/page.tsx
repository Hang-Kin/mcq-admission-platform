import { Suspense } from "react";

import { createClient } from "@/lib/supabase/server";
import { loadReceptionStudents } from "@/lib/reception/loadStudents";
import { REFERENCE_WAITING_READ } from "@/lib/reception/schema";

import { ReceptionAdminGate } from "../AdminGate";
import { BackupSheetClient } from "./BackupSheetClient";

async function BackupSheetBody() {
  const supabase = await createClient();
  const loaded = await loadReceptionStudents(supabase);
  if (loaded.waiting) {
    return <p className="text-sm text-destructive">{REFERENCE_WAITING_READ}</p>;
  }
  if (loaded.error) {
    return <p className="text-sm text-destructive">Could not load students.</p>;
  }
  return <BackupSheetClient students={loaded.students} />;
}

export default function ReceptionBackupSheetPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
      <ReceptionAdminGate>
        <main className="space-y-8">
          <div className="reception-no-print max-w-2xl space-y-2">
            <h1 className="text-2xl text-foreground">Reception backup sheet</h1>
            <p className="text-sm text-muted-foreground">
              Printable A4 labels for every student, including Pre S1 and transfer. Filter by
              intake and year level. Each sticker uses the reception QR format.
            </p>
          </div>
          <Suspense fallback={<p className="text-sm text-muted-foreground">Loading students…</p>}>
            <BackupSheetBody />
          </Suspense>
        </main>
      </ReceptionAdminGate>
    </Suspense>
  );
}

import { Suspense } from "react";

import { ReceptionAdminGate } from "../AdminGate";
import { ReceptionImportForm } from "./ImportForm";

export default function ReceptionImportPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
      <ReceptionAdminGate>
        <main className="space-y-8">
          <div className="max-w-2xl space-y-2">
            <h1 className="text-2xl text-foreground">Reception import</h1>
            <p className="text-sm text-muted-foreground">
              Upload the school list that pairs 參考編號 with 提交編號. Existing student import
              pages are unchanged. This page updates names and 參考編號 only. It does not add or
              delete students.
            </p>
          </div>
          <ReceptionImportForm />
        </main>
      </ReceptionAdminGate>
    </Suspense>
  );
}

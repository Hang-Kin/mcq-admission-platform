import { T } from "@/app/admin/T";
import Link from "next/link";
import { connection } from "next/server";

import { transferGate } from "@/app/admin/transferGate";

import { ImportForm } from "../ImportForm";

export const instant = false;

export default async function ImportQuestionsPage() {
  const held = await transferGate("/admin/questions/import");
  if (held) return held;
  await connection();

  return (
    <main className="space-y-8">
      <div className="max-w-2xl space-y-2">
        <p className="text-sm">
          <Link href="/admin/questions" className="hover:underline"><T id="shell.nav.questions" /></Link>
        </p>
        <h1 className="text-2xl"><T id="shell.account.importQuestions" /></h1>
        <p className="text-sm text-muted-foreground">
          <T id="shell.copy.uploadCsv" />
        </p>
      </div>
      <ImportForm />
    </main>
  );
}

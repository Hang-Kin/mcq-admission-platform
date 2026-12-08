import { TText } from "@/app/admin/T";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { transferGate } from "@/app/admin/transferGate";

import { labels } from "../../../../results/labels";
import { UUID_RE } from "../../../../results/ids";

export const instant = false;

export default async function StudentGradePage({
  params,
}: {
  params: Promise<{ examId: string; instanceId: string }>;
}) {
  const { examId, instanceId } = await params;
  const held = await transferGate(`/admin/exams/${examId}/grades/${instanceId}`);
  if (held) return held;
  if (!UUID_RE.test(examId) || !UUID_RE.test(instanceId)) {
    return (
      <main className="space-y-2">
        <h1 className="text-2xl"><TText text={labels.studentSittingNotFound} /></h1>
      </main>
    );
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("test_instances")
    .select("id")
    .eq("id", instanceId)
    .eq("exam_id", examId)
    .maybeSingle();

  if (!data) {
    return (
      <main className="space-y-2">
        <h1 className="text-2xl"><TText text={labels.studentSittingNotFound} /></h1>
      </main>
    );
  }

  redirect(`/admin/review/${instanceId}`);
}

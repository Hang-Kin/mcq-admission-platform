import { redirect } from "next/navigation";

import { transferGate } from "@/app/admin/transferGate";

export const instant = false;

export default async function ExamTimeslotsPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const { examId } = await params;
  const held = await transferGate(`/admin/exams/${examId}/timeslots`);
  if (held) return held;
  redirect(`/admin/schedule?exam=${encodeURIComponent(examId)}`);
}

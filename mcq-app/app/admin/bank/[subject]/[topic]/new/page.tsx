import { T } from "@/app/admin/T";
import { transferGate } from "@/app/admin/transferGate";
import { notFound } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

import { createBankQuestion } from "../../../actions";
import { BankQuestionForm } from "../../../BankQuestionForm";
import { BankTrail } from "../../../BankTrail";
import { loadTopicLineLookup } from "../../../loadTopicLines";
import {
  decodeTopicParam,
  parseSubject,
  subjectById,
  topicHref,
  validateTopicName,
} from "../../../subjects";

export const instant = false;

export default async function NewBankQuestionPage({
  params,
}: {
  params: Promise<{ subject: string; topic: string }>;
}) {
  const held = await transferGate("/admin/bank");
  if (held) return held;
  const { subject: subjectParam, topic: topicParam } = await params;
  const subject = parseSubject(subjectParam);
  const topic = validateTopicName(decodeTopicParam(topicParam));
  if (!subject || !topic.ok) notFound();

  const info = subjectById(subject);
  const topicLines = await loadTopicLineLookup(await createClient());

  return (
    <main className="space-y-8">
      <div className="max-w-2xl space-y-2">
        <BankTrail
          items={[
            { href: "/admin/bank", label: "Questions" },
            { href: `/admin/bank/${subject}`, label: info.title },
            { href: topicHref(subject, topic.name), label: topic.name },
            { label: "Add question" },
          ]}
        />
        <h1 className="text-2xl"><T id="shell.copy.addQuestion" /></h1>
        <p className="text-sm text-muted-foreground"><T id="shell.copy.formClears" /></p>
      </div>
      <BankQuestionForm
        subject={subject}
        topic={topic.name}
        topicLines={topicLines}
        action={createBankQuestion}
      />
    </main>
  );
}

import { T } from "@/app/admin/T";
import Link from "next/link";

import { MathText } from "@/components/MathText";
import { textToPlain } from "@/lib/mathText";
import {
  isMathQuestion,
  isMissingSubjectColumn,
  readQuestionSubject,
} from "@/components/mathText";
import { Button } from "@/components/ui/button";
import { formatHongKongStamp } from "@/lib/hongKongTime";
import { readServerPreferences } from "@/lib/preferences/server";
import { createClient } from "@/lib/supabase/server";
import { transferGate } from "@/app/admin/transferGate";

import { deleteQuestion } from "./actions";
import { DeleteQuestionButton } from "./DeleteQuestionButton";
import { olderQuestionDeleteVisible } from "./questionAccess";
import { summarizeQuestionSets } from "./questionSets";

export const instant = false;

function truncate(text: string, maxLength: number) {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}…`;
}

function setHref(name: string | null) {
  if (!name) return "/admin/questions?unset=1";
  return `/admin/questions?set=${encodeURIComponent(name)}`;
}

export default async function AdminQuestionsPage({
  searchParams,
}: {
  searchParams: Promise<{ set?: string; unset?: string }>;
}) {
  const held = await transferGate("/admin/questions");
  if (held) return held;
  const prefs = await readServerPreferences();
  const { set: setFilter, unset } = await searchParams;
  const filteringUnset = unset === "1";
  const filteringNamed = !filteringUnset && Boolean(setFilter?.trim());
  const activeSet = filteringNamed ? setFilter!.trim() : null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: profile } = user
    ? await supabase.from("profiles").select("role").eq("id", user.id).single()
    : { data: null };
  const showDelete = olderQuestionDeleteVisible(profile?.role);

  const withSubject = await supabase
    .from("questions")
    .select(
      "id, question_text, category, type, question_set, image_url, created_at, subject",
    )
    .order("created_at", { ascending: false });
  const loaded =
    withSubject.error && isMissingSubjectColumn(withSubject.error.message)
      ? await supabase
          .from("questions")
          .select(
            "id, question_text, category, type, question_set, image_url, created_at",
          )
          .order("created_at", { ascending: false })
      : withSubject;
  const questions = loaded.data?.map((question) => ({
    ...question,
    subject: readQuestionSubject(question),
  }));
  const error = loaded.error;

  const summaries = summarizeQuestionSets(
    (questions ?? []).map((question) => question.question_set),
  );
  const visible = (questions ?? []).filter((question) => {
    if (filteringUnset) return !question.question_set?.trim();
    if (activeSet) return question.question_set?.trim() === activeSet;
    return true;
  });
  const newQuestionHref = activeSet
    ? `/admin/questions/new?set=${encodeURIComponent(activeSet)}`
    : "/admin/questions/new";

  return (
    <main className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-2xl"><T id="shell.account.olderQuestions" /></h1>
          <p className="text-sm text-muted-foreground">
            <T id="shell.copy.groupQuestions" />
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild variant="outline">
            <Link href="/admin/questions/import"><T id="shell.copy.importCsv" /></Link>
          </Button>
          <Button asChild>
            <Link href={newQuestionHref}><T id="shell.copy.newQuestion" /></Link>
          </Button>
        </div>
      </div>

      {error ? (
        <p className="text-sm text-destructive">
          Failed to load questions.
          {error.message.includes("image_url")
            ? " Apply migration 012 before using image questions."
            : ""}
        </p>
      ) : (
        <>
          <h2 className="text-lg"><T id="shell.copy.questionSets" /></h2>
          <p className="text-sm text-muted-foreground">
            <T id="shell.copy.setTag" />
          </p>
          {summaries.length === 0 ? (
            <p className="text-sm text-muted-foreground"><T id="shell.copy.noQuestionsYet" /></p>
          ) : (
            <div className="overflow-x-auto">
            <table className="w-full max-w-xl border-collapse text-left text-sm">
              <thead>
                <tr>
                  <th className="border-b py-3 pr-4"><T id="shell.copy.set" /></th>
                  <th className="border-b py-3 pr-4"><T id="shell.nav.questions" /></th>
                  <th className="border-b py-3"><T id="shell.copy.view" /></th>
                </tr>
              </thead>
              <tbody>
                {summaries.map((summary) => {
                  const selected =
                    (summary.name === null && filteringUnset) ||
                    (summary.name !== null && summary.name === activeSet);
                  return (
                    <tr key={summary.name ?? "__none__"}>
                      <td className="border-b py-3 pr-4">
                        {summary.name ?? <T id="shell.copy.noSet" />}
                      </td>
                      <td className="border-b py-3 pr-4">{summary.count}</td>
                      <td className="border-b py-3">
                        {selected ? (
                          <Link href="/admin/questions" className="hover:underline">
                            <T id="shell.copy.showAll" />
                          </Link>
                        ) : (
                          <Link href={setHref(summary.name)} className="hover:underline"><T id="shell.copy.view" /></Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          )}

          <h2 className="text-lg">
            {filteringUnset ? (
              <T id="shell.copy.noSet" />
            ) : activeSet ? (
              activeSet
            ) : (
              <T id="shell.copy.allQuestions" />
            )}
          </h2>
          {visible.length === 0 ? (
            <p className="text-sm text-muted-foreground"><T id="shell.copy.noQuestionsView" /></p>
          ) : (
            <div className="w-full min-w-0 max-w-full overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr>
                  <th className="border-b py-3 pr-4"><T id="shell.copy.question" /></th>
                  <th className="border-b py-3 pr-4"><T id="shell.copy.set" /></th>
                  <th className="border-b py-3 pr-4"><T id="shell.copy.category" /></th>
                  <th className="border-b py-3 pr-4"><T id="shell.copy.type" /></th>
                  <th className="border-b py-3 pr-4"><T id="shell.copy.image" /></th>
                  <th className="border-b py-3 pr-4"><T id="shell.copy.created" /></th>
                  <th className="border-b py-3"><T id="shell.copy.edit" /></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((question) => (
                  <tr key={question.id}>
                    <td className="border-b py-3 pr-4">
                      {isMathQuestion(question) ? (
                        <MathText
                          text={question.question_text}
                          subject={question.subject}
                          category={question.category}
                          className="max-w-xl"
                        />
                      ) : (
                        truncate(textToPlain(question.question_text), 60)
                      )}
                    </td>
                    <td className="border-b py-3 pr-4">
                      {question.question_set?.trim() || <T id="shell.copy.noSet" />}
                    </td>
                    <td className="border-b py-3 pr-4">{question.category}</td>
                    <td className="border-b py-3 pr-4">{question.type}</td>
                    <td className="border-b py-3 pr-4">
                      {question.image_url ? <T id="shell.copy.yes" /> : ""}
                    </td>
                    <td className="border-b py-3 pr-4">
                      {question.created_at
                        ? formatHongKongStamp(new Date(question.created_at).getTime(), prefs.locale)
                        : ""}
                    </td>
                    <td className="border-b py-3">
                      <div className="flex items-center gap-3">
                        <Link
                          href={`/admin/questions/${question.id}/edit`}
                          className="hover:underline"
                        ><T id="shell.copy.edit" /></Link>
                        {showDelete ? (
                          <DeleteQuestionButton
                            id={question.id}
                            action={deleteQuestion}
                          />
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </>
      )}
    </main>
  );
}

import { T } from "@/app/admin/T";

import { loadTopicLineDrafts } from "../bank/loadTopicLines";
import { SettingsForm } from "./SettingsForm";
import { loadSubjectSettings } from "./loadSubjectSettings";
import { TopicLinesForm } from "./TopicLinesForm";

export async function SettingsBody() {
  const [loaded, lines] = await Promise.all([loadSubjectSettings(), loadTopicLineDrafts()]);

  return (
    <div className="space-y-10">
      {loaded.missing ? (
        <p className="rounded-md border border-border bg-muted px-4 py-3 text-sm text-foreground">
          <T id="shell.copy.settingsWaiting" />
        </p>
      ) : null}
      {loaded.loadFailed ? (
        <p className="text-sm text-destructive">
          <T id="shell.copy.couldNotLoadSettings" />
        </p>
      ) : null}
      {!loaded.missing && !loaded.loadFailed ? <SettingsForm subjects={loaded.subjects} /> : null}

      <section className="max-w-3xl space-y-4">
        <div className="space-y-2">
          <h2 className="text-xl">
            <span className="block">Question lines by topic</span>
            <span className="block text-base font-normal text-muted-foreground">各課題的題目說明</span>
          </h2>
          <p className="text-sm text-muted-foreground">
            <span className="block">
              These lines appear above every question in the topic. A question can replace one language and keep the other. The answer-format line is added from the question type.
            </span>
            <span className="block">
              這些說明會顯示在該課題每一題之上。題目可以只改一種語言。作答格式會按題目類型加上。
            </span>
          </p>
        </div>
        {lines.status === "missing" ? (
          <p className="rounded-md border border-border bg-muted px-4 py-3 text-sm text-foreground">
            <span className="block">Question lines are waiting for a database update.</span>
            <span className="block">題目說明尚未更新資料庫。</span>
          </p>
        ) : null}
        {lines.status === "failed" ? (
          <p className="text-sm text-destructive">
            <span className="block">Could not load question lines.</span>
            <span className="block">未能載入題目說明。</span>
          </p>
        ) : null}
        {lines.status === "ready" ? <TopicLinesForm topics={lines.topics} /> : null}
      </section>
    </div>
  );
}

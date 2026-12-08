import { T } from "@/app/admin/T";
import Link from "next/link";

import { transferGate } from "@/app/admin/transferGate";

import { loadTopicLineLookup } from "@/app/admin/bank/loadTopicLines";
import { INTAKE_WAITING_READ, isMissingSchema } from "@/app/admin/students/schemaError";
import { QuestionInstructionBlock } from "@/components/QuestionInstructionBlock";
import { MathText } from "@/components/MathText";
import { isMissingSubjectColumn, readQuestionSubject } from "@/components/mathText";
import {
  isMissingInstructionColumn,
  resolveInstructionPair,
  topicLineKey,
} from "@/lib/questionInstruction";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { createClient } from "@/lib/supabase/server";

import {
  assignedCountOf,
  isGradeStale,
  scoreResponses,
} from "../exams/gradeScore";
import { ExportForm } from "../results/ExportForm";
import { isMissingMarking } from "../results/markSchema";
import { scoreRow } from "../results/marking";
import { requireStaff } from "../results/staffGate";

import { ReviewActions } from "./ReviewActions";

export const instant = false;

type Nested<T> = T | T[] | null | undefined;

type QueueQuestion = {
  question_text: string | null;
  category: string | null;
  subject?: string | null;
  type?: string | null;
  correct_answer?: string | null;
  instruction_en?: string | null;
  instruction_zh?: string | null;
  instruction_explains_format?: boolean | null;
};

type QueueRow = {
  id: string;
  student_answer: string | null;
  is_correct: boolean | null;
  created_at: string | null;
  test_instances: Nested<{
    id: string;
    students: Nested<{ name: string | null; application_number: string | null }>;
    exams: Nested<{ name: string | null }>;
  }>;
  questions: Nested<QueueQuestion>;
};

function asSingle<T>(value: Nested<T>): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

type GradeGroup = {
  examId: string;
  examName: string;
  rows: Array<{
    id: string;
    name: string | null;
    applicationNumber: string;
    correct: number;
    total: number;
    pendingReview: number;
    finalized: number | null;
    stale: boolean;
  }>;
};

const SCORE_SELECT = `
      id,
      exam_id,
      student_id,
      assigned_question_ids,
      students!inner ( name, application_number ),
      exams!inner ( name ),
      responses ( is_correct, needs_review )
    `;

const SCORE_SELECT_MARKS = `
      id,
      exam_id,
      student_id,
      assigned_question_ids,
      students!inner ( name, application_number ),
      exams!inner ( name ),
      responses ( is_correct, needs_review, response_marks ( state, override_is_correct, system_mark_known ) )
    `;

async function loadGrades(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<{ failed: boolean; groups: GradeGroup[] }> {
  const withMarks = await supabase
    .from("test_instances")
    .select(SCORE_SELECT_MARKS)
    .eq("status", "submitted");
  const loaded =
    withMarks.error && isMissingMarking(withMarks.error)
      ? await supabase.from("test_instances").select(SCORE_SELECT).eq("status", "submitted")
      : withMarks;
  const instanceRows = loaded.data;
  const error = loaded.error;

  if (error) return { failed: true, groups: [] };

  const { data: gradeRows } = await supabase
    .from("grades")
    .select("exam_id, student_id, final_grade");

  const gradeKey = (examId: string, studentId: string) => `${examId}:${studentId}`;
  const gradeByStudent = new Map(
    (gradeRows ?? []).map((grade) => [
      gradeKey(String(grade.exam_id), String(grade.student_id)),
      grade,
    ]),
  );

  const groups = new Map<string, GradeGroup>();
  for (const instance of instanceRows ?? []) {
    const student = asSingle(instance.students);
    const exam = asSingle(instance.exams);
    const examId = String(instance.exam_id);
    const score = scoreResponses(
      (instance.responses ?? []).map((row) => scoreRow(row)),
      assignedCountOf(instance.assigned_question_ids),
    );
    const grade = gradeByStudent.get(gradeKey(examId, String(instance.student_id))) ?? null;
    const group: GradeGroup = groups.get(examId) ?? {
      examId,
      examName: exam?.name ?? "Exam",
      rows: [],
    };
    group.rows.push({
      id: String(instance.id),
      name: student?.name ?? null,
      applicationNumber: student?.application_number ?? "unknown",
      correct: score.correct,
      total: score.total,
      pendingReview: score.pendingReview,
      finalized: grade ? Number(grade.final_grade) : null,
      stale: grade ? isGradeStale(grade.final_grade, score) : false,
    });
    groups.set(examId, group);
  }

  return {
    failed: false,
    groups: [...groups.values()]
      .map((group) => ({
        ...group,
        rows: group.rows.sort((a, b) => a.applicationNumber.localeCompare(b.applicationNumber)),
      }))
      .sort((a, b) => a.examName.localeCompare(b.examName)),
  };
}

function marker(isCorrect: boolean | null) {
  if (isCorrect === true) return <T id="shell.copy.correct" />;
  if (isCorrect === false) return <T id="shell.copy.incorrect" />;
  return <T id="shell.copy.notGraded" />;
}

export default async function ReviewQueuePage() {
  const held = await transferGate("/admin/review");
  if (held) return held;
  const staff = await requireStaff();
  if (!staff.ok) {
    return (
      <main className="space-y-2">
        <h1 className="text-2xl"><T id="shell.nav.results" /></h1>
        <p className="text-sm text-muted-foreground">{staff.error}</p>
      </main>
    );
  }

  const supabase = staff.supabase;
  const gradesPromise = loadGrades(supabase);
  const examsPromise = supabase.from("exams").select("id, name").order("name", { ascending: true });
  const intakePromise = supabase.from("students").select("intake");
  const topicLines = await loadTopicLineLookup(supabase);
  const queueSelect = (question: string) => `
      id,
      student_answer,
      is_correct,
      needs_review,
      created_at,
      test_instances!inner (
        id,
        students!inner ( name, application_number ),
        exams!inner ( name )
      ),
      ${question}
    `;
  const withLines = await supabase
    .from("responses")
    .select(
      queueSelect(
        "questions!inner ( question_text, category, subject, type, correct_answer, instruction_en, instruction_zh, instruction_explains_format )",
      ),
    )
    .eq("needs_review", true)
    .order("created_at", { ascending: true });
  const withSubject =
    withLines.error && isMissingInstructionColumn(withLines.error.message)
      ? await supabase
          .from("responses")
          .select(
            queueSelect(
              "questions!inner ( question_text, category, subject, type, correct_answer )",
            ),
          )
          .eq("needs_review", true)
          .order("created_at", { ascending: true })
      : withLines;
  const loaded =
    withSubject.error && isMissingSubjectColumn(withSubject.error.message)
      ? await supabase
          .from("responses")
          .select(
            queueSelect("questions!inner ( question_text, category, type, correct_answer )"),
          )
          .eq("needs_review", true)
          .order("created_at", { ascending: true })
      : withSubject;
  const data = (loaded.data ?? []) as unknown as QueueRow[];
  const error = loaded.error;

  const grades = await gradesPromise;
  const examsResult = await examsPromise;
  const intakeResult = await intakePromise;
  const rows = (data ?? []).map((row) => {
    const instance = asSingle(row.test_instances);
    const student = asSingle(instance?.students);
    const exam = asSingle(instance?.exams);
    const question = asSingle(row.questions);
    const subject = question ? readQuestionSubject(question) : null;
    const category = question?.category ?? "";
    const lines = resolveInstructionPair(
      question && "instruction_en" in question && typeof question.instruction_en === "string"
        ? question.instruction_en
        : null,
      question && "instruction_zh" in question && typeof question.instruction_zh === "string"
        ? question.instruction_zh
        : null,
      topicLines[topicLineKey(subject, category)],
    );
    return {
      id: row.id,
      instance_id: instance?.id ? String(instance.id) : "",
      student_answer: row.student_answer,
      is_correct: row.is_correct,
      created_at: row.created_at,
      student_name: student?.name ?? null,
      application_number: student?.application_number ?? "unknown",
      exam_name: exam?.name ?? "Unknown exam",
      question_text: question?.question_text ?? "Unknown question",
      category,
      subject,
      answer_type: question && "type" in question && typeof question.type === "string" ? question.type : "",
      instruction_en: lines.en,
      instruction_zh: lines.zh,
      explains_format:
        question != null &&
        "instruction_explains_format" in question &&
        question.instruction_explains_format === true,
      correct_answer:
        question && "correct_answer" in question && typeof question.correct_answer === "string"
          ? question.correct_answer
          : null,
    };
  });

  const examsFailed = Boolean(examsResult.error);
  const exams = (examsResult.data ?? []).flatMap((exam) => {
    const id = typeof exam.id === "string" ? exam.id : "";
    const name = typeof exam.name === "string" ? exam.name : "";
    return id && name ? [{ id, name }] : [];
  });
  const intakeMissing = Boolean(intakeResult.error && isMissingSchema(intakeResult.error));
  const intakeFailed = Boolean(intakeResult.error && !intakeMissing);
  const intakes = intakeMissing
    ? []
    : [
        ...new Set(
          (intakeResult.data ?? [])
            .map((row) => (typeof row.intake === "string" ? row.intake : ""))
            .filter(Boolean),
        ),
      ].sort();

  return (
    <main className="space-y-10">
      <div className="max-w-2xl space-y-2">
        <h1 className="text-2xl"><T id="shell.nav.results" /></h1>
        <p className="text-sm text-muted-foreground">
          <T id="shell.copy.reviewIntro" />
        </p>
      </div>

      <section className="max-w-3xl space-y-3">
        <h2 className="text-lg"><T id="shell.copy.export" /></h2>
        <p className="text-sm text-muted-foreground">
          <T id="shell.copy.exportIntro" />
        </p>
        {intakeMissing ? (
          <p className="text-sm text-muted-foreground">{INTAKE_WAITING_READ}</p>
        ) : null}
        {intakeFailed ? (
          <p className="text-sm text-destructive"><T id="results.page.loadIntakes" /></p>
        ) : null}
        {examsFailed ? (
          <p className="text-sm text-destructive"><T id="results.page.loadExamsExport" /></p>
        ) : exams.length === 0 ? (
          <p className="text-sm text-muted-foreground"><T id="results.page.noExamsExport" /></p>
        ) : (
          <ExportForm exams={exams} intakes={intakes} intakeReady={!intakeMissing} />
        )}
      </section>

      <section className="space-y-6">
        <h2 className="text-lg"><T id="shell.copy.grades" /></h2>
        {grades.failed ? (
          <p className="text-sm text-destructive"><T id="results.page.loadGrades" /></p>
        ) : grades.groups.length === 0 ? (
          <p className="text-sm text-muted-foreground"><T id="results.page.noneSubmitted" /></p>
        ) : (
          grades.groups.map((group) => (
            <div key={group.examId} className="space-y-3">
              <h3 className="text-base">{group.examName}</h3>
              <div className="w-full min-w-0 max-w-full overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr>
                      <th className="border-b py-3 pr-4"><T id="shell.copy.student" /></th>
                      <th className="border-b py-3 pr-4"><T id="schedule.page.application" /></th>
                      <th className="border-b py-3 pr-4"><T id="shell.copy.score" /></th>
                      <th className="border-b py-3"><T id="shell.copy.grade" /></th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.rows.map((row) => (
                      <tr key={row.id}>
                        <td className="border-b py-3 pr-4">
                          <div className="flex flex-col gap-1">
                            <Link href={`/admin/review/${row.id}`} className="hover:underline">
                              {row.name?.trim() || row.applicationNumber}
                            </Link>
                          </div>
                        </td>
                        <td className="border-b py-3 pr-4">{row.applicationNumber}</td>
                        <td className="border-b py-3 pr-4">
                          <T id="results.page.scoreLine" values={{ correct: row.correct, total: row.total }} />
                          {row.pendingReview > 0 ? (
                            <>
                              {" · "}
                              {row.pendingReview === 1 ? (
                                <T id="results.page.oneToReview" />
                              ) : (
                                <T id="results.page.nToReview" values={{ count: row.pendingReview }} />
                              )}
                            </>
                          ) : null}
                        </td>
                        <td className="border-b py-3">
                          <div className="flex flex-wrap gap-2">
                            {row.finalized != null ? (
                              <Badge>
                            <T id="results.page.finalizedShort" values={{ percent: row.finalized }} />
                          </Badge>
                            ) : (
                              <Badge variant="secondary"><T id="schedule.page.notFinalized" /></Badge>
                            )}
                            {row.stale ? (
                              <Badge variant="destructive"><T id="schedule.page.changedSince" /></Badge>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))
        )}
      </section>

      <section className="space-y-6">
        <div className="max-w-2xl space-y-2">
          <h2 className="text-lg"><T id="results.page.writtenWaiting" /></h2>
          <p className="text-sm text-muted-foreground">
            <T id="shell.copy.writtenQueue" />
          </p>
        </div>

      {error ? (
        <p className="text-sm text-destructive">
          Failed to load responses waiting for review.
        </p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground"><T id="shell.copy.noWrittenWaiting" /></p>
      ) : (
        <ul className="space-y-6">
          {rows.map((row, index) => {
            const subjectLine = [row.subject, row.category].filter(Boolean).join(" · ");
            const wrong = row.is_correct === false;
            return (
            <li key={row.id}>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base font-medium">
                    {row.student_name?.trim() || row.application_number}
                  </CardTitle>
                  <CardDescription>
                    {row.application_number} · {row.exam_name}
                    {subjectLine ? ` · ${subjectLine}` : ""}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <QuestionInstructionBlock
                    subject={row.subject}
                    category={row.category}
                    type={row.answer_type}
                    instructionEn={row.instruction_en}
                    instructionZh={row.instruction_zh}
                    explainsFormat={row.explains_format}
                  />
                  <p className="leading-relaxed">
                    <MathText
                      text={row.question_text}
                      subject={row.subject}
                      category={row.category}
                    />
                  </p>
                  <div
                    className={
                      wrong
                        ? "space-y-2 rounded-md border border-destructive bg-destructive/10 p-4"
                        : "space-y-2 rounded-md border bg-muted/40 p-4"
                    }
                  >
                    <p className="text-sm font-medium"><T id="results.page.studentAnswer" /></p>
                    <p className="whitespace-pre-wrap text-base">
                      {row.student_answer?.trim() ? row.student_answer : "(empty answer)"}
                    </p>
                  </div>
                  <div className="space-y-2 rounded-md border p-4">
                    <p className="text-sm font-medium"><T id="shell.copy.correctAnswer" /></p>
                    <p className="whitespace-pre-wrap text-base">
                      {row.correct_answer?.trim() ? (
                        <MathText
                          text={row.correct_answer}
                          subject={row.subject}
                          category={row.category}
                        />
                      ) : (
                        "(none stored)"
                      )}
                    </p>
                  </div>
                  <Badge
                    variant={
                      row.is_correct === true
                        ? "default"
                        : wrong
                          ? "destructive"
                          : "secondary"
                    }
                  >
                    {marker(row.is_correct)}
                  </Badge>
                  {row.instance_id ? (
                    <p className="text-sm">
                      <Link href={`/admin/review/${row.instance_id}`} className="hover:underline">
                        Review all answers
                      </Link>
                    </p>
                  ) : null}
                </CardContent>
                <CardFooter>
                  <ReviewActions responseId={row.id} primary={index === 0} />
                </CardFooter>
              </Card>
            </li>
            );
          })}
        </ul>
      )}
      </section>
    </main>
  );
}

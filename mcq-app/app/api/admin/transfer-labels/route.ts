import { readFile } from "node:fs/promises";
import path from "node:path";

import { zipSync } from "fflate";
import { NextResponse, type NextRequest } from "next/server";

import { buildQrSheetPdf, QR_FONT_FILE } from "@/app/admin/exams/qrPdf";
import { parseCopies, parseSkip } from "@/app/admin/exams/labelSheet";
import {
  buildTransferLabels,
  splitLabelGroups,
  type TransferPrintRow,
} from "@/app/admin/exams/transferSheet";
import { INTAKE_RE } from "@/app/admin/students/intakeLabel";
import { isMissingSchema } from "@/app/admin/students/schemaError";
import { isStaffRole } from "@/lib/staffRole";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

const MAX_STUDENTS = 500;

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item === "string" && item.length > 0 && !ids.includes(item)) ids.push(item);
  }
  return ids;
}

function copiesMap(value: unknown): Record<string, number> | null {
  if (value == null) return {};
  if (typeof value !== "object" || Array.isArray(value)) return null;
  const copies: Record<string, number> = {};
  for (const [id, raw] of Object.entries(value as Record<string, unknown>)) {
    const parsed = parseCopies(raw);
    if (!parsed) return null;
    copies[id] = parsed;
  }
  return copies;
}

function studentsPerFile(value: unknown): number | null | "invalid" {
  if (value == null || value === "") return null;
  const number = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isInteger(number) || number < 1 || number > MAX_STUDENTS) return "invalid";
  return number;
}

function streamBytes(bytes: Uint8Array, headers: Record<string, string>) {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const size = 64 * 1024;
      for (let offset = 0; offset < bytes.length; offset += size) {
        controller.enqueue(bytes.subarray(offset, Math.min(offset + size, bytes.length)));
      }
      controller.close();
    },
  });
  return new NextResponse(stream, { status: 200, headers });
}

function fileBase(intakes: string[]): string {
  const unique = [...new Set(intakes.filter((intake) => INTAKE_RE.test(intake)))];
  if (unique.length === 1 && unique[0]) return `transfer-labels-${unique[0]}`;
  return "transfer-labels";
}

/**
 * Read transfer students and return a label PDF.
 * This route does not call createPendingQrCodes or loadPendingQrCodes,
 * and it does not write test_instances or any other row.
 */
export async function POST(request: NextRequest) {
  let body: {
    studentIds?: unknown;
    copies?: unknown;
    skipFirst?: unknown;
    startEachStudentInNewColumn?: unknown;
    cutGuides?: unknown;
    studentsPerFile?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return jsonError("invalid_json", 400);
  }

  const studentIds = stringList(body.studentIds);
  if (studentIds.length === 0) return jsonError("no_students_selected", 400);
  if (studentIds.length > MAX_STUDENTS) return jsonError("too_many_students", 400);
  const copies = copiesMap(body.copies);
  const skipFirst = parseSkip(body.skipFirst);
  const perFile = studentsPerFile(body.studentsPerFile);
  if (!copies || skipFirst == null || perFile === "invalid") return jsonError("invalid_json", 400);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return jsonError("not_authenticated", 401);

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (!isStaffRole(profile?.role)) return jsonError("not_staff", 403);

  const loaded: TransferPrintRow[] = [];
  for (let offset = 0; offset < studentIds.length; offset += 100) {
    const slice = studentIds.slice(offset, offset + 100);
    const result = await supabase
      .from("students")
      .select("id, name, chinese_name, application_number, intake, level")
      .in("id", slice);
    if (result.error) {
      if (isMissingSchema(result.error)) return jsonError("level_not_ready", 400);
      return jsonError("could_not_load_students", 500);
    }
    for (const row of result.data ?? []) {
      loaded.push({
        id: String(row.id),
        englishName: typeof row.name === "string" ? row.name : "",
        chineseName: typeof row.chinese_name === "string" ? row.chinese_name : "",
        applicationNumber: typeof row.application_number === "string" ? row.application_number : "",
        level: typeof row.level === "string" ? row.level : "",
        intake: typeof row.intake === "string" ? row.intake : "",
      });
    }
  }

  if (loaded.length !== studentIds.length) return jsonError("student_not_found", 400);
  const built = buildTransferLabels(loaded, copies);
  if ("error" in built) {
    return jsonError(built.error === "not_transfer" ? "not_a_transfer_student" : "incomplete_student", 400);
  }

  const groups = splitLabelGroups(built.labels, perFile);
  const fontBytes = new Uint8Array(await readFile(path.join(process.cwd(), "assets/fonts", QR_FONT_FILE)));
  const pdfs: Uint8Array[] = [];
  try {
    for (const group of groups) {
      pdfs.push(
        await buildQrSheetPdf({
          fontBytes,
          students: group,
          skipFirst,
          startEachStudentInNewColumn: body.startEachStudentInNewColumn === true,
          cutGuides: body.cutGuides === true,
        }),
      );
    }
  } catch (error) {
    if (error instanceof Error && (error.name === "QrUnprintableNameError" || error.name === "QrNameDoesNotFitError")) {
      return NextResponse.json({ error: error.name === "QrUnprintableNameError" ? "font_missing_glyphs" : "name_does_not_fit", message: error.message }, { status: 400 });
    }
    console.error("transfer-labels: failed to build the sheet");
    return jsonError("could_not_build_labels", 500);
  }

  const base = fileBase(loaded.map((row) => row.intake));
  const shared = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Label-Students": String(built.labels.length),
    "X-Label-Files": String(pdfs.length),
  };

  if (pdfs.length === 1 && pdfs[0]) {
    return streamBytes(pdfs[0], {
      ...shared,
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${base}.pdf"`,
    });
  }

  const files: Record<string, Uint8Array> = {};
  pdfs.forEach((pdf, index) => {
    files[`${base}-${index + 1}-of-${pdfs.length}.pdf`] = pdf;
  });
  const zipped = zipSync(files);
  return streamBytes(zipped, {
    ...shared,
    "Content-Type": "application/zip",
    "Content-Disposition": `attachment; filename="${base}.zip"`,
  });
}

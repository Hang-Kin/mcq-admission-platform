"use server";

import { revalidatePath } from "next/cache";

import {
  classifyReceptionRows,
  formatReceptionSummary,
  rowsToUpdate,
  tallyReceptionPreview,
  type ClassifiedReceptionRow,
  type ReceptionPreviewCounts,
} from "@/lib/reception/importClassify";
import { loadReceptionStudents } from "@/lib/reception/loadStudents";
import { readReceptionFile } from "@/lib/reception/readFile";
import { requireReceptionAdmin } from "@/lib/reception/requireRole";
import { REFERENCE_WAITING_WRITE } from "@/lib/reception/schema";

export type ReceptionPreviewResult = {
  error?: string;
  counts?: ReceptionPreviewCounts;
  rows?: ClassifiedReceptionRow[];
};

export type ReceptionConfirmResult = {
  error?: string;
  summary?: string;
};

async function fileFromForm(formData: FormData): Promise<{ name: string; bytes: Uint8Array } | { error: string }> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a .xlsx or .csv file." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  return { name: file.name, bytes };
}

export async function previewReceptionImport(formData: FormData): Promise<ReceptionPreviewResult> {
  const auth = await requireReceptionAdmin("Only an admin can import 參考編號.");
  if ("error" in auth) return { error: auth.error ?? "Only an admin can import 參考編號." };

  const uploaded = await fileFromForm(formData);
  if ("error" in uploaded) return { error: uploaded.error };

  const sheet = await readReceptionFile(uploaded.name, uploaded.bytes);
  if (!sheet.ok) return { error: sheet.error };

  const loaded = await loadReceptionStudents(auth.supabase);
  if (loaded.waiting) return { error: REFERENCE_WAITING_WRITE };
  if (loaded.error) return { error: "Could not read the student list." };

  const rows = classifyReceptionRows(sheet.rows, loaded.students);
  return { counts: tallyReceptionPreview(rows), rows };
}

export async function confirmReceptionImport(formData: FormData): Promise<ReceptionConfirmResult> {
  const auth = await requireReceptionAdmin("Only an admin can import 參考編號.");
  if ("error" in auth) return { error: auth.error ?? "Only an admin can import 參考編號." };

  const uploaded = await fileFromForm(formData);
  if ("error" in uploaded) return { error: uploaded.error };

  const sheet = await readReceptionFile(uploaded.name, uploaded.bytes);
  if (!sheet.ok) return { error: sheet.error };

  const loaded = await loadReceptionStudents(auth.supabase);
  if (loaded.waiting) return { error: REFERENCE_WAITING_WRITE };
  if (loaded.error) return { error: "Could not read the student list." };

  const classified = classifyReceptionRows(sheet.rows, loaded.students);
  const updates = rowsToUpdate(classified);
  let updated = 0;
  for (const row of updates) {
    const { error } = await auth.supabase
      .from("students")
      .update({
        reference_no: row.referenceNo,
        name: row.englishName,
        chinese_name: row.chineseName,
      })
      .eq("id", row.studentId);
    if (error) {
      return {
        error: `Stopped after ${updated} updates. A later row could not be saved.`,
      };
    }
    updated += 1;
  }

  revalidatePath("/admin/students");
  revalidatePath("/admin/reception/import");
  revalidatePath("/admin/reception/backup-sheet");
  revalidatePath("/staff/reception");
  return {
    summary: formatReceptionSummary({
      updated,
      skipped: classified.length - updated,
    }),
  };
}

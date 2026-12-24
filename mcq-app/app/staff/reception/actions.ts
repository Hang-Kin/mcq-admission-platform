"use server";

import { extractReferenceNo } from "@/lib/reception/referenceNo";
import {
  findByReferenceNo,
  searchReceptionStudents,
  type ReceptionStudent,
} from "@/lib/reception/loadStudents";
import { requireReceptionStaff } from "@/lib/reception/requireRole";
import { REFERENCE_WAITING_READ } from "@/lib/reception/schema";

export type ReceptionLookupResult =
  | { ok: true; student: ReceptionStudent }
  | { ok: false; error: string; matches?: ReceptionStudent[] };

function publicStudent(student: ReceptionStudent): ReceptionStudent {
  return student;
}

export async function lookupReceptionScan(raw: string): Promise<ReceptionLookupResult> {
  const auth = await requireReceptionStaff("Only staff can use reception.");
  if ("error" in auth) return { ok: false, error: auth.error ?? "Only staff can use reception." };

  const referenceNo = extractReferenceNo(raw);
  if (!referenceNo) {
    return { ok: false, error: "Not found: invalid scan" };
  }

  const found = await findByReferenceNo(auth.supabase, referenceNo);
  if (found.waiting) return { ok: false, error: REFERENCE_WAITING_READ };
  if (found.error) return { ok: false, error: "Could not look up that scan." };
  if (found.students.length === 0) {
    return { ok: false, error: `Not found: ${referenceNo}` };
  }
  if (found.students.length > 1) {
    return {
      ok: false,
      error: `參考編號 ${referenceNo} matches more than one student. No label was chosen.`,
      matches: found.students.map(publicStudent),
    };
  }
  return { ok: true, student: publicStudent(found.students[0]!) };
}

export async function searchReceptionFallback(query: string): Promise<ReceptionLookupResult> {
  const auth = await requireReceptionStaff("Only staff can use reception.");
  if ("error" in auth) return { ok: false, error: auth.error ?? "Only staff can use reception." };

  const found = await searchReceptionStudents(auth.supabase, query);
  if (found.waiting) return { ok: false, error: REFERENCE_WAITING_READ };
  if (found.error) return { ok: false, error: "Could not search students." };
  if (found.students.length === 0) {
    return { ok: false, error: `Not found: ${query.trim() || "search"}` };
  }
  if (found.students.length > 1) {
    return {
      ok: false,
      error: "More than one student matches. Choose one. The system will not guess.",
      matches: found.students.map(publicStudent),
    };
  }
  return { ok: true, student: publicStudent(found.students[0]!) };
}

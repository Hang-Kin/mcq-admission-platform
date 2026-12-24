import { isMissingSchema } from "@/app/admin/students/schemaError";

export const REFERENCE_WAITING_READ =
  "參考編號 is waiting for a database update. Reception lookup cannot run yet.";

export const REFERENCE_WAITING_WRITE =
  "參考編號 is waiting for a database update. Nothing was saved.";

export function isMissingReferenceColumn(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  if (isMissingSchema(error)) return true;
  const message = (error.message ?? "").toLowerCase();
  return message.includes("reference_no");
}

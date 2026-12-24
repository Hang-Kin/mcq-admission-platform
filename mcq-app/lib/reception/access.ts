import { isStaffRole } from "@/lib/staffRole";

export type ReceptionAccess = "ok" | "sign-in" | "denied" | "admin-only";

/** Page gate used by /staff/reception and the admin reception pages. */
export function receptionPageAccess(input: {
  signedIn: boolean;
  role: string | null | undefined;
  adminOnly?: boolean;
}): ReceptionAccess {
  if (!input.signedIn) return "sign-in";
  if (!isStaffRole(input.role)) return "denied";
  if (input.adminOnly && input.role !== "admin") return "admin-only";
  return "ok";
}

export type InstanceStatus = "none" | "pending" | "in_progress" | "submitted";

export type QrStudent = {
  id: string;
  name: string | null;
  chineseName?: string | null;
  application_number: string;
  intake: string | null;
  level?: string | null;
  instanceStatus: InstanceStatus;
  /** Existing token for the on-screen preview. Null when there is no code yet. */
  accessToken?: string | null;
};

export type QuestionSetOption = {
  name: string;
  count: number;
};

export function normalizeInstanceStatus(status: string | null | undefined): InstanceStatus {
  if (status === "pending" || status === "in_progress" || status === "submitted") {
    return status;
  }
  if (!status) return "none";
  return "in_progress";
}

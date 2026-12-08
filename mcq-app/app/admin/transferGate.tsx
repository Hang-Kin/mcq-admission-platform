import { currentExamMode } from "@/app/admin/exams/examInsert";

import { TransferModeNotice } from "./TransferModeNotice";
import { isTransferHiddenRoute } from "./transferRoutes";

/** Null when the page should render. A notice when Transfer mode hides this address. */
export async function transferGate(pathname: string) {
  if (!isTransferHiddenRoute(pathname)) return null;
  const mode = await currentExamMode();
  if (mode !== "transfer") return null;
  return <TransferModeNotice />;
}

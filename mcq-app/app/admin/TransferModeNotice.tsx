import Link from "next/link";

import { t } from "@/lib/i18n";

/** Both languages stay on screen. The language switch does not hide either line. */
export function TransferModeNotice() {
  return (
    <main className="max-w-2xl space-y-4">
      <h1 className="text-2xl text-foreground">{t("shell.copy.transferBlockedTitle", "en")}</h1>
      <p className="text-sm text-foreground">{t("shell.copy.transferBlockedBody", "en")}</p>
      <p className="text-sm text-foreground">{t("shell.copy.transferBlockedBody", "zh-Hant")}</p>
      <p>
        <Link href="/admin" className="text-primary underline-offset-4 hover:underline">
          {t("shell.copy.backHome", "en")}
          <span className="mx-2 text-muted-foreground">/</span>
          {t("shell.copy.backHome", "zh-Hant")}
        </Link>
      </p>
    </main>
  );
}

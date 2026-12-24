import { Suspense } from "react";
import { redirect } from "next/navigation";

import { SiteFrame } from "@/components/site-frame";
import { receptionAccessOrRedirect } from "@/lib/reception/requireRole";

async function StaffGate({ children }: { children: React.ReactNode }) {
  const access = await receptionAccessOrRedirect(false);
  if (access === "sign-in") redirect("/auth/login");
  if (access !== "ok") redirect("/protected");
  return children;
}

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <SiteFrame pathname="/staff">
      <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
        <StaffGate>{children}</StaffGate>
      </Suspense>
    </SiteFrame>
  );
}

import { redirect } from "next/navigation";

import { receptionAccessOrRedirect } from "@/lib/reception/requireRole";

export async function ReceptionAdminGate({ children }: { children: React.ReactNode }) {
  const access = await receptionAccessOrRedirect(true);
  if (access === "sign-in") redirect("/auth/login");
  if (access === "denied") redirect("/protected");
  if (access === "admin-only") {
    return (
      <main className="max-w-2xl space-y-2">
        <h1 className="text-2xl text-foreground">Admin only</h1>
        <p className="text-sm text-muted-foreground">
          Only an admin can import 參考編號 or print the reception backup sheet.
        </p>
      </main>
    );
  }
  return children;
}

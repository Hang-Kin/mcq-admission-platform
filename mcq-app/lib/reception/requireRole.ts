import { createClient } from "@/lib/supabase/server";
import { isStaffRole } from "@/lib/staffRole";

import { receptionPageAccess } from "./access";

export async function readReceptionRole(): Promise<{
  signedIn: boolean;
  role: string | null;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { signedIn: false, role: null };
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  const role = typeof profile?.role === "string" ? profile.role : null;
  return { signedIn: true, role };
}

export async function requireReceptionStaff(denied: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You are not signed in. Refresh and log in again." } as const;
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (!isStaffRole(profile?.role)) return { error: denied } as const;
  return { supabase, role: profile?.role ?? "" } as const;
}

export async function requireReceptionAdmin(denied: string) {
  const auth = await requireReceptionStaff(denied);
  if ("error" in auth) return auth;
  if (auth.role !== "admin") return { error: denied } as const;
  return auth;
}

export async function receptionAccessOrRedirect(adminOnly = false) {
  const identity = await readReceptionRole();
  return receptionPageAccess({ ...identity, adminOnly });
}

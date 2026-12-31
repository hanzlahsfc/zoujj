import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { PackageTier } from "@/lib/payments";
import { safeRedirectPath } from "@/lib/redirect";

export type MemberProfileSummary = {
  id: string;
  full_name: string | null;
  role: "member" | "admin";
  is_complete: boolean;
  status: "active" | "suspended";
  package_tier: PackageTier;
  is_admin_managed: boolean;
  is_profile_locked: boolean;
  self_service_paid: boolean;
};

// Session + own profile for server components. Redirects anonymous users.
export async function getMember(returnTo?: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    const safeReturn = returnTo ? safeRedirectPath(returnTo, "") : "";
    redirect(safeReturn ? `/login?next=${encodeURIComponent(safeReturn)}` : "/login");
  }
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, role, is_complete, status, package_tier, is_admin_managed, is_profile_locked, self_service_paid")
    .eq("id", user.id)
    .single();
  const profile = data as MemberProfileSummary | null;
  if (profile?.status === "suspended") redirect("/suspended");
  return { supabase, user, profile };
}

// Backend gate: incomplete profiles can't go past profile editing.
// (DB functions also call public.require_complete_profile() - this is the UX layer.)
// Accepts a returnTo path to redirect to after profile completion.
export async function requireCompleteMember(returnTo?: string) {
  const m = await getMember(returnTo);
  if (!m.profile?.is_complete) {
    // Validate returnTo to prevent open redirects
    const safeReturn = returnTo ? safeRedirectPath(returnTo, "") : "";
    const redirectPath = safeReturn
      ? `/lounge/profile?returnTo=${encodeURIComponent(safeReturn)}`
      : "/lounge/profile";
    redirect(redirectPath);
  }
  return m;
}

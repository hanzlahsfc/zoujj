import "server-only";
import { redirect } from "next/navigation";
import { getMember } from "@/lib/member";
import { createServiceClient } from "@/lib/supabase/service";
import type { WebsitePhoto } from "@/lib/website-registration";

export async function websiteMember(submissionId?: number) {
  const { supabase, user, profile } = await getMember();
  if (!user.email_confirmed_at || !user.email || profile?.is_profile_locked || profile?.is_admin_managed) return null;
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) throw Error("Could not verify your session");
  if (data?.nextLevel === "aal2" && data.currentLevel !== "aal2") {
    const next = submissionId ? `/lounge/website-registration?submission=${submissionId}` : "/lounge/website-registration";
    redirect(`/mfa?next=${encodeURIComponent(next)}`);
  }
  return { id: user.id, email: user.email.toLowerCase() };
}

export async function pendingRegistration(email: string, id?: number) {
  let query = createServiceClient().from("website_registrations")
    .select("submission_id,details,photos").eq("email", email).is("claimed_by", null);
  if (id !== undefined) query = query.eq("submission_id", id);
  const { data, error } = await query.order("submission_id", { ascending: false }).limit(1).maybeSingle();
  if (error) throw Error("Could not load your website submission");
  return data as { submission_id: number; details: Record<string,string | number>; photos: WebsitePhoto[] } | null;
}

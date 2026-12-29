"use server";

import { requireAdmin } from "@/lib/admin";

/** Admin-only audit log entry when a profile PDF is downloaded. */
export async function logProfilePdfDownload(
  profileId: string,
  profileCode: string,
): Promise<{ ok: boolean; error?: string }> {
  const { supabase, user } = await requireAdmin();
  if (!profileId || !profileCode) return { ok: false, error: "Missing profile code." };
  const { error } = await supabase.from("profile_code_logs").insert({
    profile_id: profileId,
    profile_code: profileCode,
    event: "pdf_downloaded",
    actor_id: user.id,
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

"use server";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

const MANAGED_LOGIN_SUFFIX = "@managed.zoujj.internal";

export async function requestPasswordReset(email: string): Promise<{ error?: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return { error: "Enter a valid email address." };

  // Managed presentation logins use non-deliverable @managed.zoujj.internal addresses.
  // Never ask GoTrue to email those. Client contact emails are NOT Auth identities, so
  // recover against a contact address simply finds no user — still return a generic OK.
  if (cleanEmail.endsWith(MANAGED_LOGIN_SUFFIX)) {
    try {
      const service = createServiceClient();
      await service.rpc("suppress_managed_auth_email", {
        p_email: cleanEmail,
        p_action: "password_reset",
      });
    } catch {
      // Missing service role in some envs — still do not call resetPasswordForEmail.
    }
    return {};
  }

  // Optional: if this address is recorded as an admin-only managed contact, log to dashboard
  // via service_role (RPC is not callable by anon/authenticated). Never reveal the match.
  try {
    const service = createServiceClient();
    const { data: suppressed } = await service.rpc("suppress_managed_auth_email", {
      p_email: cleanEmail,
      p_action: "password_reset",
    });
    if (suppressed) return {};
  } catch {
    // Proceed with normal reset when service role is unavailable.
  }

  const supabase = await createClient();
  const hdrs = await headers();
  const origin =
    hdrs.get("origin") ||
    (hdrs.get("host") ? `${hdrs.get("x-forwarded-proto") ?? "https"}://${hdrs.get("host")}` : "");

  const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
    redirectTo: origin ? `${origin}/auth/callback?next=/lounge/security` : undefined,
  });
  // Always return a generic success shape to avoid account enumeration.
  if (error) return {};
  return {};
}

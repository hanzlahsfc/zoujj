"use server";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { parseEventSlug } from "@/app/registration/event-param";
import { applyEventToUser, resolveEventBySlug } from "@/app/registration/apply-event";

/**
 * Apply the optional event slug to the signed-in user's profile.
 * Called right after email/password signup when a session already exists.
 * Never throws or fails signup: unknown/invalid slugs are ignored.
 */
export async function applySignupEvent(
  rawSlug: string,
  accessToken?: string
): Promise<{ ok: boolean; eventName?: string }> {
  try {
    if (!parseEventSlug(rawSlug)) return { ok: true };
    let userId: string | null = null;
    try {
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      userId = data.user?.id ?? null;
    } catch {
      userId = null;
    }
    if (!userId && typeof accessToken === "string" && accessToken) {
      try {
        const db = createServiceClient();
        const { data } = await db.auth.getUser(accessToken);
        userId = data.user?.id ?? null;
      } catch {
        userId = null;
      }
    }
    if (!userId) return { ok: false };
    const event = await applyEventToUser(userId, rawSlug);
    return event ? { ok: true, eventName: event.name || undefined } : { ok: false };
  } catch {
    return { ok: false };
  }
}

/** Look up the event name for display on the signup page (optional UI). */
export async function getSignupEventName(rawSlug: string): Promise<string | null> {
  try {
    const event = await resolveEventBySlug(rawSlug);
    return event?.name || null;
  } catch {
    return null;
  }
}

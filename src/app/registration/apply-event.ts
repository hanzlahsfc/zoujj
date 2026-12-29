import "server-only";
import { createServiceClient } from "@/lib/supabase/service";
import { parseEventSlug } from "./event-param";

export type SignupEvent = { id: string; name: string };

/**
 * Resolve a client-supplied event slug to a trusted event id server-side.
 * Unknown slugs, invalid input and missing tables/functions return null.
 */
export async function resolveEventBySlug(rawSlug: unknown): Promise<SignupEvent | null> {
  const slug = parseEventSlug(rawSlug);
  if (!slug) return null;
  try {
    const db = createServiceClient();
    const { data, error } = await db
      .from("zoujj_events")
      .select("id, name")
      .eq("slug", slug)
      .maybeSingle();
    if (error || !data || typeof data.id !== "string" || !data.id) return null;
    return { id: data.id, name: typeof data.name === "string" ? data.name : "" };
  } catch {
    return null;
  }
}

/**
 * Attach the authenticated user's profile to the event matching the slug.
 * Only fills a null event_id, so an existing event membership is never moved.
 * Returns the resolved event when the profile was updated or already matches it.
 */
export async function applyEventToUser(userId: string, rawSlug: unknown): Promise<SignupEvent | null> {
  if (!userId) return null;
  const event = await resolveEventBySlug(rawSlug);
  if (!event) return null;
  try {
    const db = createServiceClient();
    const { error } = await db
      .from("profiles")
      .update({ event_id: event.id })
      .eq("id", userId)
      .is("event_id", null);
    if (error) return null;
    return event;
  } catch {
    return null;
  }
}

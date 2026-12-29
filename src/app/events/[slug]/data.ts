import "server-only";
import { createServiceClient } from "@/lib/supabase/service";

/** The signed-in visitor's own registration for one event. */
export type EventRegistrationSummary = {
  attendees: number;
  /** Total owed for the registration (entry fee × attendees), in PKR. */
  feePkr: number;
  paid: boolean;
};

/**
 * Load the caller's registration row for an event.
 *
 * public.zoujj_event_registrations has RLS enabled with no member policies and
 * no grants to anon/authenticated (migration 057), so the cookie-bound client
 * cannot select from it. The caller must pass a userId that was just verified
 * through supabase.auth.getUser(); the service-role client only ever reads the
 * single row matching (event_id, user_id). Any error (missing env, migration
 * not applied yet) is treated as "not registered" so the landing page still
 * renders the join form.
 */
export async function getMyEventRegistration(
  eventId: string,
  userId: string
): Promise<EventRegistrationSummary | null> {
  if (!eventId || !userId) return null;
  try {
    const db = createServiceClient();
    const { data, error } = await db
      .from("zoujj_event_registrations")
      .select("attendees, fee_pkr, paid")
      .eq("event_id", eventId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error || !data) return null;
    const row = data as { attendees?: unknown; fee_pkr?: unknown; paid?: unknown };
    const attendees = Number(row.attendees);
    const feePkr = Number(row.fee_pkr);
    return {
      attendees: Number.isFinite(attendees) && attendees > 0 ? Math.round(attendees) : 1,
      feePkr: Number.isFinite(feePkr) && feePkr > 0 ? Math.round(feePkr) : 0,
      paid: row.paid === true,
    };
  } catch {
    return null;
  }
}

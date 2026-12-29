"use server";

import { revalidatePath } from "next/cache";
import { isValidEventSlug } from "@/lib/events";
import { createClient } from "@/lib/supabase/server";
import { MAX_JOIN_ATTENDEES } from "./fee";

export type JoinEventState =
  | { status: "idle" }
  | { status: "error"; error: string }
  | { status: "joined"; attendees: number; totalPkr: number; already: boolean };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapJoinError(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes("not authenticated")) {
    return "Your session has expired. Please log in again to join this event.";
  }
  if (lower.includes("event not found")) {
    return "This event could not be found.";
  }
  if (lower.includes("registration closed")) {
    return "Registration for this event is closed.";
  }
  if (lower.includes("attendees must be")) {
    return `Choose between 1 and ${MAX_JOIN_ATTENDEES} attendees.`;
  }
  return "Could not join this event right now. Please try again.";
}

/**
 * Register the signed-in visitor (or update their head count) for an event
 * through public.event_join(p_event, p_attendees). The RPC computes the total
 * owed and returns { fee_pkr, attendees, total_pkr, already }.
 */
export async function joinEvent(
  _prev: JoinEventState,
  formData: FormData
): Promise<JoinEventState> {
  const eventId = String(formData.get("event_id") ?? "").trim();
  const slug = String(formData.get("slug") ?? "").trim();
  const attendees = Number(formData.get("attendees"));

  if (!UUID_RE.test(eventId)) {
    return { status: "error", error: "This event link is not valid." };
  }
  if (
    !Number.isInteger(attendees) ||
    attendees < 1 ||
    attendees > MAX_JOIN_ATTENDEES
  ) {
    return {
      status: "error",
      error: `Choose between 1 and ${MAX_JOIN_ATTENDEES} attendees.`,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      status: "error",
      error: "Please log in to join this event.",
    };
  }

  const { data, error } = await supabase.rpc("event_join", {
    p_event: eventId,
    p_attendees: attendees,
  });
  if (error) {
    return { status: "error", error: mapJoinError(error.message ?? "") };
  }

  const raw = (Array.isArray(data) ? data[0] : data) as
    | { fee_pkr?: unknown; attendees?: unknown; total_pkr?: unknown; already?: unknown }
    | null
    | undefined;
  const outAttendees = Number(raw?.attendees);
  const outTotal = Number(raw?.total_pkr ?? raw?.fee_pkr);
  if (!raw || !Number.isFinite(outAttendees) || !Number.isFinite(outTotal)) {
    return {
      status: "error",
      error: "Could not confirm your registration. Please try again.",
    };
  }

  if (isValidEventSlug(slug)) {
    revalidatePath(`/events/${slug}`);
  }

  return {
    status: "joined",
    attendees: Math.round(outAttendees),
    totalPkr: Math.max(0, Math.round(outTotal)),
    already: raw.already === true,
  };
}

"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { isValidEventSlug, slugifyEventName } from "@/lib/events";

export type EventActionState = { error?: string; ok?: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function admin() {
  const { supabase, user } = await requireAdmin();
  await supabase.rpc("rate_limit_me", { p_action: "admin", p_capacity: 60, p_refill_per_min: 30 });
  return { supabase, adminUser: user };
}

function msg(e: string) {
  const lower = e.toLowerCase();
  if (lower.includes("admin only")) return "Admin access required.";
  if (lower.includes("rate limit")) return "Too many actions - please wait a minute.";
  if (lower.includes("duplicate key") || lower.includes("already exists")) {
    return "That slug is already in use. Choose a different slug.";
  }
  if (lower.includes("invalid input syntax for type date")) return "Enter a valid event date.";
  return e.slice(0, 240) || "Something went wrong.";
}

function isValidDate(value: string) {
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function clean(value: FormDataEntryValue | null, max = 120) {
  const v = String(value ?? "").trim();
  return v ? v.slice(0, max) : "";
}

export async function upsertEvent(_prev: EventActionState, form: FormData): Promise<EventActionState> {
  const { supabase } = await admin();

  const idRaw = clean(form.get("id"), 36);
  if (idRaw && !UUID_RE.test(idRaw)) return { error: "Invalid event id." };
  const id = idRaw || null;

  const name = clean(form.get("name"), 160);
  const city = clean(form.get("city"), 80);
  const venue = clean(form.get("venue"), 160);
  const eventDate = clean(form.get("event_date"), 10);
  const timeLabel = clean(form.get("time_label"), 80);
  const description = clean(form.get("description"), 2000);
  const slugInput = clean(form.get("slug"), 60).toLowerCase();
  const slug = slugInput || (name ? slugifyEventName(name) : "");

  if (!name) return { error: "Event name is required." };
  if (!slug || !isValidEventSlug(slug)) {
    return { error: "Slug must be lowercase letters, numbers and single hyphens (for example gulshan-ravi-27-dec)." };
  }
  if (!isValidDate(eventDate)) return { error: "Enter a valid event date." };
  if (!city) return { error: "City is required." };
  if (!venue) return { error: "Venue is required." };

  const limitRaw = clean(form.get("contact_limit"), 6);
  const contactLimit = limitRaw ? Number(limitRaw) : 5;
  if (!Number.isInteger(contactLimit) || contactLimit < 1 || contactLimit > 100) {
    return { error: "Contact limit must be a whole number between 1 and 100." };
  }

  const registrationOpen = form.get("registration_open") === "on";

  const feeRaw = clean(form.get("entry_fee_pkr"), 7);
  const entryFee = feeRaw ? Number(feeRaw) : 0;
  if (!Number.isInteger(entryFee) || entryFee < 0 || entryFee > 1000000) {
    return { error: "Entry fee must be a whole number between 0 and 1,000,000." };
  }

  const { data: savedId, error } = await supabase.rpc("admin_event_upsert", {
    p_id: id,
    p_slug: slug,
    p_name: name,
    p_city: city,
    p_venue: venue,
    p_event_date: eventDate,
    p_time_label: timeLabel || null,
    p_description: description || null,
    p_contact_limit: contactLimit,
    p_registration_open: registrationOpen,
  });
  if (error) return { error: msg(error.message) };

  const eventId = id ?? (typeof savedId === "string" ? savedId : null);
  if (eventId) {
    const { error: feeError } = await supabase.rpc("admin_event_set_fee", {
      p_id: eventId,
      p_fee: entryFee,
    });
    if (feeError) return { error: msg(feeError.message) };
  }

  revalidatePath("/admin/events");
  if (id) revalidatePath(`/admin/events/${id}`);
  revalidatePath("/admin");
  revalidatePath("/events");
  revalidatePath(`/events/${slug}`);
  revalidatePath("/lounge/members");
  revalidatePath("/lounge");

  return { ok: id ? "Event saved." : "Event created." };
}

export async function setEventFeePaid(_prev: EventActionState, form: FormData): Promise<EventActionState> {
  const { supabase } = await admin();

  const registrationId = clean(form.get("id"), 36);
  const eventId = clean(form.get("event_id"), 36);
  if (!UUID_RE.test(registrationId)) return { error: "Invalid registration id." };

  const paid = form.get("paid") === "true";

  const { error } = await supabase.rpc("admin_set_event_fee_paid", {
    p_id: registrationId,
    p_paid: paid,
  });
  if (error) return { error: msg(error.message) };

  revalidatePath("/admin/events");
  if (UUID_RE.test(eventId)) revalidatePath(`/admin/events/${eventId}`);

  return { ok: paid ? "Marked as paid." : "Marked as unpaid." };
}

export async function moveEventApplicantToMain(_prev: EventActionState, form: FormData): Promise<EventActionState> {
  const { supabase } = await admin();

  const userId = clean(form.get("user_id"), 36);
  const eventId = clean(form.get("event_id"), 36);
  if (!UUID_RE.test(userId)) return { error: "Invalid applicant id." };

  const { error } = await supabase.rpc("admin_event_move_to_main", { p_user: userId });
  if (error) return { error: msg(error.message) };

  if (UUID_RE.test(eventId)) revalidatePath(`/admin/events/${eventId}`);
  revalidatePath("/admin/events");
  revalidatePath(`/admin/users/${userId}`);
  revalidatePath("/admin/users");
  revalidatePath("/admin");
  revalidatePath("/lounge/members");
  revalidatePath("/lounge");

  return { ok: "Moved to the main directory." };
}

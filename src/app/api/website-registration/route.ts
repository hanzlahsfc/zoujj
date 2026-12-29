import { timingSafeEqual, createHash } from "node:crypto";
import { createServiceClient } from "@/lib/supabase/service";
import {
  parseRegistrationEventSlug,
  REGISTRATION_EVENT_SLUG_KEY,
  resolveEventIdBySlug,
  websiteRegistration,
} from "@/lib/website-registration";

const digest = (value: string) => createHash("sha256").update(value).digest();
export async function POST(request: Request) {
  const secret = process.env.WEBSITE_REGISTRATION_SECRET?.trim();
  if (!secret || !timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest("Bearer " + secret))) {
    return new Response(null, { status: 403 });
  }
  const payload = await request.json().catch(() => null);
  if (!Number.isSafeInteger(payload?.id) || payload.id < 1) return new Response(null, { status: 400 });
  let registration;
  try { registration = websiteRegistration(payload.fields); }
  catch { return new Response(null, { status: 422 }); }
  const db = createServiceClient();
  const eventSlug = parseRegistrationEventSlug(payload?.event_slug);
  if (eventSlug) {
    const eventId = await resolveEventIdBySlug(db, eventSlug);
    registration.details = {
      ...registration.details,
      [REGISTRATION_EVENT_SLUG_KEY]: eventSlug,
      ...(eventId ? { event_id: eventId } : {}),
    };
  }
  const { error } = await db.from("website_registrations").upsert(
    { submission_id: payload.id, ...registration }, { onConflict: "submission_id", ignoreDuplicates: true }
  );
  if (error) return new Response(null, { status: 503 });
  const synced = await db.rpc("sync_website_registration_account", { registration_id: payload.id });
  return new Response(null, { status: synced.error ? 503 : 204 });
}

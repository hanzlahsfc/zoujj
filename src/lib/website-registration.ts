import "server-only";
import { randomUUID } from "node:crypto";
import { isValidEventSlug } from "@/lib/events";
import { HEIGHTS, isPhotoExemptProfession, PHOTO_PRIVACY } from "@/lib/options";
import type { createServiceClient } from "@/lib/supabase/service";

type ServiceClient = ReturnType<typeof createServiceClient>;

/** Key used inside website_registrations.details for the optional event slug. */
export const REGISTRATION_EVENT_SLUG_KEY = "event_slug" as const;

/**
 * Validate an optional event slug received in the website-registration
 * payload. Returns the trimmed slug when it matches EVENT_SLUG_REGEX,
 * otherwise null. Never throws.
 */
export function parseRegistrationEventSlug(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const slug = value.trim();
  return isValidEventSlug(slug) ? slug : null;
}

/** Read the event slug stored on a registration's details object, if valid. */
export function registrationEventSlug(
  details: Record<string, unknown> | null | undefined,
): string | null {
  if (!details || typeof details !== "object") return null;
  return parseRegistrationEventSlug(details[REGISTRATION_EVENT_SLUG_KEY]);
}

/**
 * Resolve an event slug to its zoujj_events.id using the service client.
 * Prefers a direct service-role lookup and falls back to event_by_slug. Best effort:
 * returns null when the event or migration is unavailable.
 */
export async function resolveEventIdBySlug(
  db: ServiceClient,
  slug: string,
): Promise<string | null> {
  const parsed = parseRegistrationEventSlug(slug);
  if (!parsed) return null;
  try {
    const { data, error } = await db.from("zoujj_events").select("id").eq("slug", parsed).maybeSingle();
    if (!error && data && typeof data.id === "string" && data.id) return data.id;
  } catch {
    // zoujj_events table unavailable (migration not applied yet); try the RPC below.
  }
  try {
    const { data, error } = await db.rpc("event_by_slug", { p_slug: parsed });
    if (error) return null;
    const row = Array.isArray(data) ? data[0] : data;
    return row && typeof row.id === "string" && row.id ? row.id : null;
  } catch {
    return null;
  }
}

/**
 * Set profiles.event_id for a member from the event slug stored on a website
 * registration's details. Best effort: unknown slugs, missing migrations or
 * update errors are ignored so they never fail registration acceptance.
 * Pass the details captured before accept_website_registration clears them.
 */
export async function applyRegistrationEvent(
  db: ServiceClient,
  memberId: string,
  details: Record<string, unknown> | null | undefined,
): Promise<string | null> {
  if (!memberId) return null;
  const slug = registrationEventSlug(details);
  if (!slug) return null;
  try {
    const eventId = await resolveEventIdBySlug(db, slug);
    if (!eventId) return null;
    const { error } = await db.from("profiles").update({ event_id: eventId }).eq("id", memberId);
    return error ? null : eventId;
  } catch {
    return null;
  }
}

const labels = {
  Relationship: "relationship", Name: "full_name", "Marital Status": "marital_status",
  "Children Details": "children_details", "Number of Children": "children_count",
  Colour: "complexion", Religion: "religion", Sect: "sect", Caste: "caste", Education: "education",
  Profession: "profession", "Monthly Income": "monthly_income", Province: "province",
  "Home City": "home_city", "Current City": "city", Location: "area", House: "house",
  "House Size": "house_size", "Father Occupation": "father_occupation", "Mother Occupation": "mother_occupation",
  "Father Birth City": "father_birth_city", "Mother Birth City": "mother_birth_city",
  "Brother's": "brothers", "Sister's": "sisters", "Brothers married": "brothers_married",
  "Sisters married": "sisters_married", "Disability / Health Issues (if any)": "disability",
  "Define Disability / Health Issue": "disability_details", Comments: "comments",
} as const;

export type WebsitePhoto = { url: string; key: string };
export function websiteRegistration(rows: unknown) {
  if (!Array.isArray(rows) || rows.length > 60) throw Error("Invalid fields");
  const fields = new Map<string, string>();
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 2 || row.some(v => typeof v !== "string" || v.length > 2000) || fields.has(row[0])) throw Error("Invalid field");
    fields.set(row[0], row[1].trim());
  }
  const email = fields.get("Email")?.toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !fields.get("Name") || !fields.get("Profession")) throw Error("Missing registration details");
  const details: Record<string,string | number> = { email };
  for (const [label, key] of Object.entries(labels)) {
    const value = fields.get(label)?.replace(/^Others? — /i, "");
    if (value) details[key] = value;
  }
  const country = fields.get("Country") === "Pakistan" ? "Pakistan" : fields.get("Overseas Countries");
  if (country) details.country = country;
  const mobile = fields.get("WhatsApp / Number")?.replace(/[\s-]/g, "");
  if (mobile) details.mobile = mobile;
  const gender = fields.get("Gender");
  if (gender === "Groom (Male)" || gender === "Bride (Female)") details.gender = gender === "Groom (Male)" ? "male" : "female";
  const dob = fields.get("Date of Birth");
  if (dob && /^\d{1,2} [A-Za-z]+ \d{4}$/.test(dob)) {
    const date = new Date(dob + " 00:00:00 UTC");
    if (Number.isFinite(date.valueOf())) details.date_of_birth = date.toISOString().slice(0,10);
  }
  const height = HEIGHTS.find(h => h.label === fields.get("Height"));
  if (height) details.height_cm = height.cm;
  const exempt = isPhotoExemptProfession(String(details.profession || ""));
  const photos: WebsitePhoto[] = [];
  if (!exempt) {
    const privacy = fields.get("Photo Privacy");
    if (PHOTO_PRIVACY.some(option => option === privacy) && privacy) details.photo_privacy = privacy;
    for (const label of ["Photo 1","Photo 2","Photo 3"]) {
      const url = fields.get(label);
      if (!url) continue;
      const source = new URL(url);
      if (source.origin !== "https://zoujj.com" || source.username || source.password || source.search || !/^\/wp-content\/uploads\/\d{4}\/\d{2}\/[\w.%-]+\.(jpe?g|png|webp)$/i.test(source.pathname)) throw Error("Invalid photo source");
      photos.push({ url: source.href, key: randomUUID() });
    }
  }
  return { email, details, photos };
}

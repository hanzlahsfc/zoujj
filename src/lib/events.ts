// Events: shared types, slug and path helpers. Dependency-free so it can be
// imported from server components, route handlers, client components and scripts.

/** Table name for event rows. */
export const EVENT_TABLE = "zoujj_events" as const;

/** Outgoing contact requests allowed per attendee when no package credits apply. */
export const DEFAULT_EVENT_CONTACT_LIMIT = 5;

/** Maximum length of an event slug. */
export const EVENT_SLUG_MAX_LENGTH = 60;

/** Lowercase a-z / 0-9 groups separated by single hyphens, 1-60 chars. */
export const EVENT_SLUG_REGEX = /^(?=.{1,60}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Row shape of public.zoujj_events (see supabase/migrations/055_events.sql). */
export type ZoujjEvent = {
  id: string;
  slug: string;
  name: string;
  city: string;
  venue: string;
  /** SQL date, returned by PostgREST as YYYY-MM-DD. */
  event_date: string;
  time_label: string | null;
  description: string | null;
  contact_limit: number;
  registration_open: boolean;
  entry_fee_pkr?: number | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  /** Present on rows returned by admin_events_list(). */
  applicant_count?: number;
};

/** Profile status values (public.account_status enum). */
export type EventApplicantStatus = "active" | "suspended";

/** Row shape returned by admin_event_applicants(p_event uuid). */
export type EventApplicant = {
  /** profiles.id (also the auth user id). */
  id: string;
  full_name: string | null;
  email: string | null;
  status: EventApplicantStatus;
  is_complete: boolean;
  is_visible: boolean;
  /** Number of contact requests sent by this applicant. */
  request_count: number;
};

/**
 * Turn a human event name into a URL slug: lowercase a-z, 0-9 and single
 * hyphens, no leading/trailing hyphen, at most 60 characters.
 */
export function slugifyEventName(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['\u2019]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, EVENT_SLUG_MAX_LENGTH)
    .replace(/-+$/g, "");
}

/** Public landing page path for an event slug. */
export function eventPath(slug: string): string {
  return `/events/${slug}`;
}

/** Signup path that carries the event slug through account creation. */
export function signupPathForEvent(slug: string): string {
  return `/signup?event=${slug}`;
}

/** True when slug is a valid event slug (matches EVENT_SLUG_REGEX). */
export function isValidEventSlug(slug: string): boolean {
  return EVENT_SLUG_REGEX.test(slug);
}

/**
 * Format a SQL date (YYYY-MM-DD) as a plain localized date with no time part.
 * Parsed in UTC so the calendar day never shifts across time zones.
 */
export function formatEventDate(dateIso: string, locale = "en-PK"): string {
  if (!dateIso) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateIso);
  let date: Date;
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    date = new Date(Date.UTC(year, month - 1, day));
    // Reject overflowed calendar dates such as 2026-02-31.
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return dateIso;
    }
  } else {
    date = new Date(dateIso);
    if (Number.isNaN(date.getTime())) return dateIso;
  }
  const options: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  };
  try {
    return new Intl.DateTimeFormat(locale, options).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-PK", options).format(date);
  }
}

/** True when a profile belongs to an event (event_id is a non-empty uuid string). */
export function isEventProfile(eventId: string | null | undefined): eventId is string {
  return typeof eventId === "string" && eventId.length > 0;
}

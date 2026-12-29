import { EVENT_SLUG_MAX_LENGTH, EVENT_SLUG_REGEX } from "@/lib/events";

/**
 * Normalize and validate an optional event slug from a URL or form value.
 * Returns null for missing/invalid input so callers can silently ignore it.
 */
export function parseEventSlug(value: unknown): string | null {
  const slug = typeof value === "string" ? value.trim() : "";
  if (!slug || slug.length > EVENT_SLUG_MAX_LENGTH) return null;
  return EVENT_SLUG_REGEX.test(slug) ? slug : null;
}

// Meta Pixel (Facebook Pixel) helpers. Everything here is a no-op unless
// NEXT_PUBLIC_META_PIXEL_ID is configured with a valid numeric pixel ID, so
// builds without the env var behave exactly as before.

type Fbq = (...args: unknown[]) => void;

const rawPixelId = (process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "").trim();

// Meta pixel IDs are numeric; rejecting anything else also keeps arbitrary
// environment text out of the inline bootstrap script.
export const META_PIXEL_ID = /^\d{5,20}$/.test(rawPixelId) ? rawPixelId : "";

/** Fire a standard Meta Pixel event. Safe to call on the server or when the pixel is disabled. */
export function trackMetaEvent(event: string, params?: Record<string, unknown>) {
  if (!META_PIXEL_ID || typeof window === "undefined") return;
  const { fbq } = window as Window & { fbq?: Fbq };
  if (typeof fbq !== "function") return;
  if (params) fbq("track", event, params);
  else fbq("track", event);
}

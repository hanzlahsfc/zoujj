import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export const PHOTO_BUCKET = "photos";
export const BLUR_BUCKET = "photos-blur";
export const SIGNED_URL_TTL = 30 * 60; // 30 min (spec: 15-60)
export const MAX_PHOTOS = 3;

export type Variant = "thumb" | "medium" | "blur";

export type SignedPhoto = { id: string; isPrimary: boolean; webp: string | null; jpg: string | null };

function bucketFor(v: Variant) { return v === "blur" ? BLUR_BUCKET : PHOTO_BUCKET; }

// Batch-sign one variant (webp + jpg fallback) for many photo keys ("<uid>/<uuid>").
export async function signVariant(
  supabase: SupabaseClient, keys: string[], variant: Variant,
): Promise<Map<string, { webp: string | null; jpg: string | null }>> {
  const out = new Map<string, { webp: string | null; jpg: string | null }>();
  if (!keys.length) return out;
  const paths = keys.flatMap((k) => [`${k}/${variant}.webp`, `${k}/${variant}.jpg`]);
  const { data } = await supabase.storage.from(bucketFor(variant)).createSignedUrls(paths, SIGNED_URL_TTL);
  const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl ?? null]));
  for (const k of keys) {
    out.set(k, { webp: byPath.get(`${k}/${variant}.webp`) ?? null, jpg: byPath.get(`${k}/${variant}.jpg`) ?? null });
  }
  return out;
}

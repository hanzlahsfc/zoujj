import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BLUR_BUCKET, PHOTO_BUCKET } from "@/lib/photos";

const PHOTO_FILES = ["thumb.webp", "thumb.jpg", "medium.webp", "medium.jpg"];
const BLUR_FILES = ["blur.webp", "blur.jpg"];

// Remove every stored variant for the given photo keys ("<uid>/<uuid>").
export async function removePhotoFiles(supabase: SupabaseClient, keys: string[]) {
  if (!keys.length) return;
  await Promise.all([
    supabase.storage.from(PHOTO_BUCKET).remove(keys.flatMap((k) => PHOTO_FILES.map((f) => `${k}/${f}`))),
    supabase.storage.from(BLUR_BUCKET).remove(keys.flatMap((k) => BLUR_FILES.map((f) => `${k}/${f}`))),
  ]);
}

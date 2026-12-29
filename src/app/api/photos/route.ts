import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { buildVariants } from "@/lib/image-variants";
import { isPhotoExemptProfession } from "@/lib/options";
import { BLUR_BUCKET, MAX_PHOTOS, PHOTO_BUCKET } from "@/lib/photos";

const MAX_BYTES = 5 * 1024 * 1024;

const PHOTO_EXEMPT_MSG =
  "For the safety of our institutions and personnel, Zoujj does not collect photos for this profession. You may share pictures privately after both sides connect on WhatsApp.";

// Upload one photo: client already compressed it; we validate, build variants,
// store them under a random UUID path in private buckets, then record the row.
export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data: me } = await supabase
    .from("profiles")
    .select("status, is_profile_locked, is_admin_managed, profession")
    .eq("id", user.id)
    .single();
  if (me?.status === "suspended") return NextResponse.json({ error: "account suspended" }, { status: 403 });
  if (me?.is_profile_locked || me?.is_admin_managed) {
    return NextResponse.json({ error: "This profile is locked and managed by the ZOUJJ team." }, { status: 403 });
  }
  if (isPhotoExemptProfession(me?.profession)) {
    return NextResponse.json({ error: PHOTO_EXEMPT_MSG }, { status: 403 });
  }

  const { error: rl } = await supabase.rpc("rate_limit_me", { p_action: "photo_upload", p_capacity: 10, p_refill_per_min: 5 });
  if (rl) return NextResponse.json({ error: "Too many uploads - please wait a minute." }, { status: 429 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "no file" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "file too large (max 5 MB)" }, { status: 413 });
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) {
    return NextResponse.json({ error: "unsupported image type" }, { status: 415 });
  }

  const { count } = await supabase.from("profile_photos").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  if ((count ?? 0) >= MAX_PHOTOS) return NextResponse.json({ error: `max ${MAX_PHOTOS} photos` }, { status: 409 });

  let variants;
  try {
    variants = await buildVariants(Buffer.from(await file.arrayBuffer()));
  } catch {
    return NextResponse.json({ error: "could not read image" }, { status: 422 });
  }

  const key = randomUUID();
  const prefix = `${user.id}/${key}`;
  const uploads = [
    ...Object.entries(variants.photos).map(([n, b]) => ({ bucket: PHOTO_BUCKET, path: `${prefix}/${n}`, b })),
    ...Object.entries(variants.blur).map(([n, b]) => ({ bucket: BLUR_BUCKET, path: `${prefix}/${n}`, b })),
  ];
  const results = await Promise.all(uploads.map((u) =>
    supabase.storage.from(u.bucket).upload(u.path, u.b, {
      contentType: u.path.endsWith(".webp") ? "image/webp" : "image/jpeg", upsert: false,
    })));
  const failed = results.find((r) => r.error);
  const cleanup = () => Promise.all([
    supabase.storage.from(PHOTO_BUCKET).remove(uploads.filter((u) => u.bucket === PHOTO_BUCKET).map((u) => u.path)),
    supabase.storage.from(BLUR_BUCKET).remove(uploads.filter((u) => u.bucket === BLUR_BUCKET).map((u) => u.path)),
  ]);
  if (failed) { await cleanup(); return NextResponse.json({ error: "upload failed" }, { status: 502 }); }

  const { data: hasPrimary } = await supabase.from("profile_photos")
    .select("id").eq("user_id", user.id).eq("is_primary", true).maybeSingle();
  const { data: row, error } = await supabase.from("profile_photos").insert({
    user_id: user.id, url: prefix, storage_key: key, is_primary: !hasPrimary, sort_order: count ?? 0,
  }).select("id").single();
  if (error) { await cleanup(); return NextResponse.json({ error: error.message }, { status: 400 }); }

  return NextResponse.json({ id: row.id });
}

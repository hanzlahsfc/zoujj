import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { buildVariants } from "@/lib/image-variants";
import { isPhotoExemptProfession } from "@/lib/options";
import { BLUR_BUCKET, MAX_PHOTOS, PHOTO_BUCKET } from "@/lib/photos";
import { createClient } from "@/lib/supabase/server";

const MAX_BYTES = 5 * 1024 * 1024;
const PHOTO_EXEMPT_MSG =
  "For the safety of our institutions and personnel, Zoujj does not collect photos for this profession. You may share pictures privately after both sides connect on WhatsApp.";

/** Admin uploads a photo on behalf of a member (managed / locked profiles). */
export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user: adminUser } } = await supabase.auth.getUser();
  if (!adminUser) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data: me } = await supabase.from("profiles").select("role").eq("id", adminUser.id).maybeSingle();
  if (me?.role !== "admin") return NextResponse.json({ error: "admin only" }, { status: 403 });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const userId = String(form?.get("user_id") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(userId)) {
    return NextResponse.json({ error: "Valid user_id required." }, { status: 400 });
  }
  if (!(file instanceof File)) return NextResponse.json({ error: "no file" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "file too large (max 5 MB)" }, { status: 413 });
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) {
    return NextResponse.json({ error: "unsupported image type" }, { status: 415 });
  }

  const { data: target } = await supabase
    .from("profiles")
    .select("id, profession, is_admin_managed, status")
    .eq("id", userId)
    .maybeSingle();
  if (!target) return NextResponse.json({ error: "member not found" }, { status: 404 });
  if (isPhotoExemptProfession(target.profession)) {
    return NextResponse.json({ error: PHOTO_EXEMPT_MSG }, { status: 403 });
  }

  const { error: rl } = await supabase.rpc("rate_limit_me", {
    p_action: "admin_photo_upload",
    p_capacity: 30,
    p_refill_per_min: 15,
  });
  if (rl) return NextResponse.json({ error: "Too many uploads - please wait a minute." }, { status: 429 });

  const { count } = await supabase
    .from("profile_photos")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  if ((count ?? 0) >= MAX_PHOTOS) {
    return NextResponse.json({ error: `max ${MAX_PHOTOS} photos` }, { status: 409 });
  }

  let variants;
  try {
    variants = await buildVariants(Buffer.from(await file.arrayBuffer()));
  } catch {
    return NextResponse.json({ error: "could not read image" }, { status: 422 });
  }

  const key = randomUUID();
  const prefix = `${userId}/${key}`;
  const uploads = [
    ...Object.entries(variants.photos).map(([n, b]) => ({ bucket: PHOTO_BUCKET, path: `${prefix}/${n}`, b })),
    ...Object.entries(variants.blur).map(([n, b]) => ({ bucket: BLUR_BUCKET, path: `${prefix}/${n}`, b })),
  ];
  const results = await Promise.all(
    uploads.map((u) =>
      supabase.storage.from(u.bucket).upload(u.path, u.b, {
        contentType: u.path.endsWith(".webp") ? "image/webp" : "image/jpeg",
        upsert: false,
      }),
    ),
  );
  const failed = results.find((r) => r.error);
  const cleanup = () =>
    Promise.all([
      supabase.storage.from(PHOTO_BUCKET).remove(uploads.filter((u) => u.bucket === PHOTO_BUCKET).map((u) => u.path)),
      supabase.storage.from(BLUR_BUCKET).remove(uploads.filter((u) => u.bucket === BLUR_BUCKET).map((u) => u.path)),
    ]);
  if (failed) {
    await cleanup();
    return NextResponse.json({ error: failed.error?.message ?? "upload failed" }, { status: 502 });
  }

  const { data: hasPrimary } = await supabase
    .from("profile_photos")
    .select("id")
    .eq("user_id", userId)
    .eq("is_primary", true)
    .maybeSingle();
  const { data: row, error } = await supabase
    .from("profile_photos")
    .insert({
      user_id: userId,
      url: prefix,
      storage_key: key,
      is_primary: !hasPrimary,
      sort_order: count ?? 0,
    })
    .select("id")
    .single();
  if (error) {
    await cleanup();
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await supabase.from("events").insert({
    user_id: adminUser.id,
    event_type: "admin.upload_photo",
    target_id: userId,
    meta: { photo: row.id },
  });

  if (target.is_admin_managed) {
    await supabase.rpc("admin_record_managed_attribution", {
      p_user_id: userId,
      p_created: false,
    });
  }

  return NextResponse.json({ id: row.id });
}

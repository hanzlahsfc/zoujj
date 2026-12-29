"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createServiceClient } from "@/lib/supabase/service";
import { buildVariants } from "@/lib/image-variants";
import { BLUR_BUCKET, PHOTO_BUCKET, MAX_PHOTOS } from "@/lib/photos";
import { isPhotoExemptProfession } from "@/lib/options";
import { applyRegistrationEvent } from "@/lib/website-registration";
import { pendingRegistration, websiteMember } from "./member";

export async function acceptWebsiteRegistration(form: FormData) {
  const id = Number(form.get("submission"));
  const validId = Number.isSafeInteger(id) && id >= 1 ? id : undefined;
  const member = await websiteMember(validId);
  if (!member) redirect("/lounge/profile");
  if (validId === undefined) redirect("/lounge/website-registration");
  const registration = await pendingRegistration(member.email, validId);
  if (!registration) redirect("/lounge/profile");
  const db = createServiceClient();
  const prepared: string[] = [];
  try {
    if (registration.photos.length && !isPhotoExemptProfession(String(registration.details.profession))) {
      const { count, error } = await db.from("profile_photos").select("id", { count: "exact", head: true }).eq("user_id", member.id);
      if (error) throw error;
      for (const photo of registration.photos.slice(0, Math.max(0, MAX_PHOTOS - (count ?? 0)))) {
        const source = await fetch(photo.url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(12000) });
        if (!source.ok || Number(source.headers.get("content-length")) > 5 * 1024 * 1024) throw Error("Photo unavailable");
        const bytes = await source.arrayBuffer();
        if (bytes.byteLength > 5 * 1024 * 1024) throw Error("Photo too large");
        const variants = await buildVariants(Buffer.from(bytes));
        for (const [bucket, files] of [[PHOTO_BUCKET, variants.photos], [BLUR_BUCKET, variants.blur]] as const) {
          await Promise.all(Object.entries(files).map(async ([name, bytes]) => {
            const { error } = await db.storage.from(bucket).upload(member.id + "/" + photo.key + "/" + name, bytes, {
              upsert: true, contentType: name.endsWith(".webp") ? "image/webp" : "image/jpeg",
            });
            if (error) throw error;
          }));
        }
        prepared.push(photo.key);
      }
    }
    const details = registration.details;
    const { error } = await db.rpc("accept_website_registration", { member_id: member.id, registration_id: id, prepared_keys: prepared });
    if (error) throw error;
    try {
      await applyRegistrationEvent(db, member.id, details);
    } catch {
      // Never fail acceptance because the optional event assignment failed.
    }
  } catch {
    redirect(`/lounge/website-registration?retry=1&submission=${id}`);
  }
  revalidatePath("/lounge", "layout");
  revalidatePath("/admin/popup-profiles");
  redirect("/lounge/profile");
}

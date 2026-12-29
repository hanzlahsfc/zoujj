"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { createServiceClient } from "@/lib/supabase/service";
import { applyRegistrationEvent } from "@/lib/website-registration";
import { websiteRegistrationPrefill } from "@/lib/website-registration-prefill";

// Applies a website popup submission to a member account that already exists
// (the applicant signed up after submitting the popup form). No new account is
// created; only the submitted fields and photos are copied onto the profile.

const TEXT_FIELDS = [
  "full_name",
  "relationship",
  "marital_status",
  "children_details",
  "complexion",
  "religion",
  "sect",
  "caste",
  "education",
  "profession",
  "monthly_income",
  "province",
  "home_city",
  "city",
  "area",
  "house",
  "house_size",
  "father_occupation",
  "mother_occupation",
  "father_birth_city",
  "mother_birth_city",
  "disability",
  "disability_details",
  "comments",
  "photo_privacy",
] as const;

function intInRange(value: string | undefined, min: number, max: number) {
  if (!value) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : null;
}

export async function applySubmissionToMember(formData: FormData) {
  await requireAdmin();

  const submissionId = Number(String(formData.get("submission_id") ?? "").trim());
  const userId = String(formData.get("user_id") ?? "").trim();
  if (!Number.isSafeInteger(submissionId) || submissionId <= 0 || !userId) {
    redirect("/admin/popup-profiles?apply=invalid");
  }

  const db = createServiceClient();
  const { data: registration } = await db
    .from("website_registrations")
    .select("submission_id,details,photos,claimed_by,account_user_id")
    .eq("submission_id", submissionId)
    .maybeSingle();

  if (!registration || registration.claimed_by || registration.account_user_id !== userId) {
    redirect("/admin/popup-profiles?apply=unavailable");
  }

  const values = websiteRegistrationPrefill(registration.details);

  const update: Record<string, unknown> = {};
  for (const key of TEXT_FIELDS) {
    if (values[key]) update[key] = values[key];
  }
  if (values.gender === "male" || values.gender === "female") update.gender = values.gender;
  if (values.date_of_birth && /^\d{4}-\d{2}-\d{2}$/.test(values.date_of_birth)) {
    update.date_of_birth = values.date_of_birth;
  }
  const height = intInRange(values.height_cm, 120, 230);
  if (height != null) update.height_cm = height;
  const children = intInRange(values.children_count, 0, 20);
  if (children != null) update.children_count = children;
  for (const key of ["brothers", "sisters", "brothers_married", "sisters_married"] as const) {
    const n = intInRange(values[key], 0, 20);
    if (n != null) update[key] = n;
  }
  if (values.country_scope === "Pakistan") update.country = "Pakistan";
  else if (values.country) update.country = values.country;

  if (Object.keys(update).length > 0) {
    await db.from("profiles").update(update).eq("id", userId);
  }

  // Import the submission photos only when the member has none yet.
  const { data: existingPhotos } = await db
    .from("profile_photos")
    .select("id")
    .eq("user_id", userId)
    .limit(1);
  if (!existingPhotos || existingPhotos.length === 0) {
    const submissionPhotos = Array.isArray(registration.photos)
      ? (registration.photos as { url?: unknown }[])
      : [];
    const photoUrls = submissionPhotos
      .map((photo) => (typeof photo?.url === "string" ? photo.url : ""))
      .filter((url) => url.startsWith("https://zoujj.com/"))
      .slice(0, 6);
    if (photoUrls.length > 0) {
      await db.from("profile_photos").insert(
        photoUrls.map((url: string, index: number) => ({
          user_id: userId,
          url,
          is_primary: index === 0,
          sort_order: index,
        })),
      );
    }
  }

  await db
    .from("website_registrations")
    .update({ claimed_by: userId })
    .eq("submission_id", submissionId)
    .is("claimed_by", null);

  try {
    await applyRegistrationEvent(db, userId, registration.details as Record<string, unknown> | null);
  } catch {
    // Never fail applying a submission because the optional event assignment failed.
  }

  revalidatePath("/admin/popup-profiles");
  revalidatePath(`/admin/users/${userId}`);
  revalidatePath("/admin/users");
  redirect(`/admin/popup-profiles?apply=done&member=${userId}`);
}

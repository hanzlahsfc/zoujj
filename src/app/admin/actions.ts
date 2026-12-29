"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { isManagedPackageTier, PACKAGE_TIER_LABELS, type PackageTier } from "@/lib/payments";
import { removePhotoFiles } from "@/lib/storage-cleanup";
import { createServiceClient } from "@/lib/supabase/service";
import { applyRegistrationEvent } from "@/lib/website-registration";
import { ADMIN_RELATIONSHIPS } from "@/lib/options";
import { buildProfilePayload, normalizeRelationship } from "@/lib/profile-payload";

export type AdminState = {
  error?: string;
  ok?: string;
  createdUserId?: string;
  loginEmail?: string;
  tempPassword?: string;
};

const VALID_TIERS: PackageTier[] = ["free", "diy", "gold_25k", "platinum_50k", "royal_100k"];
const MANAGED_TIERS: PackageTier[] = ["gold_25k", "platinum_50k", "royal_100k"];

async function admin() {
  const { supabase, user } = await requireAdmin();
  await supabase.rpc("rate_limit_me", { p_action: "admin", p_capacity: 60, p_refill_per_min: 30 });
  return { supabase, adminUser: user };
}

export async function attributeReferral(form: FormData) {
  const { supabase } = await admin();
  await supabase.rpc("admin_attribute_referral", {
    p_referred: String(form.get("referred")),
    p_referrer: String(form.get("referrer")).trim(),
  });
  revalidatePath("/admin/referrals");
}

export async function grantPoints(form: FormData) {
  const { supabase } = await admin();
  await supabase.rpc("admin_grant_points", {
    p_user: String(form.get("user")),
    p_points: Number(form.get("points")) || 0,
    p_note: String(form.get("note") ?? "").slice(0, 200) || null,
  });
  revalidatePath("/admin/requests");
}

function msg(e: string) {
  if (e.includes("admin only")) return "Admin access required.";
  if (e.includes("rate limit")) return "Too many actions - please wait a minute.";
  if (e.includes("cannot change your own status")) return "You cannot suspend or reinstate your own account.";
  if (e.includes("cannot delete yourself")) return "You cannot delete your own account from here.";
  if (e.includes("photo not found")) return "That photo no longer exists.";
  return e.slice(0, 240) || "Something went wrong.";
}

export async function setStatus(_p: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await admin();
  const id = String(form.get("id"));
  const { error } = await supabase.rpc("admin_set_status", {
    p_id: id,
    p_status: form.get("status") === "suspended" ? "suspended" : "active",
    p_reason: String(form.get("reason") ?? "").slice(0, 300) || null,
  });
  if (error) return { error: msg(error.message) };
  revalidatePath(`/admin/users/${id}`);
  revalidatePath("/admin/users");
  return { ok: "Status updated." };
}

export type FullProfileSaveState = { error?: string; ok?: boolean };

// Keep a profile out of the member directory while an admin reviews details
// imported through WhatsApp Auto-Fill. Visibility is restored manually from
// the Directory visibility checkbox after verification.
export async function hideProfileForReview(id: string): Promise<{ ok?: boolean; error?: string }> {
  const { adminUser } = await admin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Invalid member id." };
  let service;
  try {
    service = createServiceClient();
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Service role client unavailable." };
  }
  const { error } = await service.from("profiles").update({ is_visible: false }).eq("id", id);
  if (error) return { error: msg(error.message) };
  await service.from("events").insert({
    user_id: adminUser.id,
    event_type: "admin.hide_profile_for_review",
    target_id: id,
  });
  revalidatePath(`/admin/users/${id}`);
  return { ok: true };
}

// Full profile edit from the admin panel. Mirrors the member's own save action
// (same fields, same validation) but writes for the selected member. Service
// role is required because locked / admin-managed profiles reject writes from
// the member session via the profile lock trigger.
export async function saveProfileAsAdmin(
  _p: FullProfileSaveState,
  form: FormData,
): Promise<FullProfileSaveState> {
  const isDraft = String(form.get("draft") ?? "") === "1";
  const { supabase, user: adminUser } = await requireAdmin();
  // Draft auto-saves are frequent and side-effect free; only real saves spend
  // the admin rate-limit bucket.
  if (!isDraft) await supabase.rpc("rate_limit_me", { p_action: "admin", p_capacity: 60, p_refill_per_min: 30 });
  const id = String(form.get("id") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Missing member id." };

  // Draft saves come from the profile wizard's step-wise auto-save; the final
  // Save still runs every required-field check (inside buildProfilePayload).
  const built = buildProfilePayload(form, { mode: "admin", draft: isDraft });
  if (!built.ok) return { error: built.error };

  let service;
  try {
    service = createServiceClient();
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Service role client unavailable." };
  }

  const { error } = await service
    .from("profiles")
    .update(built.payload)
    .eq("id", id);
  if (error) return { error: msg(error.message) };
  if (isDraft) return { ok: true };

  // Keep the "updated by" advisor on managed profiles in sync with the edit.
  const { data: target } = await service.from("profiles").select("is_admin_managed").eq("id", id).maybeSingle();
  if (target?.is_admin_managed) {
    await supabase.rpc("admin_record_managed_attribution", { p_user_id: id, p_created: false });
  }

  await service.from("events").insert({
    user_id: adminUser.id,
    event_type: "admin.edit_profile_full",
    target_id: id,
  });

  revalidatePath(`/admin/users/${id}`);
  revalidatePath("/admin/users");
  return { ok: true };
}

export async function updateAdminIdentity(_p: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await admin();
  const displayName = String(form.get("display_name") ?? "").trim();
  const mobile = String(form.get("mobile") ?? "").trim();
  const staffCode = String(form.get("staff_code") ?? "").trim() || null;
  const { error } = await supabase.rpc("admin_update_my_identity", {
    p_display_name: displayName,
    p_mobile: mobile || null,
    p_staff_code: staffCode,
  });
  if (error) return { error: msg(error.message) };
  revalidatePath("/admin/settings");
  return { ok: "Admin identity saved." };
}

export async function deleteUser(_p: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await admin();
  const id = String(form.get("id"));
  if (form.get("confirm") !== "DELETE") return { error: "Type DELETE to confirm." };
  const { data: photos } = await supabase.from("profile_photos").select("url").eq("user_id", id);
  const { error } = await supabase.rpc("admin_delete_user", { p_id: id });
  if (error) return { error: msg(error.message) };
  await removePhotoFiles(supabase, (photos ?? []).map((p) => p.url));
  revalidatePath("/admin/users");
  redirect("/admin/users");
}

export async function moderatePhoto(_p: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await admin();
  const approve = form.get("approve") === "1";
  const { data: key, error } = await supabase.rpc("admin_moderate_photo", {
    p_photo: String(form.get("photo")),
    p_approve: approve,
  });
  if (error) return { error: msg(error.message) };
  if (!approve && typeof key === "string") await removePhotoFiles(supabase, [key]);
  revalidatePath("/admin/photos");
  revalidatePath("/admin");
  return { ok: approve ? "Photo approved." : "Photo removed." };
}

export async function reviewPayment(_p: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await admin();
  const approve = form.get("approve") === "1";
  const { error } = await supabase.rpc("admin_review_payment", {
    p_id: String(form.get("tx")),
    p_approve: approve,
    p_note: String(form.get("note") ?? "").trim() || null,
  });
  if (error) return { error: msg(error.message) };
  revalidatePath("/admin/payments");
  revalidatePath("/admin/users");
  revalidatePath("/admin");
  return { ok: approve ? "Payment approved - tier & credits updated." : "Payment rejected." };
}

export async function setTierAndFlags(_p: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await admin();
  const id = String(form.get("id") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Invalid member id." };
  const tierRaw = String(form.get("package_tier") ?? "") as PackageTier;
  if (!VALID_TIERS.includes(tierRaw)) return { error: "Invalid package tier." };

  const isManaged = form.get("is_admin_managed") === "on";
  if (isManaged && !isManagedPackageTier(tierRaw)) {
    return { error: "Admin-managed profiles require a paid matchmaking package (25k / 50k / Platinum 100k — not Free / DIY)." };
  }
  const isLocked = isManaged ? true : form.get("is_profile_locked") === "on";
  const isVisible = form.get("is_visible") === "on";

  const { error } = await supabase.rpc("admin_set_member_tier_and_flags", {
    p_user_id: id,
    p_package_tier: tierRaw,
    p_is_admin_managed: isManaged,
    p_is_profile_locked: isLocked,
    p_is_visible: isVisible,
  });
  if (error) return { error: msg(error.message) };

  // The RPC returns void and its UPDATE silently affects zero rows when the id
  // is unknown, so read the row back and only report success on a real match.
  const { data: saved, error: readError } = await supabase
    .from("profiles")
    .select("package_tier, is_admin_managed, is_profile_locked, is_visible")
    .eq("id", id)
    .maybeSingle();

  revalidatePath(`/admin/users/${id}`);
  revalidatePath("/admin/users");
  revalidatePath("/admin");

  if (readError) return { error: `Could not confirm the save: ${msg(readError.message)}` };
  if (!saved) return { error: "That member no longer exists — nothing was saved." };

  const stored = saved as {
    package_tier: PackageTier;
    is_admin_managed: boolean;
    is_profile_locked: boolean;
    is_visible: boolean;
  };

  const mismatched: string[] = [];
  if (stored.package_tier !== tierRaw) {
    mismatched.push(
      `package tier is still ${PACKAGE_TIER_LABELS[stored.package_tier] ?? stored.package_tier}`,
    );
  }
  if (stored.is_admin_managed !== isManaged) {
    mismatched.push(`admin-managed is still ${stored.is_admin_managed ? "on" : "off"}`);
  }
  if (stored.is_profile_locked !== isLocked) {
    mismatched.push(`profile lock is still ${stored.is_profile_locked ? "on" : "off"}`);
  }
  if (stored.is_visible !== isVisible) {
    mismatched.push(`directory visibility is still ${stored.is_visible ? "on" : "off"}`);
  }
  if (mismatched.length > 0) {
    return { error: `Not saved — ${mismatched.join("; ")}. The panel shows the stored values; please try again.` };
  }

  return { ok: "Package tier & managed flags saved." };
}

export async function createAdminRequest(_p: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await admin();
  const sender = String(form.get("sender_id") ?? "").trim();
  const recipient = String(form.get("recipient_id") ?? "").trim();
  const deliverNow = form.get("deliver_now") === "on";

  if (!/^[0-9a-f-]{36}$/i.test(sender) || !/^[0-9a-f-]{36}$/i.test(recipient)) {
    return { error: "Select valid sender and recipient members." };
  }

  const { error } = await supabase.rpc("admin_create_contact_request", {
    p_sender: sender,
    p_recipient: recipient,
    p_deliver_now: deliverNow,
  });
  if (error) return { error: msg(error.message) };

  revalidatePath("/admin/requests");
  revalidatePath(`/admin/users/${sender}`);
  revalidatePath(`/admin/users/${recipient}`);
  revalidatePath("/admin");
  return {
    ok: deliverNow
      ? "Request created and delivered to recipient."
      : "Request created in admin approval queue (pending_admin).",
  };
}

export async function reviewAdminRequest(_p: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await admin();
  const requestId = String(form.get("request_id") ?? "").trim();
  const approve = form.get("approve") === "1";

  const { error } = await supabase.rpc("admin_review_contact_request", {
    p_request_id: requestId,
    p_approve: approve,
  });
  if (error) return { error: msg(error.message) };

  revalidatePath("/admin/requests");
  revalidatePath("/admin");
  return {
    ok: approve
      ? "Approved — request is now visible to the recipient as pending."
      : "Rejected — request will not be shown to the recipient.",
  };
}

export async function addShortlistCandidate(_p: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await admin();
  const managedUser = String(form.get("managed_user_id") ?? "").trim();
  const candidate = String(form.get("candidate_id") ?? "").trim();
  const note = String(form.get("note") ?? "").trim() || null;

  if (!/^[0-9a-f-]{36}$/i.test(managedUser) || !/^[0-9a-f-]{36}$/i.test(candidate)) {
    return { error: "Select a valid member to shortlist." };
  }

  const { error } = await supabase.rpc("admin_add_shortlist", {
    p_managed_user: managedUser,
    p_candidate: candidate,
    p_note: note,
  });
  if (error) return { error: msg(error.message) };

  revalidatePath(`/admin/users/${managedUser}`);
  return { ok: "Added to presentation shortlist." };
}

export async function removeShortlistCandidate(_p: AdminState, form: FormData): Promise<AdminState> {
  const { supabase } = await admin();
  const managedUser = String(form.get("managed_user_id") ?? "").trim();
  const candidate = String(form.get("candidate_id") ?? "").trim();

  const { error } = await supabase.rpc("admin_remove_shortlist", {
    p_managed_user: managedUser,
    p_candidate: candidate,
  });
  if (error) return { error: msg(error.message) };

  revalidatePath(`/admin/users/${managedUser}`);
  return { ok: "Removed from shortlist." };
}

// Creates an auth user + locked admin-managed profile via service_role.
// Uses auth.admin.createUser({ email_confirm: true }) so ZERO emails or OTPs are ever sent.
export async function createManagedMember(_p: AdminState, form: FormData): Promise<AdminState> {
  const { supabase, adminUser } = await admin();

  let service;
  try {
    service = createServiceClient();
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Service role client unavailable." };
  }

  const fullName = String(form.get("full_name") ?? "").trim().slice(0, 80);
  const gender = String(form.get("gender") ?? "").trim();
  const dob = String(form.get("date_of_birth") ?? "").trim();
  const relationship = normalizeRelationship(String(form.get("relationship") ?? "Myself").trim() || "Myself");
  if (!(ADMIN_RELATIONSHIPS as readonly string[]).includes(relationship)) {
    return { error: "Select a valid relationship." };
  }
  const maritalStatus = String(form.get("marital_status") ?? "").trim();
  const childrenDetails = String(form.get("children_details") ?? "").trim() || null;
  const childrenCountRaw = String(form.get("children_count") ?? "").trim();
  const childrenCount = childrenCountRaw ? Number(childrenCountRaw) : null;
  const religion = String(form.get("religion") ?? "Islam").trim();
  const sect = String(form.get("sect") ?? "").trim() || null;
  const caste = String(form.get("caste") ?? "").trim().slice(0, 80) || null;
  const education = String(form.get("education") ?? "").trim();
  const profession = String(form.get("profession") ?? "").trim();
  const countryScope = String(form.get("country_scope") ?? "Pakistan").trim();
  const overseasCountry = String(form.get("country") ?? "").trim();
  const province = String(form.get("province") ?? "").trim() || null;
  const homeCity = String(form.get("home_city") ?? "").trim() || null;
  const city = String(form.get("city") ?? "").trim() || null;
  const currentCityAbroad = String(form.get("current_city_abroad") ?? "").trim() || null;
  const area = String(form.get("area") ?? "").trim().slice(0, 60);
  const house = String(form.get("house") ?? "").trim() || null;
  const mobile = String(form.get("mobile") ?? "").trim().replace(/[\s-]/g, "") || null;
  const contactEmail = String(form.get("contact_email") ?? "").trim().toLowerCase() || null;
  const comments = String(form.get("comments") ?? "").trim().slice(0, 1000) || null;
  const tierRaw = String(form.get("package_tier") ?? "royal_100k") as PackageTier;
  const isVisible = form.get("is_visible") === "on";

  // Approving a website submission may create a Free profile. Paid tiers stay
  // admin-managed and locked; Free submission approvals are normal members.
  const submissionId = Number(String(form.get("submission_id") ?? "").trim());
  const isSubmissionApproval = Number.isSafeInteger(submissionId) && submissionId > 0;
  const isManagedTier = isManagedPackageTier(tierRaw) && MANAGED_TIERS.includes(tierRaw);
  // Admin can grant a Free package (e.g. deserving / poor applicants) or
  // approve a website submission as Free; both create normal, unlocked members.
  const isFreeTier = tierRaw === "free";

  if (!isManagedTier && !isFreeTier) {
    return { error: "Choose a package tier (Free, 25k, 50k or Platinum 100k)." };
  }
  const isManagedProfile = isManagedTier;
  const packageTier = tierRaw;

  const isPakistan = countryScope === "Pakistan";
  const country = isPakistan ? "Pakistan" : overseasCountry;

  if (
    !fullName ||
    (gender !== "male" && gender !== "female") ||
    !dob ||
    !maritalStatus ||
    !religion ||
    !education ||
    !profession ||
    !area ||
    !house ||
    !country ||
    (religion === "Islam" && !sect) ||
    (isPakistan && (!province || !homeCity || !city)) ||
    (!isPakistan && !currentCityAbroad)
  ) {
    return {
      error:
        "Please fill all required fields (Name, Gender, DOB, Marital Status, Religion, Education, Profession, Country/Cities, Area, House).",
    };
  }

  if ((relationship === "My Son" || relationship === "My Brother") && gender !== "male") {
    return { error: "My Son / My Brother must be Groom (Male)." };
  }
  if ((relationship === "My Daughter" || relationship === "My Sister") && gender !== "female") {
    return { error: "My Daughter / My Sister must be Bride (Female)." };
  }

  const neverMarried = maritalStatus === "First Marriage" || /^never\s*married|^single/i.test(maritalStatus) || maritalStatus === "Others";
  if (!neverMarried && !childrenDetails) {
    return { error: "Children Details is required for Second Marriage." };
  }
  if (childrenDetails?.startsWith("Has Children") && (!childrenCount || childrenCount < 1)) {
    return { error: "Number of Children is required when children are indicated." };
  }

  const dobDate = new Date(dob);
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - 18);
  if (isNaN(dobDate.getTime()) || dobDate > cutoff) {
    return { error: "Member must be at least 18 years old." };
  }

  if (mobile && !/^(03\d{9}|\+92\d{10}|\+\d{10,14})$/.test(mobile)) {
    return { error: "Mobile must match 03XXXXXXXXX, +92..., or +<digits> (or leave blank)." };
  }

  const rawPassword = String(form.get("login_password") ?? "").trim();
  if (rawPassword && rawPassword.length < 8) {
    return { error: "Password must be at least 8 characters (or leave blank to auto-generate)." };
  }
  const loginPassword = rawPassword.length >= 8 ? rawPassword : `Zoujj!${randomBytes(6).toString("hex")}`;

  // Ensure creating admin has a staff identity row.
  await supabase.rpc("admin_ensure_identity");

  const bootstrapEmail = `pending-${randomBytes(8).toString("hex")}@managed.zoujj.internal`;

  const { data: createdAuth, error: authErr } = await service.auth.admin.createUser({
    email: bootstrapEmail,
    password: loginPassword,
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      is_admin_managed: isManagedProfile,
    },
  });

  if (authErr || !createdAuth.user) {
    return { error: msg(authErr?.message ?? "Could not create auth user.") };
  }

  const uid = createdAuth.user.id;
  const loginEmail = `managed-${uid.replace(/-/g, "")}@managed.zoujj.internal`;

  const { error: emailErr } = await service.auth.admin.updateUserById(uid, { email: loginEmail, email_confirm: true });
  if (emailErr) {
    await service.auth.admin.deleteUser(uid);
    return { error: msg(emailErr.message) };
  }

  const { error: profErr } = await service
    .from("profiles")
    .update({
      full_name: fullName,
      gender,
      date_of_birth: dob,
      relationship,
      marital_status: maritalStatus,
      children_details: neverMarried ? null : childrenDetails,
      children_count: neverMarried || !childrenDetails?.startsWith("Has Children") ? null : childrenCount,
      religion,
      sect: religion === "Islam" ? sect : null,
      caste,
      education,
      profession,
      country,
      province: isPakistan ? province : null,
      home_city: isPakistan ? homeCity : null,
      city: isPakistan ? city : null,
      current_city_abroad: isPakistan ? null : currentCityAbroad,
      area,
      house,
      mobile,
      email: null,
      comments,
      package_tier: packageTier,
      is_vip: packageTier === "royal_100k",
      is_admin_managed: isManagedProfile,
      is_profile_locked: isManagedProfile,
      is_visible: isManagedProfile ? isVisible : isVisible || isSubmissionApproval,
      email_2fa: false,
      photo_privacy: "Visible only after I accept a request",
    })
    .eq("id", uid);

  if (profErr) {
    await service.auth.admin.deleteUser(uid);
    return { error: msg(profErr.message) };
  }

  if (contactEmail) {
    const { error: contactErr } = await service.from("managed_client_contacts").upsert({
      user_id: uid,
      contact_email: contactEmail,
      updated_at: new Date().toISOString(),
    });
    if (contactErr) {
      await service.auth.admin.deleteUser(uid);
      return { error: msg(contactErr.message) };
    }
  }

  // Attribution: service_role insert (RLS admin-only table). Only paid,
  // team-managed profiles get staff attribution; free submission approvals do not.
  if (isManagedProfile) {
    const { error: attrErr } = await service.from("managed_profile_attribution").upsert({
      user_id: uid,
      created_by: adminUser.id,
      updated_by: adminUser.id,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    if (attrErr) {
      // Non-fatal for the account itself, but surface clearly.
      await service.from("events").insert({
        user_id: adminUser.id,
        event_type: "admin.create_managed_user_attribution_failed",
        target_id: uid,
        meta: { error: attrErr.message },
      });
    }
  }

  await service.from("events").insert({
    user_id: adminUser.id,
    event_type: "admin.create_managed_user",
    target_id: uid,
    meta: {
      package_tier: packageTier,
      is_visible: isVisible,
      is_admin_managed: isManagedProfile,
      notifications_suppressed: true,
      login_email: loginEmail,
      has_contact_email: Boolean(contactEmail),
      created_by: adminUser.id,
    },
  });

  if (isSubmissionApproval) {
    try {
      const { data: registration } = await service
        .from("website_registrations")
        .select("details")
        .eq("submission_id", submissionId)
        .maybeSingle();
      await applyRegistrationEvent(service, uid, registration?.details as Record<string, unknown> | null);
    } catch {
      // Never fail profile creation because the optional event assignment failed.
    }
  }

  revalidatePath("/admin/users");
  revalidatePath("/admin");

  return {
    ok: isManagedProfile
      ? "Admin-managed profile created (locked, internal login only, zero emails/OTPs sent)."
      : isSubmissionApproval
        ? "Free member profile created from the website submission (visible in Members, no payment recorded)."
        : "Free package profile created (admin-granted, no payment recorded).",
    createdUserId: uid,
    loginEmail,
    tempPassword: loginPassword,
  };
}

// Full-profile variant of createManagedMember. The compact create path above
// stays untouched; this wrapper reuses it (same auth user, no emails/OTPs,
// admin-managed + locked) and then writes the remaining full-form fields.
// The DB trigger profiles_recompute_complete recalculates is_complete.
export async function createFullManagedMember(_p: AdminState, form: FormData): Promise<AdminState> {
  // A draft created earlier by saveFullCreateDraft is finalized in place so a
  // network drop never leaves duplicate accounts or loses earlier sections.
  const draftId = String(form.get("draft_id") ?? "").trim();
  if (/^[0-9a-f-]{36}$/i.test(draftId)) {
    return finalizeFullManagedDraft(draftId, form);
  }

  const text = (k: string, max = 120) => {
    const v = String(form.get(k) ?? "").trim();
    return v ? v.slice(0, max) : null;
  };
  const count = (k: string) => {
    const raw = String(form.get(k) ?? "").trim();
    if (!raw) return null;
    const v = Number(raw);
    return Number.isFinite(v) && v >= 0 && v <= 20 ? Math.round(v) : null;
  };
  const years = (k: string) => {
    const raw = String(form.get(k) ?? "").trim();
    if (!raw) return null;
    const v = Number(raw);
    return Number.isFinite(v) && v >= 0 && v <= 100 ? Math.round(v) : null;
  };

  const brothers = count("brothers");
  const sisters = count("sisters");
  const brothersMarried = count("brothers_married");
  const sistersMarried = count("sisters_married");
  if (brothers != null && brothersMarried != null && brothersMarried > brothers) {
    return { error: "Brothers Married cannot exceed total Brothers." };
  }
  if (sisters != null && sistersMarried != null && sistersMarried > sisters) {
    return { error: "Sisters Married cannot exceed total Sisters." };
  }

  const relationship = normalizeRelationship(text("relationship") ?? "Myself");
  if (!(ADMIN_RELATIONSHIPS as readonly string[]).includes(relationship)) {
    return { error: "Select a valid relationship." };
  }
  const gender = String(form.get("gender") ?? "").trim();
  if ((relationship === "My Son" || relationship === "My Brother") && gender !== "male") {
    return { error: "My Son / My Brother must be Groom (Male)." };
  }
  if ((relationship === "My Daughter" || relationship === "My Sister") && gender !== "female") {
    return { error: "My Daughter / My Sister must be Bride (Female)." };
  }

  const res = await createManagedMember(_p, form);
  if (!res.createdUserId) return res;

  let service;
  try {
    service = createServiceClient();
  } catch {
    return { ...res, ok: "Profile created, but the extra full-profile details could not be saved." };
  }

  const heightRaw = Number(String(form.get("height_cm") ?? "").trim());
  const heightCm = Number.isFinite(heightRaw) && heightRaw >= 120 && heightRaw <= 230 ? Math.round(heightRaw) : null;

  const { error } = await service
    .from("profiles")
    .update({
      relationship,
      marriage_timeline: text("marriage_timeline"),
      height_cm: heightCm,
      complexion: text("complexion"),
      monthly_income: text("monthly_income"),
      house_size: text("house_size"),
      house_years: years("house_years"),
      city_years: years("city_years"),
      father_occupation: text("father_occupation", 60),
      mother_occupation: text("mother_occupation", 60),
      father_birth_city: text("father_birth_city", 60),
      mother_birth_city: text("mother_birth_city", 60),
      brothers,
      sisters,
      brothers_married: brothersMarried,
      sisters_married: sistersMarried,
      disability: text("disability", 10),
      disability_details: text("disability_details", 200),
      photo_privacy: text("photo_privacy"),
    })
    .eq("id", res.createdUserId);

  if (error) {
    await service.auth.admin.deleteUser(res.createdUserId);
    return { error: msg(error.message) };
  }

  revalidatePath(`/admin/users/${res.createdUserId}`);
  revalidatePath("/admin/users");

  // Approve flow: link the popup submission that prefilled this form. The
  // website_registration_claim_stamp trigger stamps claimed_at/account_user_id.
  let linkNote = "";
  const submissionRaw = Number(String(form.get("submission_id") ?? "").trim());
  if (Number.isSafeInteger(submissionRaw) && submissionRaw > 0) {
    // Copy the submission's photos into the new profile so an approved lead
    // does not arrive in Members with an empty gallery.
    const { data: registration } = await service
      .from("website_registrations")
      .select("photos,details")
      .eq("submission_id", submissionRaw)
      .maybeSingle();
    const photoUrls = Array.isArray(registration?.photos)
      ? registration.photos
          .map((photo: { url?: unknown }) => (typeof photo?.url === "string" ? photo.url : ""))
          .filter((url: string) => /^https?:\/\//i.test(url))
          .slice(0, 6)
      : [];
    if (photoUrls.length > 0) {
      const { data: existingPhotos } = await service
        .from("profile_photos")
        .select("id")
        .eq("user_id", res.createdUserId)
        .limit(1);
      if (!existingPhotos || existingPhotos.length === 0) {
        await service.from("profile_photos").insert(
          photoUrls.map((url: string, index: number) => ({
            user_id: res.createdUserId,
            url,
            is_primary: index === 0,
            sort_order: index,
          })),
        );
      }
    }

    const { error: linkError } = await service
      .from("website_registrations")
      .update({ claimed_by: res.createdUserId })
      .eq("submission_id", submissionRaw)
      .is("claimed_by", null);
    if (linkError) {
      linkNote = " The popup submission could not be marked as approved; link it manually.";
    }
    try {
      await applyRegistrationEvent(service, res.createdUserId, registration?.details as Record<string, unknown> | null);
    } catch {
      // Never fail profile creation because the optional event assignment failed.
    }
    revalidatePath("/admin/popup-profiles");
  }

  const createdTier = String(form.get("package_tier") ?? "").trim();
  const createdFree = createdTier === "free";
  return {
    ...res,
    ok: createdFree
      ? (Number.isSafeInteger(Number(String(form.get("submission_id") ?? "").trim())) && Number(String(form.get("submission_id") ?? "").trim()) > 0
          ? "Free member profile created from the website submission, visible in Members." + linkNote
          : "Full Free package profile created (admin-granted, no payment recorded)." + linkNote)
      : "Full admin-managed profile created (locked, internal login only, zero emails/OTPs sent)." + linkNote,
  };
}

// Final save for a Create Full Profile draft: updates the existing draft row
// in place instead of creating a second auth user, resets a fresh presentation
// password and links any popup submission that prefilled the form.
async function finalizeFullManagedDraft(draftId: string, form: FormData): Promise<AdminState> {
  const { adminUser } = await admin();
  let service;
  try {
    service = createServiceClient();
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Service role client unavailable." };
  }

  const tierRaw = String(form.get("package_tier") ?? "royal_100k").trim() as PackageTier;
  const isManagedTier = isManagedPackageTier(tierRaw) && MANAGED_TIERS.includes(tierRaw);
  const isFreeTier = tierRaw === "free";
  if (!isManagedTier && !isFreeTier) {
    return { error: "Choose a package tier (Free, 25k, 50k or Platinum 100k)." };
  }

  const built = buildProfilePayload(form, { mode: "admin", draft: false });
  if (!built.ok) return { error: built.error };
  const p = built.payload;

  const fullName = String(p.full_name ?? "");
  const gender = String(p.gender ?? "");
  const dob = String(p.date_of_birth ?? "");
  const maritalStatus = String(p.marital_status ?? "");
  const childrenDetails = (p.children_details as string | null) ?? null;
  const childrenCount = (p.children_count as number | null) ?? null;
  const religion = String(p.religion ?? "");
  const education = String(p.education ?? "");
  const profession = String(p.profession ?? "");
  const country = String(p.country ?? "");
  const province = (p.province as string | null) ?? null;
  const homeCity = (p.home_city as string | null) ?? null;
  const city = (p.city as string | null) ?? null;
  const currentCityAbroad = (p.current_city_abroad as string | null) ?? null;
  const area = (p.area as string | null) ?? null;
  const house = (p.house as string | null) ?? null;

  if (
    !fullName ||
    (gender !== "male" && gender !== "female") ||
    !dob ||
    !maritalStatus ||
    !religion ||
    !education ||
    !profession ||
    !area ||
    !house ||
    !country ||
    (religion === "Islam" && !p.sect) ||
    (country === "Pakistan" && (!province || !homeCity || !city)) ||
    (country !== "Pakistan" && !currentCityAbroad)
  ) {
    return {
      error:
        "Please fill all required fields (Name, Gender, DOB, Marital Status, Religion, Education, Profession, Country/Cities, Area, House).",
    };
  }

  const neverMarried = maritalStatus === "First Marriage" || /^never\s*married|^single/i.test(maritalStatus) || maritalStatus === "Others";
  if (!neverMarried && !childrenDetails) {
    return { error: "Children Details is required for Second Marriage." };
  }
  if (childrenDetails?.startsWith("Has Children") && (!childrenCount || childrenCount < 1)) {
    return { error: "Number of Children is required when children are indicated." };
  }

  const isManagedProfile = isManagedTier;
  const isVisible = form.get("is_visible") === "on";
  const contactEmail = String(form.get("contact_email") ?? "").trim().toLowerCase() || null;
  const rawPassword = String(form.get("login_password") ?? "").trim();
  if (rawPassword && rawPassword.length < 8) {
    return { error: "Password must be at least 8 characters (or leave blank to auto-generate)." };
  }
  const tempPassword = rawPassword.length >= 8 ? rawPassword : `Zoujj!${randomBytes(6).toString("hex")}`;

  const { error } = await service
    .from("profiles")
    .update({
      ...p,
      email: null,
      package_tier: tierRaw,
      is_vip: tierRaw === "royal_100k",
      is_admin_managed: isManagedProfile,
      is_profile_locked: isManagedProfile,
      is_visible: isVisible,
      email_2fa: false,
    })
    .eq("id", draftId);
  if (error) return { error: msg(error.message) };

  const loginEmail = `managed-${draftId.replace(/-/g, "")}@managed.zoujj.internal`;
  const { error: authErr } = await service.auth.admin.updateUserById(draftId, {
    password: tempPassword,
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      package_tier: tierRaw,
      is_visible: isVisible,
      is_admin_managed: isManagedProfile,
      notifications_suppressed: true,
      login_email: loginEmail,
      has_contact_email: Boolean(contactEmail),
      created_by: adminUser.id,
    },
  });
  if (authErr) return { error: msg(authErr.message) };

  revalidatePath(`/admin/users/${draftId}`);
  revalidatePath("/admin/users");
  revalidatePath("/admin");

  let linkNote = "";
  const submissionRaw = Number(String(form.get("submission_id") ?? "").trim());
  if (Number.isSafeInteger(submissionRaw) && submissionRaw > 0) {
    const { data: registration } = await service
      .from("website_registrations")
      .select("photos,details")
      .eq("submission_id", submissionRaw)
      .maybeSingle();
    const photoUrls = Array.isArray(registration?.photos)
      ? registration.photos
          .map((photo: { url?: unknown }) => (typeof photo?.url === "string" ? photo.url : ""))
          .filter((url: string) => /^https?:\/\//i.test(url))
          .slice(0, 6)
      : [];
    if (photoUrls.length > 0) {
      const { data: existingPhotos } = await service
        .from("profile_photos")
        .select("id")
        .eq("user_id", draftId)
        .limit(1);
      if (!existingPhotos || existingPhotos.length === 0) {
        await service.from("profile_photos").insert(
          photoUrls.map((url: string, index: number) => ({
            user_id: draftId,
            url,
            is_primary: index === 0,
            sort_order: index,
          })),
        );
      }
    }
    const { error: linkError } = await service
      .from("website_registrations")
      .update({ claimed_by: draftId })
      .eq("submission_id", submissionRaw)
      .is("claimed_by", null);
    if (linkError) linkNote = " The popup submission could not be marked as approved; link it manually.";
    try {
      await applyRegistrationEvent(service, draftId, registration?.details as Record<string, unknown> | null);
    } catch {
      // Never fail profile creation because the optional event assignment failed.
    }
    revalidatePath("/admin/popup-profiles");
  }

  return {
    ok: isFreeTier
      ? (submissionRaw > 0
          ? "Free member profile created from the website submission, visible in Members." + linkNote
          : "Full Free package profile created (admin-granted, no payment recorded)." + linkNote)
      : "Full admin-managed profile created (locked, internal login only, zero emails/OTPs sent)." + linkNote,
    createdUserId: draftId,
    loginEmail,
    tempPassword,
  };
}

// Step-wise draft save for the Create Full Profile form. The first call creates
// the internal member account + hidden profile row (is_complete is false, so it
// shows as Incomplete in Members); later calls update that same row. A dropped
// connection therefore keeps every earlier section and the admin can resume
// from Members -> Incomplete -> edit.
export async function saveFullCreateDraft(_p: AdminState, form: FormData): Promise<AdminState> {
  const { user: adminUser } = await requireAdmin();
  const tierRaw = String(form.get("package_tier") ?? "royal_100k").trim() as PackageTier;
  const isManagedTier = isManagedPackageTier(tierRaw) && MANAGED_TIERS.includes(tierRaw);
  const isFreeTier = tierRaw === "free";
  if (!isManagedTier && !isFreeTier) {
    return { error: "Choose a package tier (Free, 25k, 50k or Platinum 100k)." };
  }

  const draftIdRaw = String(form.get("draft_id") ?? "").trim();
  const hasDraft = /^[0-9a-f-]{36}$/i.test(draftIdRaw);
  const fullName = String(form.get("full_name") ?? "").trim().slice(0, 80);
  const gender = String(form.get("gender") ?? "").trim();
  const dob = String(form.get("date_of_birth") ?? "").trim();

  if (!hasDraft) {
    if (!fullName) return { error: "Full Name is required." };
    if (gender !== "male" && gender !== "female") return { error: "Select Groom (Male) or Bride (Female)." };
    if (!dob || Number.isNaN(new Date(dob).getTime())) return { error: "Enter a valid date of birth." };
    const cutoff = new Date();
    cutoff.setFullYear(cutoff.getFullYear() - 18);
    if (new Date(dob) > cutoff) return { error: "Members must be 18 or older." };
  }

  const built = buildProfilePayload(form, { mode: "admin", draft: true });
  if (!built.ok) return { error: built.error };
  const isManagedProfile = isManagedTier;
  const payload: Record<string, unknown> = {
    ...built.payload,
    package_tier: tierRaw,
    is_vip: tierRaw === "royal_100k",
    is_admin_managed: isManagedProfile,
    is_profile_locked: isManagedProfile,
    is_visible: false,
    email: null,
    email_2fa: false,
  };
  if (payload.relationship == null || payload.relationship === undefined) delete payload.relationship;
  if (payload.date_of_birth === undefined && dob) delete payload.date_of_birth;
  const effectiveRelationship = hasDraft ? (payload.relationship as string | undefined) : ((payload.relationship as string | undefined) || "Myself");

  let service;
  try {
    service = createServiceClient();
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Service role client unavailable." };
  }

  if (hasDraft) {
    const { error } = await service.from("profiles").update(payload).eq("id", draftIdRaw);
    if (error) return { error: msg(error.message) };
    return { ok: "Draft saved", createdUserId: draftIdRaw };
  }

  const bootstrapEmail = `pending-${randomBytes(8).toString("hex")}@managed.zoujj.internal`;
  const loginPassword = `Zoujj!${randomBytes(6).toString("hex")}`;
  const { data: createdAuth, error: authErr } = await service.auth.admin.createUser({
    email: bootstrapEmail,
    password: loginPassword,
    email_confirm: true,
    user_metadata: { full_name: fullName, is_admin_managed: isManagedProfile },
  });
  if (authErr || !createdAuth.user) {
    return { error: msg(authErr?.message ?? "Could not create auth user.") };
  }
  const uid = createdAuth.user.id;
  const loginEmail = `managed-${uid.replace(/-/g, "")}@managed.zoujj.internal`;
  const { error: emailErr } = await service.auth.admin.updateUserById(uid, {
    email: loginEmail,
    email_confirm: true,
    user_metadata: { full_name: fullName, is_admin_managed: isManagedProfile, created_by: adminUser.id },
  });
  if (emailErr) {
    await service.auth.admin.deleteUser(uid);
    return { error: msg(emailErr.message) };
  }
  const { error: profErr } = await service
    .from("profiles")
    .update({
      ...payload,
      full_name: payload.full_name ?? fullName,
      gender: payload.gender ?? gender,
      relationship: effectiveRelationship,
    })
    .eq("id", uid);
  if (profErr) {
    await service.auth.admin.deleteUser(uid);
    return { error: msg(profErr.message) };
  }

  revalidatePath("/admin/users");
  revalidatePath("/admin");
  return {
    ok: "Draft saved - this profile shows as Incomplete in Members until you finish it.",
    createdUserId: uid,
    loginEmail,
  };
}

export async function resetManagedPassword(_p: AdminState, form: FormData): Promise<AdminState> {
  const { supabase, adminUser } = await admin();
  const id = String(form.get("id") ?? "").trim();
  const newPassword = String(form.get("password") ?? "").trim();

  if (newPassword.length < 8) {
    return { error: "Password must be at least 8 characters." };
  }

  const { data: target } = await supabase
    .from("profiles")
    .select("id, is_admin_managed")
    .eq("id", id)
    .maybeSingle();

  if (!target?.is_admin_managed) {
    return { error: "Direct password rotation is only allowed for Admin-Managed accounts." };
  }

  let service;
  try {
    service = createServiceClient();
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Service role client unavailable." };
  }

  const { error } = await service.auth.admin.updateUserById(id, {
    password: newPassword,
    email_confirm: true,
  });
  if (error) return { error: msg(error.message) };

  await service.from("events").insert({
    user_id: adminUser.id,
    event_type: "admin.rotate_managed_password",
    target_id: id,
    meta: { email_sent: false },
  });

  revalidatePath(`/admin/users/${id}`);
  return { ok: "Presentation login password updated (no email sent)." };
}

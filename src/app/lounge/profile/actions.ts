"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/redirect";
import { buildProfilePayload } from "@/lib/profile-payload";

export type SaveState = { error?: string; ok?: boolean; complete?: boolean; returnTo?: string; draft?: boolean };
export type QuickStartState = { error?: string; ok?: boolean };

// Step shown right after Google sign-in: save just name + WhatsApp number and
// keep the profile hidden for admin review. The member can then fill the rest
// themselves or ask the team for WhatsApp help.
export async function saveQuickStart(form: FormData): Promise<QuickStartState> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Please sign in again." };

  const fullName = String(form.get("full_name") ?? "").trim().slice(0, 80);
  const mobile = String(form.get("mobile") ?? "").trim().replace(/[\s-]/g, "");
  if (!fullName) return { error: "Please enter your name." };
  if (!/^(03\d{9}|\+92\d{10}|\+\d{10,14})$/.test(mobile)) {
    return { error: "Enter a valid WhatsApp number (03XXXXXXXXX or +92...)." };
  }

  const { data: me } = await supabase
    .from("profiles")
    .select("status, is_profile_locked, is_admin_managed")
    .eq("id", user.id)
    .single();
  if (me?.status === "suspended") return { error: "Your account is suspended." };
  if (me?.is_profile_locked || me?.is_admin_managed) {
    return { error: "This profile is locked and managed by the ZOUJJ team." };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ full_name: fullName, mobile, is_visible: false })
    .eq("id", user.id);
  if (error) return { error: friendly(error.message) };

  revalidatePath("/lounge", "layout");
  revalidatePath("/admin/users");
  return { ok: true };
}

export async function saveProfile(_prev: SaveState, form: FormData): Promise<SaveState> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // A draft save runs after every wizard step so a dropped connection or a
  // refresh never loses earlier steps; the final save keeps the strict checks.
  const isDraft = String(form.get("draft") ?? "") === "1";

  // Validate returnTo to prevent open redirects
  const rawReturnTo = String(form.get("returnTo") || "");
  const returnTo = rawReturnTo ? safeRedirectPath(rawReturnTo, "") : "";
  const { data: me } = await supabase
    .from("profiles")
    .select("status, created_at, is_profile_locked, is_admin_managed, relationship")
    .eq("id", user.id)
    .single();
  if (me?.status === "suspended") return { error: "Your account is suspended." };
  if (me?.is_profile_locked || me?.is_admin_managed) {
    return { error: "This profile is locked and managed by the ZOUJJ team." };
  }

  const built = buildProfilePayload(form, {
    mode: "member",
    draft: isDraft,
    existingRelationship: (me?.relationship as string | null) ?? null,
  });
  if (!built.ok) return { error: built.error };

  const { error } = await supabase.from("profiles").update(built.payload).eq("id", user.id);
  if (error) return { error: friendly(error.message) };

  const { data: p } = await supabase.from("profiles").select("is_complete").eq("id", user.id).single();
  if (isDraft) {
    return { ok: true, complete: !!p?.is_complete, draft: true };
  }
  revalidatePath("/lounge", "layout");
  return { ok: true, complete: !!p?.is_complete, returnTo: returnTo || undefined };
}

function friendly(msg: string) {
  if (msg.includes("PROFILE_LOCKED")) return "This profile is locked and managed by the ZOUJJ team.";
  if (msg.includes("profiles_dob_adult")) return "Members must be 18 or older.";
  if (msg.includes("profiles_area_len") || msg.includes("profiles_area_general")) return "Location may only contain letters, numbers, spaces, hyphens, slashes, commas, dots, parentheses, ampersands, apostrophes, and Urdu text.";
  if (msg.includes("profiles_mobile_format") || msg.includes("profiles_mobile_fmt")) return "Enter a valid Pakistani number (03XXXXXXXXX or +92...) or international number (+<digits>).";
  if (msg.includes("profiles_height")) return "Height should be between 120 and 230 cm.";
  if (msg.includes("profiles_email_len")) return "Email address is too long.";
  if (msg.includes("profiles_married_counts")) return "Married siblings count cannot exceed total siblings.";
  return "Could not save. Please check your entries.";
}

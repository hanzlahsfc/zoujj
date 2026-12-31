import WebsiteRegistrationLink from "@/components/website-registration-link";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import AppHeader from "@/components/app-header";
import { MAX_PHOTOS, signVariant } from "@/lib/photos";
import { adultCutoff, houseRequiredFor } from "@/lib/options";
import ProfileForm from "./profile-form";

export const instant = false;

// Mirrors the completion rule in supabase/migrations/013_form_parity.sql -
// the original form's required fields. Home City is additionally required
// when the member lives in Pakistan (checked below).
const REQUIRED = [
  "relationship", "marital_status", "full_name", "gender", "date_of_birth",
  "religion", "education", "profession", "country", "area", "mobile", "email",
];

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const { returnTo } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: photos }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("profile_photos").select("id, url, is_primary, sort_order, moderation").eq("user_id", user.id).order("sort_order"),
  ]);
  if (profile?.status === "suspended") redirect("/suspended");
  const signed = await signVariant(supabase, (photos ?? []).map((p) => p.url), "thumb");
  const items = (photos ?? []).map((p) => ({ id: p.id, isPrimary: p.is_primary, moderation: p.moderation, ...(signed.get(p.url) ?? { webp: null, jpg: null }) }));

  const isLocked = !!profile?.is_profile_locked || !!profile?.is_admin_managed;
  // Returning users (profile already filled) or locked managed profiles skip the welcome step
  // and land straight on the profile view.
  const editing =
    isLocked ||
    (REQUIRED.every((k) => !!profile?.[k]) &&
      (profile?.country !== "Pakistan" || !!profile?.home_city));
  const maxDob = adultCutoff();

  return (
    <main className="min-h-screen bg-neutral-50">
      <AppHeader email={user.email} isAdmin={profile?.role === "admin"} />
      <WebsiteRegistrationLink email={user.email_confirmed_at ? user.email : undefined} />
      <div className="max-w-xl mx-auto px-4 py-8 max-md:pb-24">
        {isLocked && (
          <div className="mb-4 rounded-2xl border border-[#440D10]/20 bg-[#440D10]/[0.04] px-4 py-3.5 text-sm text-neutral-700">
            <p className="font-semibold text-[#440D10]">Managed Profile (Locked)</p>
            <p className="text-xs text-neutral-600 mt-0.5">
              This profile is managed by the ZOUJJ matchmaking team. Contact your consultant to request any updates.
            </p>
          </div>
        )}
        {!isLocked && profile && (() => {
          const missing = REQUIRED.filter((key) => !profile[key]);
          if (profile.country === "Pakistan" && !profile.home_city) missing.push("home_city");
          const hasPrimaryPhoto = (photos ?? []).some((photo) => photo.is_primary);
          const labels: Record<string, string> = {
            relationship: "relationship",
            marital_status: "marital status",
            full_name: "name",
            gender: "gender",
            date_of_birth: "date of birth",
            religion: "religion",
            education: "education",
            profession: "profession",
            country: "country",
            area: "area",
            mobile: "mobile number",
            email: "email",
            home_city: "home city",
          };
          if (missing.length === 0 && hasPrimaryPhoto && profile.is_visible) return null;
          return (
            <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-900">
              <p className="font-semibold">You are not visible in the member directory</p>
              {missing.length > 0 && (
                <p className="text-xs mt-1">
                  Missing: {missing.map((key) => labels[key] ?? key.replaceAll("_", " ")).join(", ")}.
                </p>
              )}
              {!hasPrimaryPhoto && <p className="text-xs mt-1">Photos are optional. Any photo you upload shows after admin approval.</p>}
              {missing.length === 0 && !profile.is_visible && (
                <p className="text-xs mt-1">Your profile is hidden. Contact the ZOUJJ team to make it visible.</p>
              )}
            </div>
          );
        })()}
        <ProfileForm
          profile={profile ?? {}}
          accountEmail={user.email ?? ""}
          maxDob={maxDob}
          photos={items}
          maxPhotos={MAX_PHOTOS}
          editing={editing}
          locked={isLocked}
          houseRequired={houseRequiredFor(profile?.created_at)}
          returnTo={returnTo}
        />
        {editing && !isLocked && !profile?.self_service_paid && (
          <Link href="/lounge/answers"
            className="mt-4 flex items-center justify-between bg-white border border-neutral-200 rounded-2xl px-5 py-4 shadow-sm hover:border-[#440D10]/30 transition-colors">
            <div>
              <p className="text-sm font-semibold text-neutral-900">Compatibility questions</p>
              <p className="text-xs text-neutral-500 mt-0.5">Answer your 3 compatibility questions - shared with accepted matches.</p>
            </div>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5 text-neutral-400"><path d="m9 18 6-6-6-6" /></svg>
          </Link>
        )}
      </div>
    </main>
  );
}

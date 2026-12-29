"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import ProfileForm from "@/app/lounge/profile/profile-form";
import WhatsAppIntakePanel from "./whatsapp-intake";
import { hideProfileForReview, saveProfileAsAdmin } from "./actions";

type PhotoItem = { id: string; isPrimary: boolean; moderation?: string; webp: string | null; jpg: string | null };

// Admin edit reuses the member-facing profile wizard with the admin save
// action. Photos stay in the Photos section above, so the wizard only edits
// the photo privacy setting. The WhatsApp intake panel lets an admin paste a
// forwarded profile into Auto-Fill and continue editing the existing account
// (no duplicate account is created).
export default function EditFullProfile({
  id,
  profile,
  accountEmail,
  photos,
  maxPhotos,
  maxDob,
  houseRequired,
}: {
  id: string;
  profile: Record<string, unknown>;
  accountEmail: string;
  photos: PhotoItem[];
  maxPhotos: number;
  maxDob: string;
  houseRequired: boolean;
}) {
  const [profileState, setProfileState] = useState<Record<string, string | number | null | undefined>>(
    () => profile as Record<string, string | number | null | undefined>,
  );
  const [wizardKey, setWizardKey] = useState(0);
  const [hiddenForReview, setHiddenForReview] = useState(false);
  const [hideError, setHideError] = useState("");
  const router = useRouter();

  async function applyImported(values: Record<string, string>) {
    // Privacy policy: keep Auto-Filled profiles hidden until an admin reviews
    // the details and explicitly enables Directory visibility.
    const hidden = await hideProfileForReview(id).catch(() => ({ error: "Could not hide profile for review." }));
    if (hidden.error) {
      setHideError(hidden.error);
      return;
    }
    setHideError("");
    setHiddenForReview(true);
    setProfileState((prev) => {
      const next: Record<string, string | number | null | undefined> = { ...prev };
      for (const [key, value] of Object.entries(values)) {
        if (key === "is_visible" || key === "country_scope") continue;
        if (key === "contact_email") {
          next.email = value;
          continue;
        }
        next[key] = value;
      }
      // The profile wizard derives the Country switch from `profile.country`.
      if (values.country_scope === "Pakistan") {
        next.country = "Pakistan";
        next.current_city_abroad = "";
      } else if (values.country) {
        next.country = values.country;
      }
      return next;
    });
    // Remount the wizard so uncontrolled inputs pick up the auto-filled values.
    setWizardKey((k) => k + 1);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <WhatsAppIntakePanel onParsed={applyImported} />
      {hideError && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {hideError}
        </p>
      )}
      {hiddenForReview && !hideError && (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
          Auto-filled profile is hidden from the member directory for review. After verifying the details, tick
          <strong> Directory visibility</strong> in the member flags and save to make it visible.
        </p>
      )}
      <ProfileForm
        key={wizardKey}
        profile={profileState}
        accountEmail={accountEmail}
        maxDob={maxDob}
        photos={photos}
        maxPhotos={maxPhotos}
        editing
        houseRequired={houseRequired}
        onSave={saveProfileAsAdmin}
        startInWizard
        adminMode
        photosManaged
        extraFields={{ id }}
      />
    </div>
  );
}

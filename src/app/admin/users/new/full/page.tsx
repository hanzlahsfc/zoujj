import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { createServiceClient } from "@/lib/supabase/service";
import { websiteRegistrationPrefill } from "@/lib/website-registration-prefill";
import CreateFullManagedMemberForm from "../../../create-full-managed-form";

export const instant = false;
export const metadata = { title: "Create Full Profile - Admin" };

type Submission =
  | { state: "none" }
  | { state: "missing"; id: number }
  | { state: "claimed"; id: number; email: string; userId: string }
  | { state: "pending"; id: number; email: string; prefill: Record<string, string> };

async function loadSubmission(searchParams: { submission?: string | string[] }): Promise<Submission> {
  const raw = typeof searchParams.submission === "string" ? Number(searchParams.submission) : NaN;
  if (!Number.isSafeInteger(raw) || raw < 1) return { state: "none" };
  const { data } = await createServiceClient()
    .from("website_registrations")
    .select("submission_id,email,details,claimed_by")
    .eq("submission_id", raw)
    .maybeSingle();
  if (!data) return { state: "missing", id: raw };
  if (data.claimed_by) {
    return { state: "claimed", id: data.submission_id, email: data.email, userId: data.claimed_by };
  }
  return {
    state: "pending",
    id: data.submission_id,
    email: data.email,
    prefill: websiteRegistrationPrefill(data.details as Record<string, string | number> | null),
  };
}

export default async function NewFullManagedUserPage({
  searchParams,
}: {
  searchParams: Promise<{ submission?: string | string[] }>;
}) {
  await requireAdmin();
  const submission = await loadSubmission(await searchParams);

  return (
    <div className="max-w-3xl space-y-4">
      <Link href="/admin/users/new" className="text-sm text-neutral-500 hover:text-[#440D10]">
        ← Create Managed Profile
      </Link>
      <div>
        <h1 className="text-xl font-semibold">
          {submission.state === "pending" ? "Create Member From Website Submission" : "Create Full Admin-Managed Profile"}
        </h1>
        <p className="text-sm text-neutral-500 mt-1">
          {submission.state === "pending"
            ? "Start with the basics, then complete the full profile. Choose Free to add the applicant as a normal member, or a paid tier to create a locked team-managed profile. No email, SMS, or OTP is sent."
            : "Start with the basics, then complete the full profile. Choose Free to grant a free member profile (for deserving cases), or a paid tier to create a locked team-managed profile. No email, SMS, or OTP is sent."}
          <span className="block mt-0.5" lang="ur">بنیادی معلومات کے بعد مکمل پروفائل — فری میں ممبر کے طور پر شامل ہوگا، کوئی ای میل یا او ٹی پی نہیں بھیجا جاتا</span>
        </p>
      </div>

      {submission.state === "pending" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 space-y-1">
          <p className="font-semibold">
            Prefilled from popup submission #{submission.id}
            <span className="font-normal"> ({submission.email})</span>
          </p>
          <p className="text-xs">
            Review every field and choose the package tier before saving. Creating the profile marks this submission as approved and links it to the new member.
          </p>
          <Link href="/admin/popup-profiles" className="inline-block text-xs font-semibold text-[#440D10] underline">
            Back to popup profiles
          </Link>
        </div>
      )}

      {submission.state === "claimed" && (
        <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-sm text-neutral-700 space-y-1">
          <p className="font-semibold">Popup submission #{submission.id} is already linked to a member.</p>
          <p className="text-xs">It is not prefilled again. Create a separate profile only if this is intentional.</p>
          <Link href={`/admin/users/${submission.userId}`} className="inline-block text-xs font-semibold text-[#440D10] underline">
            Open linked member profile
          </Link>
        </div>
      )}

      {submission.state === "missing" && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          Popup submission #{submission.id} was not found. The form below is empty — you can still create a profile manually.
        </div>
      )}

      <CreateFullManagedMemberForm
        initialPrefill={submission.state === "pending" ? submission.prefill : undefined}
        submissionId={submission.state === "pending" ? submission.id : undefined}
        submissionEmail={submission.state === "pending" ? submission.email : undefined}
      />
    </div>
  );
}

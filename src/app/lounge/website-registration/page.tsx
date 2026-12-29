import Link from "next/link";
import { websiteMember, pendingRegistration } from "./member";
import { acceptWebsiteRegistration } from "./actions";
import { createServiceClient } from "@/lib/supabase/service";

export const instant = false;
export const metadata = { title: "Review your website registration | Zoujj" };

export default async function WebsiteRegistration({
  searchParams,
}: {
  searchParams: Promise<{ retry?: string; submission?: string }>;
}) {
  const { retry, submission } = await searchParams;
  const parsedSubmission = submission && /^\d+$/.test(submission) ? Number(submission) : NaN;
  const submissionId = Number.isSafeInteger(parsedSubmission) && parsedSubmission > 0 ? parsedSubmission : undefined;
  const member = await websiteMember(submissionId);
  const registration = member && await pendingRegistration(member.email, submissionId);
  if (member && registration) {
    const { error } = await createServiceClient().rpc("record_website_registration_event", {
      registration_id: registration.submission_id,
      event_name: "authenticated",
      member_id: member.id,
    });
    if (error) {
      console.error("Failed to record website registration authenticated event:", error.message);
    }
  }
  return <main className="mx-auto w-full max-w-xl px-5 py-12">
    <h1 className="text-2xl font-bold text-[#440d10]">Your Zoujj website registration</h1>
    {registration ? <>
      <p className="my-4">Review the details submitted on zoujj.com. Confirm to apply these answers to your profile.</p>
      <dl className="divide-y rounded-xl border border-neutral-200 px-4">
        {Object.entries(registration.details).map(([key,value]) => <div key={key} className="py-2">
          <dt className="text-xs capitalize text-neutral-500">{key.replaceAll("_"," ")}</dt>
          <dd className="break-words">{value}</dd>
        </div>)}
      </dl>
      {registration.photos.length > 0 &&
        <p className="mt-3 text-sm">Submitted photos: {registration.photos.length}. Photos are added up to your profile’s limit of three.</p>}
      {retry && <p role="alert" className="mt-4 text-red-700">Your submission is still saved. Please try again. If this continues, contact the Zoujj team.</p>}
      <form action={acceptWebsiteRegistration} className="my-5">
        <input type="hidden" name="submission" value={registration.submission_id} />
        <button className="rounded-full bg-[#440d10] px-5 py-3 font-semibold text-white">Use these details for my profile</button>
      </form>
    </> : <p className="my-5">There is no pending website registration for this account. If you submitted the popup, sign in with the email you entered there.</p>}
    <Link href="/lounge/profile" className="text-[#440d10] underline">Go to my profile</Link>
  </main>;
}

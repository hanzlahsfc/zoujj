import Link from "next/link";
import { createServiceClient } from "@/lib/supabase/service";

export default async function WebsiteRegistrationLink({ email }: { email?: string }) {
  if (!email) return null;
  const { data } = await createServiceClient().from("website_registrations").select("submission_id")
    .eq("email", email.toLowerCase()).is("claimed_by", null).limit(1);
  if (!data?.length) return null;
  return <Link href="/lounge/website-registration" className="mx-auto my-3 block w-fit rounded-full bg-[#440d10] px-5 py-2.5 text-sm font-semibold text-white">Review your website registration</Link>;
}

import { headers } from "next/headers";
import AppHeader from "@/components/app-header";
import { requireCompleteMember } from "@/lib/member";
import ReferralCard from "./referral-card";
import ReferralRealtime from "./live";

export const instant = false;

export default async function ReferralsPage() {
  const { supabase, user, profile } = await requireCompleteMember();
  const hdrs = await headers();
  const origin =
    hdrs.get("origin") ||
    (hdrs.get("host") ? `${hdrs.get("x-forwarded-proto") ?? "https"}://${hdrs.get("host")}` : "");

  const [{ data: p }, { count: invites }] = await Promise.all([
    supabase
      .from("profiles")
      .select("referral_code, referral_unlocked_contacts, contact_credits, mobile")
      .eq("id", user.id)
      .single(),
    supabase.from("referrals").select("id", { count: "exact", head: true }).eq("referrer_id", user.id),
  ]);

  const code = (p?.referral_code ?? "") as string;
  const link = `${origin}/signup?ref=${code}`;

  return (
    <main className="min-h-screen bg-neutral-50">
      <AppHeader email={user.email} isAdmin={profile?.role === "admin"} />
      <ReferralRealtime userId={user.id} />
      <div className="max-w-[760px] mx-auto px-4 py-6">
        <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-5">
          <ReferralCard
            code={code}
            link={link}
            mobile={(p?.mobile as string | null) ?? null}
            invites={invites ?? 0}
            unlocksEarned={(p?.referral_unlocked_contacts as number) ?? 0}
            creditsRemaining={(p?.contact_credits as number) ?? 0}
          />
        </div>
      </div>
    </main>
  );
}

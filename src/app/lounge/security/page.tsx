import { redirect } from "next/navigation";
import Link from "next/link";
import AppHeader from "@/components/app-header";
import { createClient } from "@/lib/supabase/server";
import SecurityClient from "./security-client";

export const instant = false;

type BlockRow = { blocked_id: string; display_name: string; created_at: string };

export default async function SecurityPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles").select("email_2fa, recovery_email, is_visible, photo_privacy, role, status, is_admin_managed, is_profile_locked").eq("id", user.id).single();
  if (profile?.status === "suspended") redirect("/suspended");
  const isLocked = !!profile?.is_admin_managed || !!profile?.is_profile_locked;
  const { data: blocks } = await supabase.rpc("my_blocks");

  return (
    <main className="min-h-screen bg-neutral-50">
      <AppHeader email={user.email} isAdmin={profile?.role === "admin"} />
      <div className="max-w-2xl mx-auto px-4 py-6 sm:py-8 space-y-5 max-md:pb-24">

        {/* Branded header */}
        <div className="rounded-2xl shadow-sm p-5 sm:p-6 text-white bg-gradient-to-br from-[#440D10] to-[#7a2230]">
          <div className="flex items-center gap-3">
            <span className="grid place-items-center h-10 w-10 rounded-full bg-white/15 shrink-0">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
                <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
              </svg>
            </span>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-semibold leading-tight">Security &amp; Privacy</h1>
              <p className="text-[13px] text-white/75 mt-0.5">Control who can find you, what they see, and how you sign in.</p>
            </div>
          </div>
        </div>

        {isLocked ? (
          <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-6 space-y-2">
            <h2 className="text-base font-semibold text-neutral-900">Managed Account Protection</h2>
            <p className="text-sm text-neutral-600">
              Privacy, visibility, and sign-in settings for this account are managed exclusively by the ZOUJJ matchmaking team. No automatic emails, SMS, or WhatsApp alerts are sent to your personal contact details.
            </p>
          </div>
        ) : (
          <>
            <SecurityClient
              email2fa={profile?.email_2fa ?? false}
              recoveryEmail={profile?.recovery_email ?? ""}
              isVisible={profile?.is_visible ?? true}
              photoPrivacy={profile?.photo_privacy ?? ""}
              blocked={(blocks ?? []) as BlockRow[]}
            />

          </>
        )}

        <p className="text-center">
          <Link href="/lounge" className="text-[13px] font-medium text-neutral-500 hover:text-[#440D10] transition-colors">← Back to account</Link>
        </p>
      </div>
    </main>
  );
}

import Image from "next/image";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SignOutButton from "@/app/lounge/signout-button";

export const instant = false;

export default async function SuspendedPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("status, suspended_reason").eq("id", user.id).single();
  if (profile?.status !== "suspended") redirect("/lounge");

  return (
    <main className="min-h-screen bg-neutral-50 flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-white border border-neutral-200 rounded-2xl shadow-sm p-8 text-center">
        <Image src="/zoujj-logo.png" alt="Zoujj" width={512} height={512} className="h-9 w-auto mx-auto" />
        <span className="mt-5 mx-auto grid place-items-center h-12 w-12 rounded-full bg-red-50 text-red-600">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6" aria-hidden="true">
            <circle cx="12" cy="12" r="10" /><path d="m4.9 4.9 14.2 14.2" />
          </svg>
        </span>
        <h1 className="mt-3 text-lg font-semibold text-neutral-900">Account suspended</h1>
        <p className="mt-2 text-sm text-neutral-500">
          Your Zoujj account has been suspended{profile.suspended_reason ? ` - ${profile.suspended_reason}` : ""}. If you believe this is a mistake, contact the Zoujj team.
        </p>
        <a href="mailto:contact@zoujj.com" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#440D10] px-5 text-sm font-semibold text-white hover:bg-[#5a1419] transition-colors">
          Contact support
        </a>
        <div className="mt-4"><SignOutButton /></div>
      </div>
    </main>
  );
}

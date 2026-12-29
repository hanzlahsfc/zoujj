"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { safeRedirectPath } from "@/lib/redirect";
import { parseEventSlug } from "@/app/registration/event-param";
import { getSignupEventName } from "./actions";

function SignupForm() {
  const supabase = createClient();
  const searchParams = useSearchParams();
  const invited = !!searchParams.get("ref");
  const next = safeRedirectPath(searchParams.get("next"));
  const eventSlug = parseEventSlug(searchParams.get("event"));
  const [eventName, setEventName] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Persist the invite code so OAuth signups can attribute after the redirect.
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref")?.trim();
    if (ref) document.cookie = `zoujj_ref=${encodeURIComponent(ref)};path=/;max-age=86400;SameSite=Lax`;
  }, []);

  useEffect(() => {
    if (!eventSlug) return;
    let cancelled = false;
    getSignupEventName(eventSlug)
      .then((name) => { if (!cancelled) setEventName(name); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [eventSlug]);

  async function signInGoogle() {
    setLoading(true);
    setError("");
    const search = new URLSearchParams(window.location.search);
    const ref = search.get("ref")?.trim();
    const event = parseEventSlug(search.get("event"));
    const destination = event
      ? `/registration/event?slug=${encodeURIComponent(event)}&next=${encodeURIComponent(next)}`
      : next;
    const params = new URLSearchParams();
    if (ref) params.set("ref", ref);
    if (destination !== "/lounge") params.set("next", destination);
    const query = params.toString() ? `?${params.toString()}` : "";
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback${query}` },
    });
    if (oauthError) {
      setError(oauthError.message);
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex bg-[#faf7f6]">
      <div className="hidden lg:flex flex-1 flex-col justify-between bg-gradient-to-br from-[#7a1f33] via-[#8c2440] to-[#4a1220] text-white p-12 bg-cover bg-center" style={{ backgroundImage: "linear-gradient(rgba(74,18,32,.3), rgba(74,18,32,.55)), url('/hero-1.jpg')" }}>
        <Image src="/zoujj-logo.png" alt="Zoujj" width={512} height={512} className="h-24 w-24 self-start drop-shadow-[0_2px_8px_rgba(0,0,0,.45)]" priority />
        <div className="max-w-md">
          <h1 className="text-4xl font-semibold leading-tight">{invited ? "You've been invited." : "Find your match, privately."}</h1>
          <p className="mt-4 text-neutral-100 leading-relaxed">
            Strictly for serious marriage proposals — not a dating app. Verified
            profiles, privacy-first photo controls, and meaningful connections
            with no public browsing.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-neutral-100">
            <li className="flex gap-3"><span className="text-white">•</span> Private member directory</li>
            <li className="flex gap-3"><span className="text-white">•</span> Photos visible only after acceptance</li>
            <li className="flex gap-3"><span className="text-white">•</span> Invite rewards for members</li>
          </ul>
        </div>
        <p className="text-xs text-neutral-500">© 2026 Zoujj</p>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 animate-[fadeIn_.5s_ease_both]">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex justify-center mb-8"><Image src="/zoujj-logo.png" alt="Zoujj" width={512} height={512} className="h-14 w-auto" priority /></div>
          <h2 className="text-[28px] font-bold tracking-tight text-neutral-900">Create account</h2>
          <p className="text-sm text-neutral-500 mt-1 mb-6">
            Connect with verified people and families around you on Zoujj.
            {invited && (
              <span className="mt-1 block text-xs font-medium text-[#8c2440]">
                You&apos;re joining through a friend&apos;s invite.
              </span>
            )}
            {eventSlug && eventName && (
              <span className="mt-1 block text-xs font-medium text-[#8c2440]">
                Registering for {eventName}
              </span>
            )}
          </p>
          <button
            type="button"
            onClick={signInGoogle}
            disabled={loading}
            className="w-full bg-white border border-neutral-200 rounded-full py-3 text-sm font-semibold hover:bg-neutral-50 active:scale-[.98] transition shadow-sm disabled:opacity-60"
          >
            {loading ? "Redirecting to Google..." : "Continue with Google"}
          </button>
          {error && <p className="mt-3 text-xs text-red-600">{error}</p>}
          <p className="mt-4 text-xs leading-relaxed text-neutral-500">
            One click with Google creates your account. By continuing you agree to our{" "}
            <Link href="/legal" className="font-medium text-[#8c2440] hover:underline">Privacy Policy</Link>{" "}
            and to be contacted on WhatsApp by the Zoujj team about your profile.
          </p>
          <p className="mt-5 text-xs text-neutral-500 text-center">
            Have an account? <Link href={`/login${next === "/lounge" ? "" : `?next=${encodeURIComponent(next)}`}`} className="text-[#8c2440] font-semibold hover:underline">Sign in</Link>
          </p>
          <p className="mt-2 text-xs text-neutral-400 text-center">
            Admin or existing member with a password? Sign in with email and password.
          </p>
        </div>
      </div>
    </main>
  );
}

export default function SignupPage() {
  return (
    <Suspense>
      <SignupForm />
    </Suspense>
  );
}

"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";
import { authRateGate } from "@/lib/rate-limit";
import { safeRedirectPath } from "@/lib/redirect";

const NOTICES: Record<string, string> = {
  "mfa-reset": "MFA was disabled via recovery code. Sign in with your password and re-enable two-factor authentication.",
  "registration-link-expired": "Your registration link has expired. Sign in with the email you used on zoujj.com to review your saved profile.",
  "registration-not-found": "We couldn't find that registration link. Sign in with the email you used on zoujj.com to check for a saved profile.",
};

function LoginForm() {
  const supabase = createClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const notice = NOTICES[searchParams.get("notice") ?? ""] ?? "";
  const next = safeRedirectPath(searchParams.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [showEmailLogin, setShowEmailLogin] = useState(false);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError("");
    if (!(await authRateGate("login")).ok) {
      setError("Too many attempts. Please wait a few minutes and try again.");
      setLoading(false); return;
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      const msg = error.message.toLowerCase().includes("invalid login credentials")
        ? "Invalid email or password. If you signed up with Google, use 'Continue with Google' or click 'Forgot password?' to set a password."
        : error.message;
      setError(msg);
      setLoading(false);
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("email_2fa, is_admin_managed")
      .eq("id", data.user.id)
      .single();

    if (profile?.is_admin_managed) {
      // Admin-managed accounts NEVER receive email OTPs; login alerts go solely to the Admin Dashboard.
      await supabase.rpc("record_managed_login_alert");
      router.push(next);
      router.refresh();
      return;
    }

    if (profile?.email_2fa) {
      await supabase.auth.signOut();
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        },
      });
      if (otpError) { setError(otpError.message); setLoading(false); return; }
      setEmailSent(true); setLoading(false);
      return;
    }

    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.nextLevel === "aal2" && aal?.currentLevel !== "aal2") {
      router.push(`/mfa?next=${encodeURIComponent(next)}`);
      return;
    }
    router.push(next); router.refresh();
  }

  async function signInGoogle() {
    const nextParam = next === "/lounge" ? "" : `?next=${encodeURIComponent(next)}`;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback${nextParam}` },
    });
    if (error) setError(error.message);
  }

  if (emailSent) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-neutral-50 px-4">
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm border p-8 text-center">
          <h1 className="text-2xl font-semibold">Check your email</h1>
          <p className="text-sm text-neutral-500 mt-2">We sent a sign-in link to <b>{email}</b>. Open it to finish signing in.</p>
          <button onClick={() => setEmailSent(false)} className="block w-full mt-6 text-sm font-medium">Back to sign in</button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex bg-[#faf7f6]">
      <div className="hidden lg:flex flex-1 flex-col justify-between bg-gradient-to-br from-[#7a1f33] via-[#8c2440] to-[#4a1220] text-white p-12 bg-cover bg-center" style={{ backgroundImage: "linear-gradient(rgba(74,18,32,.3), rgba(74,18,32,.55)), url('/hero-1.jpg')" }}>
        <Image src="/zoujj-logo.png" alt="Zoujj" width={512} height={512} className="h-24 w-24 self-start drop-shadow-[0_2px_8px_rgba(0,0,0,.45)]" priority />
        <div className="max-w-md">
          <h1 className="text-4xl font-semibold leading-tight">Find your match, privately.</h1>
          <p className="mt-4 text-neutral-100 leading-relaxed">
            Strictly for serious marriage proposals — not a dating app. Verified
            profiles, privacy-first photo controls, and meaningful connections
            with no public browsing.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-neutral-100">
            <li className="flex gap-3"><span className="text-white">✓</span> Private member directory</li>
            <li className="flex gap-3"><span className="text-white">✓</span> Photos visible only after acceptance</li>
            <li className="flex gap-3"><span className="text-white">✓</span> Invite rewards for members</li>
          </ul>
        </div>
        <p className="text-xs text-neutral-500">© 2026 Zoujj</p>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 animate-[fadeIn_.5s_ease_both]">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex justify-center mb-8"><Image src="/zoujj-logo.png" alt="Zoujj" width={512} height={512} className="h-14 w-auto" priority /></div>
          <h2 className="text-[28px] font-bold tracking-tight text-neutral-900">Sign in to Zoujj</h2>
          <p className="text-sm text-neutral-500 mt-1 mb-6">
            Connect with verified people and families around you on Zoujj.
          </p>
          <button onClick={signInGoogle} className="w-full bg-white border border-neutral-200 rounded-full py-3 text-sm font-semibold hover:bg-neutral-50 active:scale-[.98] transition shadow-sm">Continue with Google</button>
          <button
            type="button"
            onClick={() => { setShowEmailLogin((v) => !v); setError(""); }}
            aria-expanded={showEmailLogin}
            className="mt-4 w-full text-center text-xs font-medium text-neutral-500 hover:text-[#8c2440] transition"
          >
            {showEmailLogin ? "Hide email and password sign in" : "Admin or existing member? Sign in with email and password"}
          </button>
          {showEmailLogin && (
            <>
              <div className="flex items-center gap-3 my-5 text-[11px] uppercase tracking-wider text-neutral-400 font-medium"><div className="flex-1 h-px bg-neutral-200"/>or<div className="flex-1 h-px bg-neutral-200"/></div>
              <form onSubmit={signIn} className="space-y-3">
                <input type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full bg-white border border-neutral-200 rounded-full px-4 py-3 text-sm outline-none focus:border-[#8c2440] focus:ring-2 focus:ring-[#8c2440]/15 transition placeholder:text-neutral-400" />
                <div className="relative">
                  <input type={showPassword ? "text" : "password"} required placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full bg-white border border-neutral-200 rounded-full px-4 py-3 pr-11 text-sm outline-none focus:border-[#8c2440] focus:ring-2 focus:ring-[#8c2440]/15 transition placeholder:text-neutral-400" />
                  <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"} className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 transition">
                    {showPassword ? (
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/></svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>
                    )}
                  </button>
                </div>
                {notice && <p className="text-xs text-neutral-700 bg-neutral-100 border border-neutral-200 rounded-lg px-3 py-2">{notice}</p>}
                {error && <p className="text-xs text-red-600">{error}</p>}
                <button disabled={loading} className="w-full bg-gradient-to-r from-[#8c2440] to-[#6d1b2e] text-white rounded-full py-3 text-sm font-semibold disabled:opacity-50 active:scale-[.98] transition shadow-md shadow-[#8c2440]/20">{loading ? "Signing in..." : "Sign in"}</button>
              </form>
              <div className="mt-4 text-center text-xs text-neutral-500">
                <Link href="/forgot" className="text-[#8c2440] font-semibold hover:underline">Forgot password?</Link>
              </div>
            </>
          )}
          <p className="mt-5 text-center text-xs text-neutral-500">
            No account? <Link href={`/signup${next === "/lounge" ? "" : `?next=${encodeURIComponent(next)}`}`} className="text-[#8c2440] font-semibold hover:underline">Create one</Link>
          </p>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

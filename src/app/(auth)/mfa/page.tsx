"use client";
import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { safeRedirectPath } from "@/lib/redirect";

function MfaForm() {
  const supabase = createClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeRedirectPath(searchParams.get("next"));
  const [factorId, setFactorId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [useRecovery, setUseRecovery] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace(next === "/lounge" ? "/login" : `/login?next=${encodeURIComponent(next)}`);
        return;
      }
      const { data } = await supabase.auth.mfa.listFactors();
      const factor = data?.totp?.[0];
      if (!factor) { router.replace(next); return; }
      setFactorId(factor.id);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!factorId) return;
    setLoading(true); setError("");
    const { data: challenge, error: chErr } = await supabase.auth.mfa.challenge({ factorId });
    if (chErr || !challenge) { setError(chErr?.message ?? "Could not start verification"); setLoading(false); return; }
    const { error } = await supabase.auth.mfa.verify({ factorId, challengeId: challenge.id, code });
    if (error) { setError(error.message); setLoading(false); return; }
    router.push(next); router.refresh();
  }

  async function redeem(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError("");
    const { data: ok, error } = await supabase.rpc("redeem_recovery_code", { p_code: code });
    if (error) { setError(error.message); setLoading(false); return; }
    if (!ok) { setError("Invalid or already used recovery code."); setLoading(false); return; }
    // Recovery codes can't mint an aal2 session, so a redeemed code is treated as
    // proof of identity that authorizes an MFA reset: remove the TOTP factor,
    // end the aal1 session, and send the user back to sign in with their
    // password, where they are told to re-enroll 2FA from /lounge/security.
    if (factorId) await supabase.auth.mfa.unenroll({ factorId });
    await supabase.auth.signOut();
    router.push("/login?notice=mfa-reset");
  }

  if (!factorId) {
    return <main className="min-h-screen flex items-center justify-center bg-neutral-50 px-4" />;
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-neutral-50 px-4">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm border p-8">
        <h1 className="text-2xl font-semibold text-center">Two-factor authentication</h1>
        <p className="text-sm text-neutral-500 text-center mt-1 mb-6">
          {useRecovery
            ? "Enter one of your recovery codes. This disables MFA. You must re-enable it after signing in."
            : "Enter the 6-digit code from your authenticator app"}
        </p>
        <form onSubmit={useRecovery ? redeem : verify} className="space-y-3">
          <input
            required
            autoFocus
            inputMode={useRecovery ? "text" : "numeric"}
            placeholder={useRecovery ? "XXXX-XXXX" : "123456"}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="w-full border rounded-lg px-3 py-2.5 text-sm text-center tracking-widest"
          />
          {error && <p className="text-xs text-red-600">{error}</p>}
          <button disabled={loading} className="w-full bg-black text-white rounded-lg py-2.5 text-sm font-medium disabled:opacity-50">
            {loading ? "Verifying..." : useRecovery ? "Use recovery code" : "Verify"}
          </button>
        </form>
        <button
          onClick={() => { setUseRecovery(!useRecovery); setCode(""); setError(""); }}
          className="block w-full text-center text-xs text-neutral-500 mt-5 hover:text-black"
        >
          {useRecovery ? "Use authenticator code instead" : "Use a recovery code instead"}
        </button>
        <p className="text-xs text-center text-neutral-400 mt-3">
          Wrong account? <Link href="/login" className="text-black font-medium">Back to sign in</Link>
        </p>
      </div>
    </main>
  );
}

export default function MfaPage() {
  return (
    <Suspense>
      <MfaForm />
    </Suspense>
  );
}

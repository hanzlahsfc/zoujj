"use client";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { requestPasswordReset } from "./actions";

export default function ForgotPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function sendReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await requestPasswordReset(email);
    if (res.error) {
      setError(res.error);
      setLoading(false);
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-[#faf7f6] px-4">
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm border border-neutral-200 p-8 text-center">
          <div className="flex justify-center mb-6"><Image src="/zoujj-logo.png" alt="Zoujj" width={512} height={512} className="h-12 w-auto" priority /></div>
          <h1 className="text-2xl font-semibold">Check your email</h1>
          <p className="text-sm text-neutral-500 mt-2">If a self-managed account exists for <b>{email}</b>, we sent a password reset link.</p>
          <Link href="/login" className="block mt-6 text-sm font-semibold text-[#8c2440] hover:underline">Back to sign in</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#faf7f6] px-4">
      <div className="w-full max-w-sm animate-[fadeIn_.5s_ease_both]">
        <div className="flex justify-center mb-8"><Image src="/zoujj-logo.png" alt="Zoujj" width={512} height={512} className="h-14 w-auto" priority /></div>
        <h1 className="text-[28px] font-bold tracking-tight text-neutral-900">Reset password</h1>
        <p className="text-sm text-neutral-500 mt-1 mb-6">We&apos;ll email you a reset link</p>
        <form onSubmit={sendReset} className="space-y-3">
          <input type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full bg-white border border-neutral-200 rounded-full px-4 py-3 text-sm outline-none focus:border-[#8c2440] focus:ring-2 focus:ring-[#8c2440]/15 transition placeholder:text-neutral-400" />
          {error && <p className="text-xs text-red-600">{error}</p>}
          <button disabled={loading} className="w-full bg-gradient-to-r from-[#8c2440] to-[#6d1b2e] text-white rounded-full py-3 text-sm font-semibold disabled:opacity-50 active:scale-[.98] transition shadow-md shadow-[#8c2440]/20">{loading ? "Sending..." : "Send reset link"}</button>
        </form>
        <p className="mt-4 text-xs text-neutral-500 text-center">Remembered it? <Link href="/login" className="text-[#8c2440] font-semibold hover:underline">Sign in</Link></p>
      </div>
    </main>
  );
}

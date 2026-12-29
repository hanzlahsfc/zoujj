"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function ReferralRealtime({ userId }: { userId: string }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let ch: ReturnType<typeof supabase.channel> | null = null;
    void (async () => {
      // Ensure the session JWT is attached before subscribing — anonymous
      // subscriptions pass RLS silently and never receive events.
      await supabase.auth.getSession();
      if (cancelled) return;
      ch = supabase
        .channel(`referrals:${userId}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "referrals", filter: `referrer_id=eq.${userId}` }, () => router.refresh())
        .on("postgres_changes", { event: "*", schema: "public", table: "referrals", filter: `referred_id=eq.${userId}` }, () => router.refresh())
        .on("postgres_changes", { event: "*", schema: "public", table: "profiles", filter: `id=eq.${userId}` }, () => router.refresh())
        .subscribe();
    })();
    return () => {
      cancelled = true;
      if (ch) void supabase.removeChannel(ch);
    };
  }, [userId, router]);
  return null;
}

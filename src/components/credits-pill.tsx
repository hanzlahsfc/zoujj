"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function CreditsPill() {
  const [credits, setCredits] = useState<number | null>(null);
  const [selfService, setSelfService] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let ch: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    void (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || cancelled) return;
      const { data } = await supabase
        .from("profiles")
        .select("contact_credits, self_service_paid")
        .eq("id", user.id)
        .single();
      if (!cancelled) {
        setCredits((data?.contact_credits as number) ?? 0);
        setSelfService(!!data?.self_service_paid);
      }
      ch = supabase
        .channel(`credits:${user.id}`)
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${user.id}` },
          (p) => {
            const row = p.new as { contact_credits?: number; self_service_paid?: boolean };
            setCredits(row.contact_credits ?? 0);
            setSelfService(!!row.self_service_paid);
          }
        )
        .subscribe();
    })();
    return () => {
      cancelled = true;
      if (ch) void supabase.removeChannel(ch);
    };
  }, []);

  if (credits === null) return null;
  return (
    <Link
      href="/lounge/packages"
      title={selfService ? "Unlimited self-service contact requests" : "Contact credits: each contact request uses 1"}
      className="inline-flex items-center gap-1.5 rounded-full border border-[#440d10]/15 bg-[#440d10]/5 px-3 py-1.5 text-xs font-semibold text-[#440d10] hover:bg-[#440d10]/10 transition-colors"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-3.5 h-3.5" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 0 1 3 3m3 0a6 6 0 0 1-7.03 5.91c-.56-.1-1.16.03-1.56.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.82c0-.6.24-1.17.66-1.6l6.5-6.5c.4-.4.52-1 .43-1.56A6 6 0 1 1 21.75 8.25Z" />
      </svg>
      {selfService ? "Self-Service" : `${credits} credit${credits === 1 ? "" : "s"}`}
    </Link>
  );
}

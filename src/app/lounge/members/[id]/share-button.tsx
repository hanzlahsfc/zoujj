"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/** Free mutual exchange — connects only when both members opt in; no points used. */
export default function ShareButton({
  other,
  iOffered,
  theyOffered,
}: {
  other: string;
  iOffered: boolean;
  theyOffered: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const supabase = createClient();

  async function offer() {
    setBusy(true);
    setMsg("");
    const { data, error } = await supabase.rpc("offer_contact_share", { p_other: other });
    setBusy(false);
    if (error) {
      const raw = error.message ?? "";
      if (raw.includes("rate limit")) setMsg("Please wait a minute.");
      else if (raw.includes("no contact points")) setMsg("You have no contact points left.");
      else if (raw.includes("BIG_PACKAGE_ADMIN_ONLY")) setMsg("Under your package, the ZOUJJ team manages contact sharing.");
      else if (raw.includes("answer compatibility")) setMsg("Answer your compatibility questions first.");
      else setMsg("Could not share. Please try again.");
      return;
    }
    setMsg(
      data === "connected"
        ? "Connected — details are now visible. / اب رابطہ ہو گیا — تفصیلات نظر آ رہی ہیں۔"
        : "Offer sent. You'll connect for free if they share too. / پیشکش بھیج دی۔ اگر وہ بھی شیئر کریں تو مفت کنیکٹ ہو جائے گا۔"
    );
    router.refresh();
  }

  async function withdraw() {
    setBusy(true);
    await supabase.rpc("withdraw_contact_share", { p_other: other });
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="mt-4 border-t border-neutral-100 pt-4">
      {iOffered ? (
        <button
          type="button"
          disabled={busy}
          onClick={withdraw}
          className="mt-2 text-xs border border-neutral-200 rounded-lg px-3 py-1.5 hover:bg-neutral-50 disabled:opacity-60"
        >
          Withdraw my share offer
        </button>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={offer}
          className="mt-2 text-xs border border-[#440D10]/30 text-[#440D10] rounded-lg px-3 py-1.5 font-medium hover:bg-[#440D10]/5 disabled:opacity-60"
        >
          {theyOffered ? "Share back (free)" : "Offer to share my details (free)"}
        </button>
      )}
      {msg && <p className="mt-2 text-xs text-neutral-600">{msg}</p>}
    </div>
  );
}

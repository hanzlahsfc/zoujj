import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { SIGNED_URL_TTL } from "@/lib/photos";
import { pkr } from "@/lib/payments";
import { PaymentReviewForm } from "../forms";

export const instant = false;

type Row = {
  id: string; user_id: string; member_name: string | null; member_email: string;
  package_label: string; package_type: string; price_pkr: number;
  contact_limit: number | null; validity_days: number | null;
  proof_path: string; member_note: string | null; status: string;
  admin_note: string | null; created_at: string; total: number;
};

const tierName: Record<string, string> = { diy_local: "DIY Local", diy_intl: "DIY Intl", managed: "Managed" };
const statusPill: Record<string, { label: string; cls: string }> = {
  approved: { label: "Approved", cls: "bg-[#440D10]/10 text-[#440D10]" },
  rejected: { label: "Rejected", cls: "bg-neutral-100 text-neutral-500" },
};

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { supabase } = await requireAdmin();
  const { tab = "pending" } = await searchParams;
  const viewing = tab === "pending" ? "pending" : tab;

  const { data } = await supabase.rpc("admin_payments", { p_status: viewing, p_limit: 50 });
  const rows = (data ?? []) as Row[];

  const signed = new Map<string, string>();
  await Promise.all(rows.map(async (r) => {
    const { data: s } = await supabase.storage.from("payment-proofs").createSignedUrl(r.proof_path, SIGNED_URL_TTL);
    if (s?.signedUrl) signed.set(r.id, s.signedUrl);
  }));

  const tabs = [
    { key: "pending", label: "Pending" },
    { key: "approved", label: "Approved" },
    { key: "rejected", label: "Rejected" },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Payments</h1>
        <p className="text-sm text-neutral-500 mt-1">Verify payment proofs, oldest first. Approving credits the member&apos;s contact balance instantly.</p>
      </div>

      <div className="inline-flex items-center gap-1 bg-neutral-100 rounded-full p-1 text-sm">
        {tabs.map((t) => (
          <Link key={t.key} href={`/admin/payments?tab=${t.key}`}
            className={`px-4 py-1.5 rounded-full transition-all ${viewing === t.key ? "bg-white text-neutral-900 shadow-sm font-medium" : "text-neutral-500 hover:text-neutral-800"}`}>
            {t.label}
          </Link>
        ))}
      </div>

      {rows.length === 0 && (
        <div className="bg-white border border-neutral-200 rounded-2xl p-10 text-center text-sm text-neutral-400 shadow-sm">No {viewing} payments.</div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {rows.map((r) => (
          <div key={r.id} className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-sm space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link href={`/admin/users/${r.user_id}`} className="font-semibold text-neutral-900 hover:text-[#440D10] truncate block">
                  {r.member_name ?? "Member"}
                </Link>
                <p className="text-xs text-neutral-400 truncate">{r.member_email}</p>
              </div>
              <p className="text-right shrink-0">
                <span className="block font-bold text-[#440D10]">{pkr(r.price_pkr)}</span>
                <span className="block text-[11px] text-neutral-400">{tierName[r.package_type]} · {r.package_label}</span>
              </p>
            </div>
            <p className="text-xs text-neutral-500">
              {r.contact_limit != null ? `${r.contact_limit} contacts · ` : ""}{r.validity_days ? `${r.validity_days}-day validity · ` : ""}
              {new Date(r.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
            </p>
            {r.member_note && <p className="text-xs text-neutral-600 bg-neutral-50 border border-neutral-200 rounded-lg px-3 py-2">Ref: {r.member_note}</p>}
            <div className="flex items-center gap-3">
              {signed.get(r.id) ? (
                <a href={signed.get(r.id)} target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-1.5 border border-neutral-300 rounded-lg px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.5-3.5a2 2 0 0 0-2.8 0L6 20" /></svg>
                  View proof
                </a>
              ) : <span className="text-xs text-neutral-400">Proof unavailable</span>}
              {r.status !== "pending" && (
                <span className={`ml-auto rounded-full px-2.5 py-1 text-[11px] font-medium ${statusPill[r.status]?.cls}`}>{statusPill[r.status]?.label}</span>
              )}
            </div>
            {r.admin_note && <p className="text-xs text-neutral-500">Note: {r.admin_note}</p>}
            {r.status === "pending" && <PaymentReviewForm txId={r.id} />}
          </div>
        ))}
      </div>
    </div>
  );
}

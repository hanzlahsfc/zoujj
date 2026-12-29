import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { attributeReferral } from "../actions";

export const instant = false;

type S = { id: string; full_name: string | null; email: string; mobile: string | null; referral_code: string; invites: number; unlocks_earned: number; credits_left: number; last_invite: string | null };
type R = { id: string; referrer_id: string; referrer_name: string | null; referred_id: string; referred_name: string | null; referred_email: string; via: string; typed_mobile: string | null; created_at: string };
type U = { id: string; full_name: string | null; email: string; referred_by_mobile: string; created_at: string };

export default async function AdminReferrals() {
  const { supabase } = await requireAdmin();
  const [{ data: s }, { data: r }, { data: u }] = await Promise.all([
    supabase.rpc("admin_referral_summary"), supabase.rpc("admin_referrals"), supabase.rpc("admin_unmatched_referrals"),
  ]);
  const summary = (s ?? []) as S[]; const list = (r ?? []) as R[]; const unmatched = (u ?? []) as U[];
  const th = "p-3 font-medium"; const td = "p-3";
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Referrals</h1>
        <p className="text-sm text-neutral-500 mt-1">Tiers: 3 invites → 1 unlock · 5 → 2 · 10 → 5. {list.length} referrals total.</p>
      </div>

      <section className="bg-white border rounded-2xl overflow-x-auto">
        <h2 className="font-semibold text-sm p-4 pb-0">Top referrers</h2>
        <table className="w-full text-sm mt-2">
          <thead className="text-xs text-neutral-500 text-left border-b"><tr><th className={th}>Member</th><th className={th}>Mobile</th><th className={th}>Code</th><th className={`${th} text-right`}>Invites</th><th className={`${th} text-right`}>Unlocks earned</th><th className={`${th} text-right`}>Credits left</th></tr></thead>
          <tbody className="divide-y">
            {summary.map((m) => (
              <tr key={m.id}><td className={td}><Link href={`/admin/users/${m.id}`} className="hover:underline font-medium">{m.full_name || m.email}</Link></td>
                <td className={`${td} font-mono text-xs`}>{m.mobile ?? "-"}</td><td className={`${td} font-mono text-xs`}>{m.referral_code}</td>
                <td className={`${td} text-right`}>{m.invites}</td><td className={`${td} text-right`}>{m.unlocks_earned}</td><td className={`${td} text-right`}>{m.credits_left}</td></tr>
            ))}
            {summary.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-neutral-400">No referrals yet.</td></tr>}
          </tbody>
        </table>
      </section>

      <section className="bg-white border rounded-2xl overflow-x-auto">
        <h2 className="font-semibold text-sm p-4 pb-0">All referrals</h2>
        <table className="w-full text-sm mt-2">
          <thead className="text-xs text-neutral-500 text-left border-b"><tr><th className={th}>Referrer</th><th className={th}>New member</th><th className={th}>Via</th><th className={th}>Typed mobile</th><th className={th}>Date</th></tr></thead>
          <tbody className="divide-y">
            {list.map((x) => (
              <tr key={x.id}><td className={td}><Link href={`/admin/users/${x.referrer_id}`} className="hover:underline">{x.referrer_name || "-"}</Link></td>
                <td className={td}><Link href={`/admin/users/${x.referred_id}`} className="hover:underline">{x.referred_name || x.referred_email}</Link></td>
                <td className={td}><span className="text-[11px] border rounded-full px-2 py-0.5">{x.via}</span></td>
                <td className={`${td} font-mono text-xs`}>{x.typed_mobile ?? "-"}</td>
                <td className={`${td} text-xs text-neutral-500`}>{new Date(x.created_at).toLocaleDateString("en-PK")}</td></tr>
            ))}
            {list.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-neutral-400">No referrals yet.</td></tr>}
          </tbody>
        </table>
      </section>

      <section className="bg-white border rounded-2xl p-4">
        <h2 className="font-semibold text-sm">Unmatched mobile numbers</h2>
        <p className="text-xs text-neutral-500 mt-1">New members typed a referrer mobile that matched no member (or more than one). Attribute manually by pasting the referrer&apos;s member ID.</p>
        <ul className="divide-y mt-2">
          {unmatched.map((x) => (
            <li key={x.id} className="py-3 flex items-center gap-3 flex-wrap text-sm">
              <Link href={`/admin/users/${x.id}`} className="font-medium hover:underline">{x.full_name || x.email}</Link>
              <span className="font-mono text-xs text-neutral-500">typed {x.referred_by_mobile}</span>
              <form action={attributeReferral} className="ml-auto flex gap-2">
                <input type="hidden" name="referred" value={x.id} />
                <input name="referrer" required pattern="[0-9a-fA-F-]{36}" placeholder="Referrer member ID" className="border rounded-lg px-2 py-1.5 text-xs w-72" />
                <button className="border rounded-lg px-3 py-1.5 text-xs">Attribute</button>
              </form>
            </li>
          ))}
          {unmatched.length === 0 && <li className="py-4 text-sm text-neutral-400">None.</li>}
        </ul>
      </section>
    </div>
  );
}

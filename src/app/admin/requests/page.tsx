import Link from "next/link";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { isBigPackageTier, PACKAGE_TIER_SHORT, type PackageTier } from "@/lib/payments";
import { grantPoints } from "../actions";
import { AdminPairRequestForm, AdminRequestQueueButtons, type CandidateOption } from "../forms";

export const instant = false;

type Row = {
  id: string;
  sender_id: string;
  sender_name: string;
  sender_tier: PackageTier;
  sender_managed: boolean;
  recipient_id: string;
  recipient_name: string;
  recipient_tier: PackageTier;
  recipient_managed: boolean;
  status: "pending" | "pending_admin" | "accepted" | "rejected" | "admin_rejected" | "closed";
  charged_from: "purchase" | "referral" | "admin" | "free" | "opening" | null;
  created_at: string;
  responded_at: string | null;
};

type Usage = {
  id: string;
  full_name: string | null;
  email: string;
  credits_left: number;
  referral_unlocks: number;
  earned: number;
  used: number;
  last_used: string | null;
};

const STATUS_STYLE: Record<Row["status"], string> = {
  pending_admin: "bg-purple-50 text-purple-700 border-purple-200",
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  accepted: "bg-[#440D10]/10 text-[#440D10] border-[#440D10]/20",
  rejected: "bg-neutral-100 text-neutral-500 border-neutral-200",
  admin_rejected: "bg-red-50 text-red-700 border-red-200",
  closed: "bg-neutral-100 text-neutral-600 border-neutral-300",
};

const STATUS_LABEL: Record<Row["status"], string> = {
  pending_admin: "Awaiting Admin",
  pending: "Pending",
  accepted: "Connected",
  rejected: "Rejected",
  admin_rejected: "Admin Rejected",
  closed: "Closed",
};

const CHARGED_LABEL: Record<NonNullable<Row["charged_from"]>, string> = {
  purchase: "Package / grant",
  referral: "Referral",
  admin: "Admin",
  free: "Free",
  opening: "Opening",
};

const VALID_STATUSES = ["pending_admin", "pending", "accepted", "rejected", "admin_rejected", "closed"] as const;
const TABS = [
  ["", "All"],
  ["pending_admin", "Admin Queue"],
  ["pending", "Pending"],
  ["accepted", "Accepted"],
  ["rejected", "Rejected"],
  ["admin_rejected", "Admin Rejected"],
  ["closed", "Closed"],
] as const;

export default async function AdminRequests({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await connection();
  const { status } = await searchParams;
  const filterStatus = VALID_STATUSES.includes(status as (typeof VALID_STATUSES)[number]) ? status : null;

  const { supabase } = await requireAdmin();
  const [{ data, error }, { data: usersData }, { data: usageData }] = await Promise.all([
    supabase.rpc("admin_list_requests", {
      p_user: null,
      p_status: filterStatus,
    }),
    supabase.rpc("admin_users", {
      p_search: null,
      p_status: "complete",
      p_limit: 100,
      p_offset: 0,
    }),
    supabase.rpc("admin_point_usage", { p_limit: 200 }),
  ]);
  if (error) throw new Error(`Failed to load requests: ${error.message}`);
  const rows = (data ?? []) as Row[];
  const usage = (usageData ?? []) as Usage[];

  const completeMembers = ((usersData ?? []) as Array<{
    id: string;
    full_name: string | null;
    email: string;
    gender: string | null;
    city: string | null;
    role: string;
    status: string;
    package_tier: PackageTier;
    is_admin_managed: boolean;
  }>)
    .filter((u) => u.role === "member" && u.status === "active")
    .map((u) => ({
      id: u.id,
      full_name: u.full_name,
      email: u.email,
      gender: u.gender,
      city: u.city,
      package_tier: u.package_tier ?? "free",
      is_admin_managed: Boolean(u.is_admin_managed),
    })) satisfies CandidateOption[];

  const managedOrBigSenders = completeMembers.filter(
    (u) => isBigPackageTier(u.package_tier) || u.is_admin_managed
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-semibold">Contact requests &amp; points</h1>
          <p className="text-xs text-neutral-500 mt-0.5">
            Requests to 25k/50k/100k members wait in <strong>Admin Queue</strong> until approved. DIY sends spend 1 point (kept on reject).
          </p>
        </div>
        <nav className="flex flex-wrap gap-1 text-xs sm:text-sm bg-neutral-100 rounded-full p-1">
          {TABS.map(([v, label]) => (
            <Link
              key={v}
              href={v ? `/admin/requests?status=${v}` : "/admin/requests"}
              className={`px-3 py-1.5 rounded-full ${
                (status ?? "") === v ? "bg-white shadow-sm font-medium text-neutral-900" : "text-neutral-500 hover:text-neutral-800"
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>

      <section className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-sm space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Send Request on Behalf of Big-Package / Managed Member</h2>
          <p className="text-xs text-neutral-500">
            Cross-tier requests are strictly blocked. Admin-created requests are free (no point spend).
          </p>
        </div>
        <AdminPairRequestForm senders={managedOrBigSenders} allMembers={completeMembers} />
      </section>

      <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm overflow-x-auto">
        <table className="w-full text-sm min-w-[860px]">
          <thead>
            <tr className="text-left text-xs text-neutral-400 border-b border-neutral-100">
              <th className="p-3 font-medium">From</th>
              <th className="p-3 font-medium">To</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">Paid with</th>
              <th className="p-3 font-medium">Sent</th>
              <th className="p-3 font-medium">Decided</th>
              <th className="p-3 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-neutral-50 last:border-0 hover:bg-neutral-50/60">
                <td className="p-3">
                  <Link href={`/admin/users/${r.sender_id}`} className="font-medium text-[#440D10] hover:underline">
                    {r.sender_name || "Unnamed"}
                  </Link>
                  <div className="flex items-center gap-1 mt-0.5">
                    <span className="text-[10px] text-neutral-500">{PACKAGE_TIER_SHORT[r.sender_tier ?? "free"]}</span>
                    {r.sender_managed && (
                      <span className="text-[10px] font-semibold bg-purple-50 text-purple-700 rounded px-1.5">Managed</span>
                    )}
                  </div>
                </td>
                <td className="p-3">
                  <Link href={`/admin/users/${r.recipient_id}`} className="font-medium text-[#440D10] hover:underline">
                    {r.recipient_name || "Unnamed"}
                  </Link>
                  <div className="flex items-center gap-1 mt-0.5">
                    <span className="text-[10px] text-neutral-500">{PACKAGE_TIER_SHORT[r.recipient_tier ?? "free"]}</span>
                    {r.recipient_managed && (
                      <span className="text-[10px] font-semibold bg-purple-50 text-purple-700 rounded px-1.5">Managed</span>
                    )}
                  </div>
                </td>
                <td className="p-3">
                  <span className={`text-xs font-medium border rounded-full px-2.5 py-1 ${STATUS_STYLE[r.status]}`}>
                    {STATUS_LABEL[r.status]}
                  </span>
                </td>
                <td className="p-3 text-xs text-neutral-600">
                  {r.charged_from ? CHARGED_LABEL[r.charged_from] : "—"}
                </td>
                <td className="p-3 text-neutral-500 whitespace-nowrap">{new Date(r.created_at).toLocaleString("en-PK")}</td>
                <td className="p-3 text-neutral-500 whitespace-nowrap">
                  {r.responded_at ? new Date(r.responded_at).toLocaleString("en-PK") : "-"}
                </td>
                <td className="p-3 text-right">
                  {r.status === "pending_admin" ? (
                    <AdminRequestQueueButtons requestId={r.id} />
                  ) : (
                    <span className="text-xs text-neutral-300">-</span>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="p-6 text-center text-neutral-400">
                  No requests.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <section className="bg-white border border-neutral-200 rounded-2xl shadow-sm overflow-x-auto">
        <div className="p-4 pb-0">
          <h2 className="text-sm font-semibold">Point usage</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Live balance, lifetime referral unlocks, and ledger-backed earned / used totals.
          </p>
        </div>
        <table className="w-full text-sm mt-2 min-w-[720px]">
          <thead>
            <tr className="text-left text-xs text-neutral-400 border-b border-neutral-100">
              <th className="p-3 font-medium">Member</th>
              <th className="p-3 font-medium text-right">Earned</th>
              <th className="p-3 font-medium text-right">Used</th>
              <th className="p-3 font-medium text-right">Left</th>
              <th className="p-3 font-medium text-right">Referral unlocks</th>
              <th className="p-3 font-medium">Grant</th>
            </tr>
          </thead>
          <tbody>
            {usage.map((x) => (
              <tr key={x.id} className="border-b border-neutral-50 last:border-0">
                <td className="p-3">
                  <Link href={`/admin/users/${x.id}`} className="font-medium text-[#440D10] hover:underline">
                    {x.full_name || x.email}
                  </Link>
                  <p className="text-xs text-neutral-500">{x.email}</p>
                </td>
                <td className="p-3 text-right">{x.earned}</td>
                <td className="p-3 text-right">{x.used}</td>
                <td className="p-3 text-right font-semibold text-[#440D10]">{x.credits_left}</td>
                <td className="p-3 text-right">{x.referral_unlocks}</td>
                <td className="p-3">
                  <form action={grantPoints} className="flex flex-wrap gap-1 items-center">
                    <input type="hidden" name="user" value={x.id} />
                    <input
                      type="number"
                      name="points"
                      min={1}
                      max={100}
                      defaultValue={1}
                      className="w-14 border border-neutral-200 rounded-lg px-2 py-1 text-xs"
                    />
                    <input
                      name="note"
                      placeholder="Reason"
                      className="w-28 border border-neutral-200 rounded-lg px-2 py-1 text-xs"
                    />
                    <button type="submit" className="border border-neutral-200 rounded-lg px-2 py-1 text-xs hover:bg-neutral-50">
                      Grant
                    </button>
                  </form>
                </td>
              </tr>
            ))}
            {usage.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-neutral-400">
                  No point activity yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}

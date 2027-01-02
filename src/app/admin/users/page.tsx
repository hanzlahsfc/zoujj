import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { PACKAGE_TIER_SHORT, type PackageTier } from "@/lib/payments";
import { MARRIAGE_TIMELINES } from "@/lib/options";

export const instant = false;
const PAGE = 25;

type U = {
  id: string;
  email: string;
  full_name: string | null;
  city: string | null;
  gender: string | null;
  role: string;
  status: string;
  is_complete: boolean;
  photos: number;
  created_at: string;
  total: number;
  package_tier: PackageTier;
  is_admin_managed: boolean;
  is_profile_locked: boolean;
  created_by_staff_code: string | null;
  created_by_display_name: string | null;
};

export default async function AdminUsers({ searchParams }: PageProps<"/admin/users">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const status = typeof sp.status === "string" ? sp.status : "";
  const timeline = typeof sp.timeline === "string" ? sp.timeline : "";
  const page = Math.max(0, Number(sp.page) || 0);
  const { supabase } = await requireAdmin();
  const { data } = await supabase.rpc("admin_users", {
    p_search: q || null,
    p_status: status || null,
    p_limit: PAGE,
    p_offset: page * PAGE,
    p_timeline: timeline || null,
  });
  const rows = (data ?? []) as U[];
  const total = rows[0]?.total ?? 0;
  // Typing a full profile code (e.g. LHR-F27-1-13593) opens that profile
  // directly so staff can edit it without an extra tap on the result row.
  if (rows.length === 1 && /^[a-z]{2,6}-[fm]\d{1,3}-\d-\d{5}$/i.test(q)) {
    redirect(`/admin/users/${rows[0].id}`);
  }
  const link = (p: number) => `/admin/users?${new URLSearchParams({ ...(q && { q }), ...(status && { status }), ...(timeline && { timeline }), page: String(p) })}`;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-xl font-semibold">
          Members <span className="text-neutral-400 font-normal text-base">({total})</span>
        </h1>
        <Link
          href="/admin/users/new"
          className="inline-flex min-h-10 items-center rounded-lg bg-[#440D10] hover:bg-[#5a1419] px-4 text-xs font-semibold text-white transition-colors"
        >
          + Create Managed Profile
        </Link>
      </div>

      <form className="flex gap-2 flex-wrap">
        <input
          name="q"
          defaultValue={q}
          type="search"
          enterKeyHint="search"
          placeholder="Search profile code (e.g. LHR-F27-1-13593), name, email, mobile or city"
          className="flex-1 min-w-48 border border-neutral-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#440D10]/30 focus:border-[#440D10]/50"
        />
        <select
          name="status"
          defaultValue={status}
          className="border border-neutral-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#440D10]/30"
        >
          <option value="">All</option>
          <option value="managed">Admin-Managed</option>
          <option value="big_package">Big Packages (25k–100k)</option>
          <option value="complete">Complete</option>
          <option value="incomplete">Incomplete</option>
          <option value="suspended">Suspended</option>
          <option value="admin">Admins</option>
        </select>
        <select
          name="timeline"
          defaultValue={timeline}
          className="border border-neutral-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#440D10]/30"
        >
          <option value="">Any timeline</option>
          {MARRIAGE_TIMELINES.filter((t) => t !== "Others").map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
          <option value="custom">Others (custom)</option>
          <option value="unset">Not set</option>
        </select>
        <button className="bg-[#440D10] hover:bg-[#5a1419] active:scale-[0.97] transition-all text-white rounded-lg px-4 py-2 text-sm font-semibold">
          Search
        </button>
      </form>

      <div className="bg-white border border-neutral-200 rounded-2xl overflow-x-auto shadow-sm">
        <table className="w-full text-sm">
          <thead className="text-xs text-neutral-500 text-left border-b border-neutral-100">
            <tr>
              <th className="p-3">Member</th>
              <th className="p-3">Package Tier</th>
              <th className="p-3">Created by</th>
              <th className="p-3">City</th>
              <th className="p-3">Gender</th>
              <th className="p-3">Profile</th>
              <th className="p-3">Status</th>
              <th className="p-3">Joined</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {rows.map((u) => (
              <tr key={u.id} className="hover:bg-neutral-50">
                <td className="p-3">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Link href={`/admin/users/${u.id}`} className="font-medium text-[#440D10] hover:underline">
                      {u.full_name || "-"}
                    </Link>
                    {u.is_admin_managed && (
                      <span className="text-[10px] font-semibold bg-[#440D10]/10 text-[#440D10] rounded-full px-2 py-0.5">
                        Managed
                      </span>
                    )}
                    {!u.is_admin_managed && u.is_profile_locked && (
                      <span className="text-[10px] font-medium bg-neutral-100 text-neutral-600 rounded-full px-2 py-0.5">
                        Locked
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-neutral-500">
                    {u.email}
                    {u.role === "admin" && " · admin"}
                  </p>
                </td>
                <td className="p-3">
                  <span
                    className={`text-[11px] font-medium rounded-full px-2.5 py-0.5 border ${
                      u.package_tier && u.package_tier !== "free"
                        ? "bg-[#440D10]/10 text-[#440D10] border-[#440D10]/20"
                        : "text-neutral-500 border-neutral-200"
                    }`}
                  >
                    {PACKAGE_TIER_SHORT[u.package_tier ?? "free"]}
                  </span>
                </td>
                <td className="p-3 text-xs text-neutral-600">
                  {u.is_admin_managed && u.created_by_staff_code ? (
                    <div>
                      <p className="font-mono font-semibold text-[#440D10]">{u.created_by_staff_code}</p>
                      <p className="text-neutral-500">{u.created_by_display_name || "—"}</p>
                    </div>
                  ) : (
                    <span className="text-neutral-400">—</span>
                  )}
                </td>
                <td className="p-3 text-neutral-600">{u.city ?? "-"}</td>
                <td className="p-3 text-neutral-600">
                  {u.gender === "female" ? "Female" : u.gender === "male" ? "Male" : "-"}
                </td>
                <td className="p-3 text-xs">
                  {u.is_complete ? "complete" : "incomplete"} · {u.photos} photo{u.photos === 1 ? "" : "s"}
                </td>
                <td className="p-3">
                  <span
                    className={`text-[11px] rounded-full px-2 py-0.5 border ${
                      u.status === "suspended"
                        ? "bg-red-50 text-red-700 border-red-200"
                        : "text-neutral-500 border-neutral-200"
                    }`}
                  >
                    {u.status}
                  </span>
                </td>
                <td className="p-3 text-xs text-neutral-500">{new Date(u.created_at).toLocaleDateString("en-PK")}</td>
                <td className="p-3 text-right">
                  <Link href={`/admin/users/${u.id}`} className="text-[#440D10] font-medium hover:underline">
                    View ›
                  </Link>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="p-8 text-center text-neutral-400">
                  No members found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex justify-between text-sm">
        {page > 0 ? <Link href={link(page - 1)} className="border border-neutral-200 rounded-lg px-3 py-1.5 bg-white">← Prev</Link> : <span />}
        {(page + 1) * PAGE < total && <Link href={link(page + 1)} className="border border-neutral-200 rounded-lg px-3 py-1.5 bg-white">Next →</Link>}
      </div>
    </div>
  );
}

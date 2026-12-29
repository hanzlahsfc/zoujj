import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { loadAdminReport, profileName } from "@/lib/admin-report";
import { ageFrom, displayMarital } from "@/lib/options";
import { PACKAGE_TIER_SHORT, type PackageTier } from "@/lib/payments";

export const instant = false;

const tierLabel = (tier: string | null | undefined) =>
  PACKAGE_TIER_SHORT[(tier as PackageTier) ?? "free"] ?? tier ?? "Free";

const STATUS_LABEL: Record<string, string> = {
  pending_admin: "Awaiting Admin",
  pending: "Pending",
  accepted: "Connected",
  rejected: "Rejected",
  admin_rejected: "Admin Rejected",
  closed: "Closed",
};

export default async function AdminReportsPage() {
  const { supabase } = await requireAdmin();
  const report = await loadAdminReport(supabase);
  const s = report.summary;
  const matchPreview = report.matches.slice(0, 60);
  const pendingPreview = report.requests
    .filter((r) => r.status === "pending" || r.status === "pending_admin")
    .slice(0, 40);
  const latestRequests = report.requests.slice(0, 30);

  const cards: [string, string | number, string?][] = [
    ["Total profiles", s.total],
    ["Male / Female", `${s.male} / ${s.female}`],
    ["First Marriage", s.firstMarriage],
    ["Second Marriage", s.secondMarriage],
    ["Complete profiles", s.complete],
    ["Active profiles", s.active],
    ["Contact requests", s.requestsTotal],
    ["Pending requests", s.requestsPending + s.requestsPendingAdmin],
    ["Connected", s.requestsAccepted],
    ["Possible matches", s.possibleMatches],
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold">Reports &amp; export</h1>
          <p className="text-sm text-neutral-500 mt-1 max-w-2xl">
            Profiles, marital status split, contact requests sent/received/pending, and possible matches based on the app&apos;s
            contact rules (opposite gender, same package tier, same group, no request yet). Download everything as one Excel
            workbook or individual CSV files.
          </p>
        </div>
        <span className="text-xs text-neutral-400 whitespace-nowrap">
          Generated {new Date(report.generatedAt).toLocaleString("en-PK")}
        </span>
      </div>

      <section className="bg-white border border-neutral-200 rounded-2xl p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/admin/reports/export?type=excel"
            className="inline-flex min-h-10 items-center rounded-lg bg-[#440D10] hover:bg-[#5a1419] px-4 text-xs font-semibold text-white transition-colors"
          >
            Download Excel workbook (.xls)
          </a>
          <a href="/admin/reports/export?type=profiles" className="inline-flex min-h-10 items-center rounded-lg border border-neutral-200 bg-white px-3.5 text-xs font-semibold text-[#440D10] hover:bg-neutral-50">
            Profiles CSV
          </a>
          <a href="/admin/reports/export?type=requests" className="inline-flex min-h-10 items-center rounded-lg border border-neutral-200 bg-white px-3.5 text-xs font-semibold text-[#440D10] hover:bg-neutral-50">
            Requests CSV
          </a>
          <a href="/admin/reports/export?type=matches" className="inline-flex min-h-10 items-center rounded-lg border border-neutral-200 bg-white px-3.5 text-xs font-semibold text-[#440D10] hover:bg-neutral-50">
            Possible matches CSV
          </a>
          <a href="/admin/reports/export?type=summary" className="inline-flex min-h-10 items-center rounded-lg border border-neutral-200 bg-white px-3.5 text-xs font-semibold text-[#440D10] hover:bg-neutral-50">
            Summary CSV
          </a>
        </div>
        <p className="mt-2 text-xs text-neutral-500">
          Excel workbook has 4 sheets: Summary, Profiles, Contact Requests and Possible Matches. CSV files open in Excel (UTF-8 BOM).
        </p>
      </section>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {cards.map(([label, value]) => (
          <div key={label} className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-4">
            <p className="text-2xl font-semibold text-neutral-900">{value}</p>
            <p className="text-xs text-neutral-500 mt-1">{label}</p>
          </div>
        ))}
      </div>

      <section className="bg-white border border-neutral-200 rounded-2xl p-4 shadow-sm">
        <div className="flex items-baseline justify-between gap-2 flex-wrap">
          <div>
            <h2 className="text-sm font-semibold">Tier breakdown</h2>
            <p className="text-xs text-neutral-500 mt-0.5">Profiles per package tier.</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {Object.entries(s.byTier).map(([tier, n]) => (
            <span key={tier} className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs text-neutral-700">
              {tierLabel(tier)} <b className="text-[#440D10]">{n}</b>
            </span>
          ))}
          {Object.keys(s.byTier).length === 0 && <span className="text-xs text-neutral-400">No profiles yet.</span>}
        </div>
      </section>

      <section className="bg-white border border-neutral-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 pb-0">
          <h2 className="text-sm font-semibold">Possible matches</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            {s.possibleMatches} possible pair{s.possibleMatches === 1 ? "" : "s"}
            {s.possibleMatches > matchPreview.length ? ` (showing first ${matchPreview.length})` : ""}. Rule: opposite gender,
            same package tier, same group, complete + active, visibility allowed and no contact request yet.
          </p>
        </div>
        <div className="overflow-x-auto mt-3">
          <table className="w-full text-sm min-w-[760px]">
            <thead>
              <tr className="text-left text-xs text-neutral-400 border-b border-neutral-100">
                <th className="p-3 font-medium">Male</th>
                <th className="p-3 font-medium">Age</th>
                <th className="p-3 font-medium">Marital</th>
                <th className="p-3 font-medium">City</th>
                <th className="p-3 font-medium">Female</th>
                <th className="p-3 font-medium">Age</th>
                <th className="p-3 font-medium">Marital</th>
                <th className="p-3 font-medium">City</th>
                <th className="p-3 font-medium">Tier</th>
              </tr>
            </thead>
            <tbody>
              {matchPreview.map(({ male, female }) => (
                <tr key={`${male.id}-${female.id}`} className="border-b border-neutral-50 last:border-0 hover:bg-neutral-50/60">
                  <td className="p-3 font-medium">
                    <Link href={`/admin/users/${male.id}`} className="text-[#440D10] hover:underline">{profileName(male)}</Link>
                  </td>
                  <td className="p-3 text-neutral-600">{ageFrom(male.date_of_birth) ?? "-"}</td>
                  <td className="p-3 text-neutral-600">{displayMarital(male.marital_status) || "-"}</td>
                  <td className="p-3 text-neutral-600">{[male.area, male.current_city_abroad || male.city].filter(Boolean).join(", ") || "-"}</td>
                  <td className="p-3 font-medium">
                    <Link href={`/admin/users/${female.id}`} className="text-[#440D10] hover:underline">{profileName(female)}</Link>
                  </td>
                  <td className="p-3 text-neutral-600">{ageFrom(female.date_of_birth) ?? "-"}</td>
                  <td className="p-3 text-neutral-600">{displayMarital(female.marital_status) || "-"}</td>
                  <td className="p-3 text-neutral-600">{[female.area, female.current_city_abroad || female.city].filter(Boolean).join(", ") || "-"}</td>
                  <td className="p-3 text-neutral-600">{tierLabel(male.package_tier)}</td>
                </tr>
              ))}
              {matchPreview.length === 0 && (
                <tr>
                  <td colSpan={9} className="p-6 text-center text-neutral-400">No possible matches under the current rules.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid lg:grid-cols-2 gap-6">
        <section className="bg-white border border-neutral-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="p-4 pb-0">
            <h2 className="text-sm font-semibold">Pending requests</h2>
            <p className="text-xs text-neutral-500 mt-0.5">Profiles sent but not yet accepted ({pendingPreview.length} shown).</p>
          </div>
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-sm min-w-[420px]">
              <thead>
                <tr className="text-left text-xs text-neutral-400 border-b border-neutral-100">
                  <th className="p-3 font-medium">From</th>
                  <th className="p-3 font-medium">To</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Sent</th>
                </tr>
              </thead>
              <tbody>
                {pendingPreview.map((r) => (
                  <tr key={r.id} className="border-b border-neutral-50 last:border-0">
                    <td className="p-3">{r.sender_name || "Unnamed"}</td>
                    <td className="p-3">{r.recipient_name || "Unnamed"}</td>
                    <td className="p-3 text-xs text-neutral-600">{STATUS_LABEL[r.status] ?? r.status}</td>
                    <td className="p-3 text-xs text-neutral-500 whitespace-nowrap">{new Date(r.created_at).toLocaleDateString("en-PK")}</td>
                  </tr>
                ))}
                {pendingPreview.length === 0 && (
                  <tr><td colSpan={4} className="p-6 text-center text-neutral-400">No pending requests.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white border border-neutral-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="p-4 pb-0">
            <h2 className="text-sm font-semibold">Latest contact requests</h2>
            <p className="text-xs text-neutral-500 mt-0.5">All statuses are included in the Excel/CSV export.</p>
          </div>
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-sm min-w-[420px]">
              <thead>
                <tr className="text-left text-xs text-neutral-400 border-b border-neutral-100">
                  <th className="p-3 font-medium">From</th>
                  <th className="p-3 font-medium">To</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Sent</th>
                </tr>
              </thead>
              <tbody>
                {latestRequests.map((r) => (
                  <tr key={r.id} className="border-b border-neutral-50 last:border-0">
                    <td className="p-3">{r.sender_name || "Unnamed"}</td>
                    <td className="p-3">{r.recipient_name || "Unnamed"}</td>
                    <td className="p-3 text-xs text-neutral-600">{STATUS_LABEL[r.status] ?? r.status}</td>
                    <td className="p-3 text-xs text-neutral-500 whitespace-nowrap">{new Date(r.created_at).toLocaleDateString("en-PK")}</td>
                  </tr>
                ))}
                {latestRequests.length === 0 && (
                  <tr><td colSpan={4} className="p-6 text-center text-neutral-400">No contact requests yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

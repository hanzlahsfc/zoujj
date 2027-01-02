import Link from "next/link";
import Photo from "@/components/photo";
import { requireAdmin } from "@/lib/admin";
import { signVariant } from "@/lib/photos";
import { PACKAGE_TIER_SHORT, type PackageTier } from "@/lib/payments";

export const instant = false;

type Signup = {
  id: string;
  full_name: string | null;
  email: string;
  city: string | null;
  is_complete: boolean;
  status: string;
  created_at: string;
  photo: string | null;
  package_tier?: PackageTier;
  is_admin_managed?: boolean;
};

type Activity = {
  id: number;
  event_type: string;
  target_id: string | null;
  created_at: string;
  actor: string | null;
  target: string | null;
};

type ManagedAlert = {
  id: number;
  event_type: string;
  user_id: string | null;
  target_id: string | null;
  meta: Record<string, unknown> | null;
  created_at: string;
  actor: string | null;
  target: string | null;
};

type Metrics = Record<string, number> & {
  signups_by_day: { day: string; n: number }[];
  recent_signups: Signup[];
  recent_admin: Activity[];
  managed_alerts: ManagedAlert[];
};

const ACTIONS: Record<string, string> = {
  "admin.suspend": "suspended",
  "admin.reinstate": "reinstated",
  "admin.edit_profile": "edited",
  "admin.delete_user": "deleted",
  "admin.photo_approve": "approved a photo of",
  "admin.photo_reject": "removed a photo of",
  "admin.set_tier_flags": "updated tier/flags for",
  "admin.create_request": "sent a request for",
  "admin.request_approve": "approved a queued request to",
  "admin.request_reject": "rejected a queued request to",
  "admin.shortlist_add": "shortlisted a profile for",
  "admin.shortlist_remove": "updated shortlist for",
  "admin.create_managed_user": "created managed profile",
  "admin.rotate_managed_password": "updated presentation login for",
};

const ALERT_LABELS: Record<string, string> = {
  "managed_account.login": "Managed account presentation login",
  "managed_account.request_alert": "Managed client request alert",
  "managed_account.email_suppressed": "Outbound auth email suppressed (managed client)",
  "contact_request.pending_admin": "Big-package request awaiting admin approval",
};

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const fmtDay = (d: string) => new Date(d.slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function Card({ label, value, href, sub }: { label: string; value: number | string; href?: string; sub?: string }) {
  const body = (
    <>
      <p className="text-2xl font-semibold text-neutral-900">{value}</p>
      <p className="text-xs text-neutral-500 mt-1">{label}{sub && <span className="text-neutral-400"> · {sub}</span>}</p>
    </>
  );
  const cls = "bg-white border border-neutral-200 rounded-2xl shadow-sm p-4";
  return href
    ? <Link href={href} className={`${cls} hover:shadow-md hover:border-[#440D10]/30 transition-colors`}>{body}</Link>
    : <div className={cls}>{body}</div>;
}

export default async function AdminHome() {
  const { supabase } = await requireAdmin();
  const [{ data }, { count: pendingPayments }] = await Promise.all([
    supabase.rpc("admin_metrics"),
    supabase.from("payment_transactions").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  const m = (data ?? {}) as Metrics;
  const n = (k: string) => m[k] ?? 0;
  const days = m.signups_by_day ?? [];
  const max = Math.max(1, ...days.map((d) => d.n));
  const total14 = days.reduce((s, d) => s + d.n, 0);
  const signups = m.recent_signups ?? [];
  const activity = m.recent_admin ?? [];
  const managedAlerts = m.managed_alerts ?? [];
  const signed = await signVariant(supabase, signups.flatMap((s) => (s.photo ? [s.photo] : [])), "thumb");

  const attention = [
    n("requests_pending_admin") > 0 && {
      text: `${n("requests_pending_admin")} big-package request${n("requests_pending_admin") === 1 ? "" : "s"} awaiting approval`,
      href: "/admin/requests?status=pending_admin",
    },
    n("photos_pending") > 0 && { text: `${n("photos_pending")} photo${n("photos_pending") === 1 ? "" : "s"} waiting for review`, href: "/admin/photos" },
    (pendingPayments ?? 0) > 0 && { text: `${pendingPayments} payment${pendingPayments === 1 ? "" : "s"} waiting for review`, href: "/admin/payments" },
    n("suspended") > 0 && { text: `${n("suspended")} member${n("suspended") === 1 ? "" : "s"} suspended`, href: "/admin/users?status=suspended" },
  ].filter(Boolean) as { text: string; href: string }[];

  const groups: [string, { label: string; value: number | string; href?: string; sub?: string }[]][] = [
    ["Members", [
      { label: "Total members", value: n("members"), href: "/admin/users" },
      { label: "Complete profiles", value: n("complete"), href: "/admin/users?status=complete" },
      { label: "Managed profiles", value: n("managed_members"), href: "/admin/users?status=managed" },
      { label: "Big packages", value: n("big_package_members"), href: "/admin/users?status=big_package", sub: "25k–100k" },
    ]],
    ["Growth", [
      { label: "Signups today", value: n("signups_today"), href: "/admin/users" },
      { label: "Signups", value: n("signups_7d"), href: "/admin/users", sub: "7 days" },
      { label: "Signups", value: n("signups_30d"), href: "/admin/users", sub: "30 days" },
      { label: "Male / Female", value: `${n("male")} / ${n("female")}`, href: "/admin/users" },
    ]],
    ["Activity", [
      { label: "Contact requests", value: n("requests_total"), href: "/admin/requests", sub: `${n("requests_pending")} pending` },
      { label: "Admin queue", value: n("requests_pending_admin"), href: "/admin/requests?status=pending_admin", sub: "pending_admin" },
      { label: "Acceptance rate", value: `${pct(n("requests_accepted"), n("requests_total"))}%`, href: "/admin/requests", sub: `${n("requests_accepted")} accepted` },
      { label: "Blocks", value: n("blocks"), href: "/admin/users" },
    ]],
    ["Moderation", [
      { label: "Photos to review", value: n("photos_pending"), href: "/admin/photos" },
      { label: "Incomplete", value: n("incomplete"), href: "/admin/users?status=incomplete" },
      { label: "Suspended", value: n("suspended"), href: "/admin/users?status=suspended" },
    ]],
  ];

  const funnel: [string, number][] = [
    ["Signed up", n("members")], ["Profile complete", n("complete")],
    ["Approved photo", n("with_photo")], ["Got a request", n("with_request")],
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-xl font-semibold">Admin overview</h1>
        <div className="flex items-center gap-2 flex-wrap">
          <Link
            href="/admin/reports"
            className="inline-flex min-h-10 items-center rounded-lg border border-[#440D10]/30 bg-white hover:bg-[#440D10]/5 px-4 text-xs font-semibold text-[#440D10] transition-colors"
          >
            Reports &amp; Export
          </Link>
          <Link
            href="/admin/users/new"
            className="inline-flex min-h-10 items-center rounded-lg bg-[#440D10] hover:bg-[#5a1419] px-4 text-xs font-semibold text-white transition-colors"
          >
            + Create Managed Profile
          </Link>
        </div>
      </div>

      <form action="/admin/users" method="get" className="bg-white border border-neutral-200 rounded-2xl p-4 shadow-sm">
        <label htmlFor="admin-member-search" className="block text-sm font-semibold mb-2">
          Search profiles
        </label>
        <div className="flex gap-2">
          <input
            id="admin-member-search"
            name="q"
            type="search"
            enterKeyHint="search"
            required
            placeholder="Profile code (e.g. LHR-F27-1-13593), name, email, mobile or city"
            className="flex-1 min-w-0 border border-neutral-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#440D10]/30 focus:border-[#440D10]/50"
          />
          <button className="bg-[#440D10] hover:bg-[#5a1419] active:scale-[0.97] transition-all text-white rounded-lg px-4 py-2 text-sm font-semibold">
            Search
          </button>
        </div>
        <p className="text-xs text-neutral-500 mt-2">
          Enter a full profile code to open that profile directly.
        </p>
      </form>

      {attention.length === 0 ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">All clear - nothing needs your attention.</div>
      ) : (
        <div className="rounded-2xl border border-[#440D10]/20 bg-[#440D10]/5 px-4 py-3 flex flex-wrap items-center gap-x-5 gap-y-2">
          <span className="text-sm font-semibold text-[#440D10]">Needs attention</span>
          {attention.map((a) => (
            <Link key={a.href} href={a.href} className="text-sm text-[#440D10] underline-offset-2 hover:underline">{a.text} ›</Link>
          ))}
        </div>
      )}

      {/* Admin-only Notification Center for Managed Accounts & Big-Package Queue */}
      <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm">
        <div className="flex items-baseline justify-between gap-3 flex-wrap mb-3">
          <div>
            <h2 className="font-semibold text-sm">Managed Client &amp; Queue Alerts (Admin-Only)</h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Login alerts, request alerts, and suppressed emails for executive / home-visit clients route strictly here — never to client phone or email.
            </p>
          </div>
          <Link href="/admin/events?type=managed_account." className="text-xs text-[#440D10] hover:underline">
            All managed alerts ›
          </Link>
        </div>
        {managedAlerts.length === 0 ? (
          <p className="text-sm text-neutral-400">No managed client or big-package queue alerts yet.</p>
        ) : (
          <ul className="divide-y divide-neutral-100 text-sm">
            {managedAlerts.map((al) => (
              <li key={al.id} className="py-2.5 flex items-center justify-between gap-3 flex-wrap">
                <div className="min-w-0">
                  <span className="font-medium text-neutral-900">
                    {ALERT_LABELS[al.event_type] ?? al.event_type}
                  </span>
                  {al.target_id && (
                    <>
                      {" · "}
                      <Link href={`/admin/users/${al.target_id}`} className="font-medium text-[#440D10] hover:underline">
                        {al.target || al.target_id.slice(0, 8)}
                      </Link>
                    </>
                  )}
                  {al.actor && al.actor !== al.target && (
                    <span className="text-xs text-neutral-500"> (by {al.actor})</span>
                  )}
                </div>
                <span className="text-xs text-neutral-400 shrink-0">{ago(al.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid lg:grid-cols-2 gap-x-6 gap-y-5">
        {groups.map(([title, cards]) => (
          <section key={title}>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-400 mb-2">{title}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-3">
              {cards.map((c) => <Card key={c.label + (c.sub ?? "")} {...c} />)}
            </div>
          </section>
        ))}
      </div>

      <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm">
        <div className="flex items-baseline justify-between">
          <h2 className="font-semibold text-sm">Signups · last 14 days</h2>
          <span className="text-xs text-neutral-500">{total14} total</span>
        </div>
        <div className="mt-4 flex items-end gap-1.5 h-40">
          {days.map((d) => (
            <div key={d.day} className="flex-1 h-full flex flex-col items-center gap-1 min-w-0" title={`${fmtDay(d.day)}: ${d.n}`}>
              <span className="text-[10px] font-medium text-neutral-600 h-3">{d.n > 0 ? d.n : ""}</span>
              <div className="w-full flex-1 flex items-end">
                <div className={`w-full rounded-t ${d.n > 0 ? "bg-gradient-to-t from-[#440D10] to-[#7a2230]" : "bg-neutral-100"}`}
                  style={{ height: d.n > 0 ? `${(d.n / max) * 100}%` : "3px" }} />
              </div>
              <span className="text-[10px] text-neutral-500 whitespace-nowrap max-sm:hidden">{fmtDay(d.day)}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="grid lg:grid-cols-2 gap-6">
        <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm">
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="font-semibold text-sm">Recent signups</h2>
            <Link href="/admin/users" className="text-xs text-[#440D10] hover:underline">All members ›</Link>
          </div>
          {signups.length === 0 ? <p className="text-sm text-neutral-400">No members yet.</p> : (
            <ul className="divide-y divide-neutral-100">
              {signups.map((s) => {
                const ph = s.photo ? signed.get(s.photo) : undefined;
                return (
                  <li key={s.id}>
                    <Link href={`/admin/users/${s.id}`} className="flex items-center gap-3 py-2.5 hover:bg-neutral-50 -mx-2 px-2 rounded-lg">
                      {ph ? <Photo webp={ph.webp} jpg={ph.jpg} alt="" className="h-9 w-9 rounded-full object-cover border border-neutral-200" />
                        : <span className="h-9 w-9 rounded-full bg-[#440D10]/10 text-[#440D10] grid place-items-center text-xs font-semibold">{(s.full_name || s.email || "?")[0].toUpperCase()}</span>}
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium truncate">
                          {s.full_name || s.email}
                          {s.is_admin_managed && <span className="ml-1.5 text-[10px] font-semibold bg-[#440D10]/10 text-[#440D10] rounded-full px-2 py-0.5">Managed</span>}
                        </span>
                        <span className="block text-xs text-neutral-500 truncate">
                          {s.city || "-"} · {s.package_tier ? PACKAGE_TIER_SHORT[s.package_tier] : "Free"} · {ago(s.created_at)}
                        </span>
                      </span>
                      <span className={`text-[11px] rounded-full px-2 py-0.5 border ${s.status === "suspended" ? "bg-red-50 text-red-700 border-red-200" : s.is_complete ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "text-neutral-500 border-neutral-200"}`}>
                        {s.status === "suspended" ? "suspended" : s.is_complete ? "complete" : "incomplete"}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm">
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="font-semibold text-sm">Recent admin activity</h2>
              <Link href="/admin/events" className="text-xs text-[#440D10] hover:underline">Audit log ›</Link>
            </div>
            {activity.length === 0 ? <p className="text-sm text-neutral-400">No admin actions yet.</p> : (
              <ul className="space-y-2 text-sm">
                {activity.map((a) => (
                  <li key={a.id} className="flex gap-2">
                    <span className="min-w-0 flex-1 text-neutral-700">
                      <span className="font-medium">{a.actor ?? "An admin"}</span> {ACTIONS[a.event_type] ?? a.event_type.replace("admin.", "")}{" "}
                      {a.target && a.target_id ? <Link href={`/admin/users/${a.target_id}`} className="font-medium text-[#440D10] hover:underline">{a.target}</Link>
                        : <span className="text-neutral-500">a member</span>}
                    </span>
                    <span className="text-xs text-neutral-400 shrink-0">{ago(a.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-sm">
            <h2 className="font-semibold text-sm mb-3">Profile funnel</h2>
            <ul className="space-y-2.5">
              {funnel.map(([label, v]) => (
                <li key={label}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-neutral-600">{label}</span>
                    <span className="text-neutral-500">{v} · {pct(v, n("members"))}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-neutral-100 overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#440D10] to-[#7a2230]" style={{ width: `${pct(v, n("members"))}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

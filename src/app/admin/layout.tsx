import AppHeader, { type NavItem } from "@/components/app-header";
import { requireAdmin } from "@/lib/admin";
import { APP_VERSION } from "@/lib/version";

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Members" },
  { href: "/admin/popup-profiles", label: "Popup profiles" },
  { href: "/admin/events", label: "Events" },
  { href: "/admin/photos", label: "Photo queue" },
  { href: "/admin/requests", label: "Requests" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/referrals", label: "Referrals" },
  { href: "/admin/audit", label: "Audit log" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/lounge", label: "← Account" },
];

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const { user } = await requireAdmin();
  return (
    <main className="min-h-screen bg-neutral-50">
      <AppHeader email={user.email} isAdmin nav={ADMIN_NAV} />
      {/* Header nav pills are desktop-only - give admins a scrollable strip on mobile */}
      <nav className="md:hidden sticky top-16 z-30 bg-white/90 backdrop-blur border-b border-neutral-200/70 overflow-x-auto">
        <div className="flex gap-1 px-3 py-2 text-sm whitespace-nowrap">
          {ADMIN_NAV.map((n) => (
            <a key={n.href} href={n.href} className="px-3.5 py-1.5 rounded-full text-neutral-600 active:bg-neutral-100">{n.label}</a>
          ))}
        </div>
      </nav>
      <div className="max-w-6xl mx-auto px-4 py-8">{children}</div>
      <p className="pb-6 text-center text-[11px] text-neutral-400 select-none">ZOUJJ Admin v{APP_VERSION}</p>
    </main>
  );
}

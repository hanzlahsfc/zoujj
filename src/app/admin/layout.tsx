import AppHeader, { type NavItem } from "@/components/app-header";
import { requireAdmin } from "@/lib/admin";
import { APP_VERSION } from "@/lib/version";

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Members" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/popup-profiles", label: "Popup profiles" },
  { href: "/admin/events", label: "Events" },
  { href: "/admin/photos", label: "Photo queue" },
  { href: "/admin/requests", label: "Requests" },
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
      {/* Header nav pills are desktop-only - wrap every admin section on mobile so Reports and all links stay visible */}
      <nav className="md:hidden bg-white/95 backdrop-blur border-b border-neutral-200/70">
        <div className="flex flex-wrap gap-1.5 px-3 py-2.5 text-[13px]">
          {ADMIN_NAV.map((n) => (
            <a
              key={n.href}
              href={n.href}
              className="px-3 py-1.5 rounded-full bg-neutral-100 text-neutral-700 font-medium active:bg-[#440D10] active:text-white"
            >
              {n.label.trim()}
            </a>
          ))}
        </div>
      </nav>
      <div className="max-w-6xl mx-auto px-4 py-8">{children}</div>
      <p className="pb-6 text-center text-[11px] text-neutral-400 select-none">ZOUJJ Admin v{APP_VERSION}</p>
    </main>
  );
}

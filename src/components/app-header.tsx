import Image from "next/image";
import Link from "next/link";
import SignOutButton from "@/app/lounge/signout-button";
import CreditsPill from "@/components/credits-pill";

export type NavItem = { href: string; label: string };

export const MEMBER_NAV: NavItem[] = [
  { href: "/lounge", label: "Account" },
  { href: "/lounge/members", label: "Members" },
  { href: "/lounge/requests", label: "Requests" },
  { href: "/lounge/packages", label: "Packages" },
  { href: "/lounge/profile", label: "My profile" },
];

export default function AppHeader({ email, isAdmin, nav = MEMBER_NAV }: { email?: string | null; isAdmin?: boolean; nav?: NavItem[] }) {
  const initial = (email?.trim()[0] || "M").toUpperCase();
  return (
    <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-xl border-b border-neutral-200/70 shadow-[0_1px_12px_rgba(0,0,0,0.04)]">
      <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
        <Link href="/lounge" className="shrink-0 flex items-center gap-2.5 group">
          <Image src="/zoujj-logo.png" alt="Zoujj" width={512} height={512} className="h-8 w-auto transition-transform duration-200 group-hover:scale-[1.03]" priority />
        </Link>
        <nav className="hidden md:flex items-center gap-1 text-sm bg-neutral-100/80 rounded-full p-1">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="px-4 py-1.5 rounded-full text-neutral-600 hover:bg-white hover:text-neutral-900 hover:shadow-sm transition-all">{n.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-2.5">
          {isAdmin && <Link href="/admin" className="text-xs font-medium border border-neutral-300 rounded-full px-3.5 py-1.5 hover:bg-neutral-50 transition-colors">Admin</Link>}
          <CreditsPill />
          <div className="flex items-center gap-2.5">
            <span className="hidden sm:grid place-items-center h-8 w-8 rounded-full bg-[#440d10] text-white text-xs font-semibold shadow-sm" title={email ?? undefined}>{initial}</span>
            <SignOutButton />
          </div>
        </div>
      </div>
      {/* Mobile nav lives in the bottom tab bar (bottom-nav.tsx) - the pill
          strip duplicated it and clipped on narrow screens. */}
    </header>
  );
}

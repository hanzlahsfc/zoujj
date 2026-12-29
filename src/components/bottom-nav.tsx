"use client";
import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

/* ---------- inline icons (lucide-style, stroke = currentColor) ---------- */

type IconProps = { className?: string };

function Svg({ children, className = "h-6 w-6" }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {children}
    </svg>
  );
}

const IconHome = ({ className }: IconProps) => (
  <Svg className={className}><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" /></Svg>
);
const IconUsers = ({ className }: IconProps) => (
  <Svg className={className}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></Svg>
);
const IconMail = ({ className }: IconProps) => (
  <Svg className={className}><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></Svg>
);
const IconUser = ({ className }: IconProps) => (
  <Svg className={className}><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></Svg>
);
const IconCard = ({ className }: IconProps) => (
  <Svg className={className}><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></Svg>
);

/* ---------- tabs ---------- */

type Tab = { label: string; href: string; icon: (p: IconProps) => ReactNode; exact?: boolean };

const TABS: Tab[] = [
  { label: "Account", href: "/lounge", icon: IconHome, exact: true },
  { label: "Directory", href: "/lounge/members", icon: IconUsers },
  { label: "Requests", href: "/lounge/requests", icon: IconMail },
  { label: "Packages", href: "/lounge/packages", icon: IconCard },
  { label: "Profile", href: "/lounge/profile", icon: IconUser },
];

export default function BottomNav({ hidePackages = false }: { hidePackages?: boolean }) {
  const pathname = usePathname();
  const tabs = hidePackages ? TABS.filter((tab) => tab.label !== "Packages") : TABS;
  return (
    <nav
      aria-label="Main"
      className="md:hidden fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200/70 bg-white/80 backdrop-blur-xl shadow-[0_-1px_12px_rgba(0,0,0,0.04)] print:hidden"
    >
      <div className={`grid ${tabs.length === 4 ? "grid-cols-4" : "grid-cols-5"} pb-[env(safe-area-inset-bottom)]`}>
        {tabs.map((t) => {
          const active = t.exact ? pathname === t.href : pathname.startsWith(t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              onClick={() => navigator.vibrate?.(8)}
              className={`flex h-16 flex-col items-center justify-center gap-1 active:scale-95 transition-all ${active ? "text-[#440D10]" : "text-neutral-500 hover:text-neutral-800"}`}
            >
              <t.icon className="h-6 w-6" />
              <span className={`text-[10px] leading-none ${active ? "font-semibold" : "font-medium"}`}>{t.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

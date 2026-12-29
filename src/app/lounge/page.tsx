import WebsiteRegistrationLink from "@/components/website-registration-link";
import type { ReactNode } from "react";
import Link from "next/link";
import AppHeader from "@/components/app-header";
import PointsCounter from "@/components/points-counter";
import { requireCompleteMember } from "@/lib/member";
import { getPoints } from "@/lib/points";
import { formatEventDate, isEventProfile, type ZoujjEvent } from "@/lib/events";

export const instant = false;

type EventContext = Pick<ZoujjEvent, "id" | "name" | "city" | "venue" | "event_date">;

/* ---------- inline icons (lucide-style, stroke = currentColor) ---------- */

type IconProps = { className?: string };

function Svg({ children, className = "h-5 w-5" }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {children}
    </svg>
  );
}

const IconUser = ({ className }: IconProps) => (
  <Svg className={className}><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></Svg>
);
const IconUsers = ({ className }: IconProps) => (
  <Svg className={className}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></Svg>
);
const IconUserPlus = ({ className }: IconProps) => (
  <Svg className={className}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M19 8v6" /><path d="M22 11h-6" /></Svg>
);
const IconGift = ({ className }: IconProps) => (
  <Svg className={className}><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13" /><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" /><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5" /></Svg>
);
const IconPackage = ({ className }: IconProps) => (
  <Svg className={className}><path d="m7.5 4.27 9 5.15" /><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /><path d="m3.3 7 8.7 5 8.7-5" /><path d="M12 22V12" /></Svg>
);
const IconShield = ({ className }: IconProps) => (
  <Svg className={className}><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /></Svg>
);
const IconCheck = ({ className }: IconProps) => (
  <Svg className={className}><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></Svg>
);
const IconPencil = ({ className }: IconProps) => (
  <Svg className={className}><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /></Svg>
);
const IconCalendar = ({ className }: IconProps) => (
  <Svg className={className}><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4" /><path d="M8 2v4" /><path d="M3 10h18" /></Svg>
);

/* ---------- data ---------- */

type Shortcut = { label: string; href: string; icon: (p: IconProps) => ReactNode };

const SHORTCUTS: Shortcut[] = [
  { label: "My Profile", href: "/lounge/profile", icon: IconUser },
  { label: "Directory", href: "/lounge/members", icon: IconUsers },
  { label: "Contact Requests", href: "/lounge/requests", icon: IconUserPlus },
  { label: "Referrals", href: "/lounge/referrals", icon: IconGift },
  { label: "Packages", href: "/lounge/packages", icon: IconPackage },
  { label: "Security", href: "/lounge/security", icon: IconShield },
];

const FEED = [
  {
    icon: IconUsers,
    title: "Member Directory", desc: "Browse verified member profiles and find your match.", badge: "Live", live: true, href: "/lounge/members",
    cta: "Browse members",
  },
  {
    icon: IconUserPlus,
    title: "Contact Requests", desc: "Send and manage connection requests with other members.", badge: "Live", live: true, href: "/lounge/requests",
    cta: "Manage requests",
  },
  {
    icon: IconGift,
    title: "Referral Rewards",
    desc: "Invite friends, earn unlocks and get contacts faster.",
    badge: "Live",
    live: true,
    href: "/lounge/referrals",
    cta: "Invite friends",
  },
  {
    icon: IconPackage,
    title: "Packages & Points",
    desc: "Choose a package, submit payment, and get contacts credited to your account.",
    badge: "Live",
    live: true,
    href: "/lounge/packages",
    cta: "View packages",
  },
  {
    icon: IconShield,
    title: "Security",
    desc: "Two-factor authentication, email 2FA, recovery email & codes.",
    badge: "Live",
    live: true,
    href: "/lounge/security",
    cta: "Manage security",
  },
];

/* ---------- small building blocks ---------- */

function Avatar({ initial, size = "h-10 w-10 text-sm" }: { initial: string; size?: string }) {
  return (
    <span className={`grid place-items-center shrink-0 rounded-full bg-[#440D10] text-white font-semibold shadow-sm ${size}`}>
      {initial}
    </span>
  );
}

function ShortcutRow({ s }: { s: Shortcut }) {
  const inner = (
    <>
      <span className="grid place-items-center h-8 w-8 rounded-full bg-neutral-100 text-neutral-600 group-hover:bg-[#440D10]/10 group-hover:text-[#440D10] transition-colors">
        <s.icon className="h-[18px] w-[18px]" />
      </span>
      <span className="text-[15px] font-medium text-neutral-700 group-hover:text-neutral-900">{s.label}</span>
    </>
  );
  const cls = "group flex items-center gap-3 rounded-lg px-2 py-2 -mx-2 hover:bg-neutral-100 transition-colors";
  return s.href === "#"
    ? <a href="#" className={cls}>{inner}</a>
    : <Link href={s.href} className={cls}>{inner}</Link>;
}

/* ---------- page ---------- */

export default async function LoungePage() {
  const { user, profile, supabase } = await requireCompleteMember();
  const { data: me } = await supabase.from("profiles").select("event_id").eq("id", user.id).single();
  const eventId = isEventProfile(me?.event_id) ? me.event_id : null;

  const [points, evResult] = await Promise.all([
    getPoints(supabase),
    eventId
      ? supabase.from("zoujj_events").select("id, name, city, venue, event_date").eq("id", eventId).maybeSingle()
      : Promise.resolve({ data: null as EventContext | null }),
  ]);
  const event = (evResult.data as EventContext | null) ?? null;

  const name = profile?.full_name?.trim().split(/\s+/)[0] || user.email?.split("@")[0] || "Member";
  const initial = (name.trim()[0] || "M").toUpperCase();
  const complete = !!profile?.is_complete; // guaranteed by requireCompleteMember
  const pct = complete ? 100 : 0;
  const role = profile?.role ?? "member";

  return (
    <main className="min-h-screen bg-neutral-50">
      <AppHeader email={user.email} isAdmin={role === "admin"} />
      <WebsiteRegistrationLink email={user.email_confirmed_at ? user.email : undefined} />

      <div className="max-w-[1100px] mx-auto px-4 py-4 sm:py-6 max-md:pb-24">
        <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)_300px]">
          {/* ---------- LEFT RAIL ---------- */}
          <aside className="hidden lg:block lg:sticky lg:top-20 self-start">
            <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-4">
              <Link href="/lounge/profile" className="group flex items-center gap-3">
                <Avatar initial={initial} />
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold truncate group-hover:underline">{name}</p>
                  <p className="text-[13px] text-[#440D10] font-medium">View profile</p>
                </div>
              </Link>
            </div>

            <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-4 mt-4">
              <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">Shortcuts</p>
              <nav className="flex flex-col">
                {SHORTCUTS.map((s) => <ShortcutRow key={s.label} s={s} />)}
              </nav>
            </div>
          </aside>

          {/* ---------- CENTER FEED ---------- */}
          <section className="min-w-0 space-y-4">
            {/* Event member context: only shown when profiles.event_id is set */}
            {event && (
              <div className="rounded-2xl border border-[#440D10]/15 bg-[#FBF4E7] shadow-sm p-4">
                <div className="flex items-start gap-3">
                  <span className="grid place-items-center h-9 w-9 rounded-full bg-[#440D10] text-[#FBF4E7] shrink-0">
                    <IconCalendar className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#440D10]/70">Your event</p>
                    <h2 className="text-[15px] font-semibold text-[#440D10] leading-tight break-words">{event.name}</h2>
                    <p className="mt-1 text-[13px] text-[#6b3a30]">
                      {[formatEventDate(event.event_date) || event.event_date, event.venue, event.city].filter(Boolean).join(" · ")}
                    </p>
                    <p className="mt-1 text-[13px] text-[#6b3a30]">
                      Your directory shows fellow attendees of this event.
                    </p>
                  </div>
                </div>
                <Link href="/lounge/members" className="mt-3 block h-9 rounded-lg bg-[#440D10] hover:bg-[#5a1419] transition-colors text-center leading-9 text-[13px] font-semibold text-white">
                  Browse event members
                </Link>
              </div>
            )}

            {/* Create-post-style greeting card */}
            <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-4">
              <div className="flex items-center gap-3">
                <Avatar initial={initial} />
                <Link
                  href="/lounge/profile"
                  className="flex-1 rounded-full bg-neutral-100 hover:bg-neutral-200 transition-colors px-4 py-2.5 text-[15px] text-neutral-500 truncate"
                >
                  Assalamu alaikum, {name} - update your profile
                </Link>
              </div>
              <div className="mt-3 pt-3 border-t border-neutral-100 grid grid-cols-3 gap-1">
                <Link href="/lounge/profile" className="flex items-center justify-center gap-2 rounded-lg py-2 text-[13px] font-medium text-neutral-600 hover:bg-neutral-100 transition-colors">
                  <IconPencil className="h-4 w-4 text-[#440D10]" /> Edit profile
                </Link>
                <Link href="/lounge/security" className="flex items-center justify-center gap-2 rounded-lg py-2 text-[13px] font-medium text-neutral-600 hover:bg-neutral-100 transition-colors">
                  <IconShield className="h-4 w-4 text-[#440D10]" /> Security
                </Link>
                <Link href="/lounge/referrals" className="flex items-center justify-center gap-2 rounded-lg py-2 text-[13px] font-medium text-neutral-600 hover:bg-neutral-100 transition-colors">
                  <IconGift className="h-4 w-4 text-[#440D10]" /> Invite
                </Link>
              </div>
            </div>

            <PointsCounter points={points} />

            {/* Profile completion card */}
            <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="grid place-items-center h-8 w-8 rounded-full bg-[#440D10]/10 text-[#440D10]">
                    <IconCheck className="h-[18px] w-[18px]" />
                  </span>
                  <h2 className="text-[15px] font-semibold">Profile strength</h2>
                </div>
                <span className={`text-[11px] font-semibold rounded-full px-2.5 py-1 ${complete ? "bg-[#440D10] text-white" : "bg-neutral-100 text-neutral-500"}`}>
                  {complete ? "Complete" : `${pct}%`}
                </span>
              </div>
              <div className="mt-3 h-2 rounded-full bg-neutral-100 overflow-hidden">
                <div className="h-full rounded-full bg-[#440D10] transition-all" style={{ width: `${pct}%` }} />
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 flex-wrap">
                <p className="text-[13px] text-neutral-500">
                  {complete ? "Your profile is complete and visible to members." : "Finish your profile to become visible to members."}
                </p>
                <Link href="/lounge/profile" className="text-[13px] font-semibold text-[#440D10] hover:underline">
                  {complete ? "Review profile" : "Finish profile"}
                </Link>
              </div>
            </div>

            {/* Feature cards as feed items */}
            {FEED.map((f) => (
              <article key={f.title} className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-4">
                <div className="flex items-center gap-3">
                  <span className={`grid place-items-center h-9 w-9 rounded-full ${f.live ? "bg-[#440D10] text-white" : "bg-neutral-100 text-neutral-500"}`}>
                    <f.icon className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[15px] font-semibold leading-tight">{f.title}</h3>
                    <p className="text-[12px] text-neutral-400">Zoujj feature</p>
                  </div>
                  <span className={`text-[11px] font-semibold rounded-full px-2.5 py-1 whitespace-nowrap ${f.live ? "bg-[#440D10] text-white" : "bg-neutral-100 text-neutral-400"}`}>
                    {f.badge}
                  </span>
                </div>
                <p className="mt-3 text-[14px] text-neutral-600">{f.desc}</p>
                <div className="mt-3">
                  {f.live ? (
                    <Link href={f.href} className="block h-9 rounded-lg bg-[#440D10] hover:bg-[#5a1419] transition-colors text-center leading-9 text-[13px] font-semibold text-white">
                      {f.cta}
                    </Link>
                  ) : (
                    <span className="block h-9 rounded-lg bg-neutral-50 border border-dashed border-neutral-200 text-center leading-9 text-[13px] font-medium text-neutral-400 cursor-not-allowed">
                      {f.cta} - coming soon
                    </span>
                  )}
                </div>
              </article>
            ))}
          </section>

          {/* ---------- RIGHT RAIL ---------- */}
          <aside className="space-y-4 lg:sticky lg:top-20 self-start">
            <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-4">
              <h2 className="text-[15px] font-semibold">Your membership</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="text-[12px] font-medium rounded-full bg-neutral-100 text-neutral-700 px-3 py-1 capitalize">
                  {role}
                </span>
                <span className="text-[12px] font-medium rounded-full bg-[#440D10]/10 text-[#440D10] px-3 py-1">
                  {complete ? "Active" : "Incomplete"}
                </span>
              </div>
              <p className="mt-3 text-[13px] text-neutral-600">
                <span className="font-semibold text-[#440D10]">{points.used}</span> used,{" "}
                <span className="font-semibold text-[#440D10]">{points.total}</span> left
              </p>
              <p className="mt-1 text-[13px] text-neutral-500">
                Full member access. <Link href="/lounge/packages" className="font-medium text-[#440D10] hover:underline">View packages &amp; points</Link>
              </p>
            </div>

            <div className="rounded-2xl shadow-sm p-5 text-white bg-gradient-to-br from-[#440D10] to-[#7a2230]">
              <span className="grid place-items-center h-9 w-9 rounded-full bg-white/15">
                <IconGift className="h-5 w-5" />
              </span>
              <h2 className="mt-3 text-[15px] font-semibold">Refer a friend</h2>
              <p className="mt-1 text-[13px] text-white/80">
                Know someone looking? Invite them to Zoujj and earn rewards when they join.
              </p>
              <Link href="/lounge/referrals" className="mt-4 block h-9 rounded-lg bg-white text-[#440D10] text-center leading-9 text-[13px] font-semibold hover:bg-neutral-100 transition-colors">
                Share your invite link
              </Link>
            </div>

            <nav className="px-2 text-[12px] leading-6 text-neutral-400">
              <a href="#" className="hover:underline">Privacy</a><span className="mx-1.5">·</span>
              <a href="#" className="hover:underline">Terms</a><span className="mx-1.5">·</span>
              <a href="#" className="hover:underline">Help</a>
              <p className="mt-1">© 2026 Zoujj</p>
            </nav>
          </aside>
        </div>
      </div>
    </main>
  );
}

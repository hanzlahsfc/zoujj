import { notFound } from "next/navigation";
import Link from "next/link";
import AppHeader from "@/components/app-header";
import ProfilePdfExport from "@/components/profile-pdf-export";
import NavyGoldProfile from "@/components/navy-gold-profile";
import Photo from "@/components/photo";
import QAFloatingButton from "@/components/qa-fab";
import { requireCompleteMember } from "@/lib/member";
import { signVariant } from "@/lib/photos";
import { displayMarital, HEIGHTS, isPhotoExemptProfession, PHOTO_EXEMPT_EMPTY_LABEL } from "@/lib/options";
import { splitProfileComments } from "@/lib/profile-text";
import { formatPartnerPreferences, formatRequirementsText } from "@/lib/partner-preferences";
import { isBigPackageTier, tierRank, type PackageTier } from "@/lib/payments";
import {
  BIG_PACKAGE_MANAGED_NOTICE,
  FINAL_OPTIONS,
  UPGRADE_NOTICE,
  whatsappHref,
  type GenderType,
} from "@/lib/matchmaking";
import { getPoints } from "@/lib/points";
import { isEventProfile } from "@/lib/events";
import RequestButton, { type SendQuestion } from "./request-button";
import BlockButton from "./block-button";
import ShareButton from "./share-button";

export const instant = false;

type Detail = {
  id: string;
  display_name: string;
  full_name: string | null;
  mobile: string | null;
  email: string | null;
  city: string | null;
  current_city: string | null;
  area: string | null;
  age: number | null;
  gender?: string | null;
  religion: string | null;
  sect: string | null;
  caste: string | null;
  complexion: string | null;
  marital_status: string | null;
  marriage_timeline: string | null;
  house_years: number | null;
  city_years: number | null;
  height_cm: number | null;
  education: string | null;
  profession: string | null;
  monthly_income: string | null;
  house: string | null;
  house_size: string | null;
  brothers: number | null;
  sisters: number | null;
  brothers_married: number | null;
  sisters_married: number | null;
  children_details: string | null;
  children_count: number | null;
  home_city: string | null;
  father_occupation: string | null;
  mother_occupation: string | null;
  father_birth_city: string | null;
  mother_birth_city: string | null;
  disability: string | null;
  disability_details: string | null;
  comments: string | null;
  bio: string | null;
  partner_preferences?: unknown;
  profile_code?: string | null;
  photo_keys: string[];
  photo_privacy: string | null;
  connected: boolean;
  request_id: string | null;
  request_status: "pending" | "pending_admin" | "accepted" | "rejected" | "admin_rejected" | "closed" | null;
  request_outgoing: boolean | null;
  package_tier: PackageTier;
  is_admin_managed: boolean;
  /** Event membership resolved by member_profile (migration 055). Null for main-directory members. */
  event_id: string | null;
  event_name: string | null;
};

type ViewerEventRow = {
  event_id?: string | null;
  self_service_paid?: boolean;
};

function IconLock({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}
function IconPhone({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}
function IconMail({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 5L2 7" />
    </svg>
  );
}
function IconCheck({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="m5 13 4 4L19 7" />
    </svg>
  );
}

export default async function MemberPage({ params }: PageProps<"/lounge/members/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { supabase, user, profile } = await requireCompleteMember();
  if (id === user.id) {
    return <Self email={user.email} isAdmin={profile?.role === "admin"} />;
  }
  const [{ data }, points, { data: shareState }] = await Promise.all([
    supabase.rpc("member_profile", { p_id: id }),
    getPoints(supabase),
    supabase.rpc("contact_share_state", { p_other: id }),
  ]);
  const m = (data as Detail[] | null)?.[0];
  if (!m) notFound();
  const share = (Array.isArray(shareState) ? shareState[0] : shareState) as
    | { i_offered: boolean; they_offered: boolean }
    | null;

  // Viewer's event membership. Contact requests follow the normal package
  // rules for everyone, event or main, so no event allowance is read here.
  const viewerEventRes = await supabase
    .from("profiles")
    .select("event_id, self_service_paid")
    .eq("id", user.id)
    .maybeSingle();
  const viewerEventRow = (viewerEventRes.data as ViewerEventRow | null) ?? null;
  const viewerSelfService = !!viewerEventRow?.self_service_paid || !!profile?.self_service_paid;
  const viewerEventId = isEventProfile(viewerEventRow?.event_id) ? viewerEventRow.event_id : null;
  const profileEventId = isEventProfile(m.event_id) ? m.event_id : null;
  const sameEvent = viewerEventId !== null && profileEventId !== null && viewerEventId === profileEventId;
  // Main vs main is unchanged; any other mismatch means the profile belongs to
  // another group (main viewer + event profile, event viewer + main profile, or two events).
  const differentGroup = (viewerEventId ?? null) !== (profileEventId ?? null);
  const { data: requestRows } = m.request_id
    ? await supabase.rpc("my_contact_requests")
    : { data: [] };
  const selfServiceConnection = !!(requestRows as { id: string; self_service?: boolean }[] | null)
    ?.find((r) => r.id === m.request_id)?.self_service;

  const viewerTier: PackageTier = profile?.package_tier ?? "free";
  const viewerIsAdminManaged = !!profile?.is_admin_managed;
  const viewerIsBigPackage = isBigPackageTier(viewerTier);
  const viewerCannotSelfSend = viewerIsBigPackage || viewerIsAdminManaged;
  const needsUpgrade = tierRank(viewerTier) < tierRank(m.package_tier);
  const canOfferFreeShare = !m.connected && !viewerCannotSelfSend && !viewerSelfService && !m.request_status && !differentGroup;

  // Client decision on 15 Dec: no event-specific contact limit. Event members
  // use the same package and points rules as everyone else.
  const eventContactAllowance = null as { used: number; limit: number } | null;
  const hasEventAllowanceLeft = false;

  const { data: myQa } = viewerSelfService ? { data: [] } : await supabase.rpc("get_my_qa");
  const unanswered: SendQuestion[] = (myQa ?? [])
    .filter((q: { my_answer_index: number | null }) => q.my_answer_index == null)
    .map((q: { question_id: number; question_en: string; question_ur: string | null; options: string[]; sort: number; target_gender: GenderType | null }) => ({
      question_id: q.question_id,
      question_en: q.question_en,
      question_ur: q.question_ur,
      options: q.options,
      sort: q.sort,
      target_gender: q.target_gender,
    }));

  const seeClear = m.connected || m.photo_privacy === "Visible to all members";
  const seePhoto = seeClear || m.photo_privacy !== "Visible only after I accept a request";
  const signed = seePhoto ? await signVariant(supabase, m.photo_keys, seeClear ? "medium" : "blur") : new Map();
  const photos = m.photo_keys.map((k) => signed.get(k)).filter(Boolean) as { webp: string | null; jpg: string | null }[];

  const locationParts = [m.area, m.current_city || m.city].filter(Boolean);
  const siblingParts = [
    m.brothers != null ? `${m.brothers} brother${m.brothers === 1 ? "" : "s"}` : null,
    m.sisters != null ? `${m.sisters} sister${m.sisters === 1 ? "" : "s"}` : null,
  ].filter(Boolean);
  const marriedSiblingParts = [
    m.brothers_married != null && m.brothers_married > 0
      ? `${m.brothers_married} brother${m.brothers_married === 1 ? "" : "s"}`
      : null,
    m.sisters_married != null && m.sisters_married > 0
      ? `${m.sisters_married} sister${m.sisters_married === 1 ? "" : "s"}`
      : null,
  ].filter(Boolean);
  const childrenValue = m.children_details
    ? `${m.children_details}${m.children_count ? ` (${m.children_count})` : ""}`
    : null;
  const maritalLabel = displayMarital(m.marital_status);
  const factSections: { title: string; items: [string, string | number | null][] }[] = [
    {
      title: "Personal",
      items: [
        ["Profile code", m.profile_code ?? null],
        ["Age", m.age],
        ["Marital status", maritalLabel],
        ["Marriage timeline", m.marriage_timeline],
        ["Height", m.height_cm ? HEIGHTS.reduce((a, b) => Math.abs(b.cm - m.height_cm!) < Math.abs(a.cm - m.height_cm!) ? b : a).label : null],
        ["Complexion", m.complexion],
        ["Children", childrenValue],
        ["Disability / Health issues", [m.disability, m.disability_details].filter(Boolean).join(" - ") || null],
      ],
    },
    {
      title: "Background & Location",
      items: [
        ["Location", locationParts.join(", ") || null],
        ["Home city", m.home_city],
        ["Religion", [m.religion, m.sect].filter(Boolean).join(" · ") || null],
        ["Caste", m.caste],
        ["Education", m.education],
        ["Profession", m.profession],
        ["Monthly income", m.monthly_income],
        ["House", [m.house, m.house_size].filter(Boolean).join(" · ") || null],
        ["Years at this address", m.house_years != null ? `${m.house_years} yr${m.house_years === 1 ? "" : "s"}` : null],
        ["Years in this city", m.city_years != null ? `${m.city_years} yr${m.city_years === 1 ? "" : "s"}` : null],
      ],
    },
    {
      title: "Family",
      items: [
        ["Father occupation", m.father_occupation],
        ["Mother occupation", m.mother_occupation],
        ["Father birth city", m.father_birth_city],
        ["Mother birth city", m.mother_birth_city],
        ["Siblings", siblingParts.join(" · ") || null],
        ["Married siblings", marriedSiblingParts.join(" · ") || null],
      ],
    },
  ];
  const chips = [
    m.profile_code || null,
    m.age ? `${m.age} yrs` : null,
    m.city,
    maritalLabel,
    m.profession,
  ].filter(Boolean) as string[];

  const statusPill = m.connected
    ? <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-white/15 text-white rounded-full px-3 py-1.5"><IconCheck /> Connected</span>
    : m.request_status === "pending_admin"
      ? <span className="text-xs font-semibold bg-white/15 text-white rounded-full px-3 py-1.5">Awaiting team approval</span>
      : m.request_status === "pending"
        ? <span className="text-xs font-semibold bg-white/15 text-white rounded-full px-3 py-1.5">{m.request_outgoing ? "Request sent" : "Requested you"}</span>
        : m.request_status === "closed"
          ? <span className="text-xs font-semibold bg-white/15 text-white rounded-full px-3 py-1.5">Closed</span>
          : null;

  const waUrl = whatsappHref(m.mobile);

  const heightLabel = m.height_cm
    ? HEIGHTS.reduce((a, b) => (Math.abs(b.cm - m.height_cm!) < Math.abs(a.cm - m.height_cm!) ? b : a)).label
    : null;
  const genderLabel = m.gender ? m.gender.charAt(0).toUpperCase() + m.gender.slice(1).toLowerCase() : null;
  const rawAbout = (m.comments || m.bio || "").trim();
  const { about: aboutText, requirements: requirementsText } = splitProfileComments(rawAbout);
  const preferenceLines = formatPartnerPreferences(m.partner_preferences);
  const requirementsCardText = formatRequirementsText(m.partner_preferences, requirementsText);
  const navyDetailRows: { icon: "calendar" | "user" | "heart" | "ruler" | "mosque" | "star" | "users" | "cap" | "briefcase"; label: string; value: string }[] = [
    { icon: "calendar", label: "Age", value: m.age ? `${m.age} yrs` : "" },
    { icon: "user", label: "Gender", value: genderLabel || "" },
    { icon: "heart", label: "Marital Status", value: maritalLabel },
    { icon: "ruler", label: "Height", value: heightLabel || "" },
    { icon: "mosque", label: "Religion", value: m.religion || "" },
    { icon: "star", label: "Sect", value: m.sect || "" },
    { icon: "users", label: "Caste", value: m.caste || "" },
    { icon: "cap", label: "Qualifications", value: m.education || "" },
    { icon: "briefcase", label: "Work", value: m.profession || "" },
    { icon: "briefcase", label: "Monthly Income", value: m.monthly_income || "" },
  ];
  const navyDetails = navyDetailRows.filter((row) => row.value);
  const navyLocation = [
    { label: "Location", value: locationParts.join(", ") || "" },
    { label: "Home City", value: m.home_city || "" },
    { label: "House", value: [m.house, m.house_size].filter(Boolean).join(" · ") || "" },
  ];
  const navyFamily = [
    { label: "Father's Occupation", value: m.father_occupation || "" },
    { label: "Mother's Occupation", value: m.mother_occupation || "" },
    { label: "Siblings", value: siblingParts.join(" · ") || "" },
    { label: "Married Siblings", value: marriedSiblingParts.join(" · ") || "" },
  ];
  const photoUrl = photos[0]?.jpg ?? photos[0]?.webp ?? null;
  const initials = (m.display_name || "Z").replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "Z";

  return (
    <main className="min-h-screen bg-neutral-50 print:min-h-0">
      <AppHeader email={user.email} isAdmin={profile?.role === "admin"} />
      <div className="profile-classic-print max-w-4xl mx-auto px-4 py-6 sm:py-8 space-y-5 max-md:pb-24 print:max-w-none print:p-0 print:!pb-0 print:space-y-3">
        <div className="flex items-center justify-between gap-3 print:hidden">
          <Link href="/lounge/members" className="inline-flex items-center gap-1 text-[13px] font-medium text-neutral-500 hover:text-[#440D10] transition-colors">
            ← {viewerIsAdminManaged ? "Back to shortlist" : "Back to members"}
          </Link>
          {profile?.role === "admin" && (
            <ProfilePdfExport name={m.display_name} profileId={m.id} profileCode={m.profile_code} />
          )}
        </div>

        <div className="profile-page-grid grid md:grid-cols-[320px_1fr] gap-5 items-start print:grid-cols-[175px_1fr] print:gap-4">
          {/* Photos */}
          <div className="profile-photos space-y-3 print:space-y-2">
            <div className="relative">
              <Photo
                webp={photos[0]?.webp ?? null}
                jpg={photos[0]?.jpg ?? null}
                alt=""
                emptyLabel={isPhotoExemptProfession(m.profession) ? PHOTO_EXEMPT_EMPTY_LABEL : undefined}
                className="w-full aspect-[4/5] object-cover rounded-2xl border border-neutral-200 shadow-sm bg-gradient-to-br from-[#440D10]/10 to-[#7a2230]/15"
              />
              {!seeClear && !isPhotoExemptProfession(m.profession) && (
                <span className="absolute bottom-3 inset-x-3 flex items-center justify-center gap-1.5 text-[11px] font-semibold bg-black/50 text-white rounded-full px-3 py-1.5 backdrop-blur-sm">
                  <IconLock /> {seePhoto ? "Blurred until accepted" : "Photo hidden until accepted"}
                </span>
              )}
            </div>
            {photos.length > 1 && (
              <div className="grid grid-cols-3 gap-2">
                {photos.slice(1).map((p, i) => <Photo key={i} webp={p.webp} jpg={p.jpg} alt="" className="w-full aspect-square object-cover rounded-xl border border-neutral-200" />)}
              </div>
            )}
          </div>

          <div className="space-y-4 print:space-y-2.5">
            {/* Hero card — always shows privacy-masked display_name for other members */}
            <section className="rounded-2xl shadow-sm bg-gradient-to-br from-[#440D10] to-[#7a2230] text-white p-5 sm:p-6 print:p-3.5 print:break-inside-avoid">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-xl sm:text-2xl font-semibold min-w-0 print:text-lg">{m.display_name}</h1>
                  {sameEvent && (
                    <span className="mt-1.5 inline-flex items-center text-[11px] font-medium bg-white/15 text-white/90 rounded-full px-2.5 py-1">
                      {m.event_name || "Event member"}
                    </span>
                  )}
                </div>
                {statusPill}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {chips.map((c) => <span key={c} className="text-xs font-medium bg-white/15 rounded-full px-3 py-1">{c}</span>)}
              </div>
              {!m.connected && m.request_status !== "closed" && (
                <p className="mt-3.5 flex items-center gap-1.5 text-[13px] text-white/75 print:hidden">
                  <IconLock className="h-3.5 w-3.5 shrink-0" />
                  {selfServiceConnection
                    ? "Accepting a request shares phone numbers directly; ZOUJJ does not coordinate."
                    : viewerSelfService
                      ? "Your self-service requests show phone numbers after the other member accepts."
                      : "Clear photos and compatibility Q&A unlock after they accept. WhatsApp numbers unlock by mutual consent after Q&A."}
                </p>
              )}
            </section>

            {/* Details */}
            <section className="profile-about bg-white border border-neutral-200 rounded-2xl shadow-sm p-5 sm:p-6 print:break-inside-avoid print:p-3">
              <h2 className="text-[15px] font-semibold print:text-sm">About</h2>
              <div className="mt-3.5 space-y-4 print:mt-2 print:space-y-2.5">
                {factSections.map((section) => {
                  const items = section.items.filter(([, v]) => v);
                  if (items.length === 0) return null;
                  return (
                    <div key={section.title}>
                      <h3 className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400 mb-2 print:text-[9px] print:mb-1">{section.title}</h3>
                      <dl className="grid grid-cols-2 gap-x-6 gap-y-3.5 text-sm print:grid-cols-2 print:gap-x-4 print:gap-y-2 print:text-[11px]">
                        {items.map(([k, v]) => (
                          <div key={k}><dt className="text-xs text-neutral-400 print:text-[9px]">{k}</dt><dd className="font-medium mt-0.5 print:mt-0">{v}</dd></div>
                        ))}
                      </dl>
                    </div>
                  );
                })}
              </div>
              {(m.comments || m.bio || preferenceLines.length > 0) && (
                <div className="mt-5 pt-4 border-t border-neutral-100 print:mt-2.5 print:pt-2">
                  <h3 className="text-[13px] font-semibold text-neutral-700 print:text-[11px]">About You &amp; Partner Requirements</h3>
                  {aboutText && (
                    <p className="mt-1.5 text-sm text-neutral-600 whitespace-pre-line print:mt-1 print:text-[11px]">{aboutText}</p>
                  )}
                  {preferenceLines.length > 0 && (
                    <ul className="mt-2 space-y-0.5 text-sm text-neutral-600 print:mt-1 print:text-[11px]">
                      {preferenceLines.map((line) => <li key={line}>{line}</li>)}
                    </ul>
                  )}
                  {requirementsText && (
                    <p className="mt-2 text-sm text-neutral-600 whitespace-pre-line print:mt-1 print:text-[11px]">{requirementsText}</p>
                  )}
                </div>
              )}
            </section>

            {/* Contact (interactive actions are hidden in the printed/PDF profile) */}
            <section className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-5 sm:p-6 print:hidden">
              <h2 className="text-[15px] font-semibold">Contact &amp; Compatibility</h2>
              {differentGroup ? (
                <p className="mt-3 text-sm text-neutral-500">
                  This profile belongs to another group, so requests and contact details are not available here.
                </p>
              ) : m.connected ? (
                <div className="mt-3.5 space-y-3">
                  <div className="grid sm:grid-cols-2 gap-3">
                    {m.mobile ? (
                      <a
                        href={waUrl ?? `tel:${m.mobile}`}
                        target={waUrl ? "_blank" : undefined}
                        rel={waUrl ? "noopener noreferrer" : undefined}
                        className="flex items-center gap-3 rounded-xl border border-[#440D10]/25 bg-[#440D10]/[0.03] px-4 py-3 hover:border-[#440D10]/50 transition-colors"
                      >
                        <span className="grid place-items-center h-9 w-9 rounded-full bg-[#440D10]/10 text-[#440D10] shrink-0"><IconPhone /></span>
                        <span className="min-w-0">
                          <span className="block text-[11px] text-neutral-500">{selfServiceConnection ? "WhatsApp / Mobile (Request accepted)" : "WhatsApp / Mobile (Mutually Shared)"}</span>
                          <span className="block text-sm font-semibold text-[#440D10] truncate">{m.mobile}</span>
                        </span>
                      </a>
                    ) : (
                      <div className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3">
                        <span className="grid place-items-center h-9 w-9 rounded-full bg-neutral-200/70 text-neutral-500 shrink-0"><IconLock className="h-4 w-4" /></span>
                        <span className="min-w-0">
                          <span className="block text-[11px] text-neutral-400">WhatsApp / Mobile</span>
                          <span className="block text-xs font-medium text-neutral-600">{selfServiceConnection ? "Shown after request acceptance" : "Shared after mutual consent in Q&A"}</span>
                        </span>
                      </div>
                    )}
                    <a href={m.email ? `mailto:${m.email}` : undefined} className="flex items-center gap-3 rounded-xl border border-neutral-200 px-4 py-3 hover:border-[#440D10]/40 transition-colors">
                      <span className="grid place-items-center h-9 w-9 rounded-full bg-[#440D10]/10 text-[#440D10] shrink-0"><IconMail /></span>
                      <span className="min-w-0"><span className="block text-[11px] text-neutral-400">Email</span><span className="block text-sm font-semibold truncate break-all">{m.email || "-"}</span></span>
                    </a>
                  </div>
                  {m.request_id && !selfServiceConnection && (
                    <Link
                      href={`/lounge/qa/${m.request_id}`}
                      className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#440D10] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#5a1419] active:scale-[0.98] transition-all"
                    >
                      Open Compatibility Q&amp;A &amp; Options
                    </Link>
                  )}
                </div>
              ) : m.request_status === "closed" ? (
                <div className="mt-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4 space-y-2">
                  <p className="text-sm font-medium text-neutral-800 text-right" dir="rtl" lang="ur">
                    {FINAL_OPTIONS.close.textUr}
                  </p>
                  <p className="text-xs text-neutral-500">
                    This interaction has been respectfully closed. Compatibility Q&amp;A and number exchange are no longer active.
                  </p>
                </div>
              ) : m.request_status === "pending_admin" ? (
                <p className="mt-2.5 text-sm text-neutral-500">
                  Your request is currently under review by the ZOUJJ matchmaking team before delivery.
                </p>
              ) : m.request_status === "pending" ? (
                <p className="mt-2.5 text-sm text-neutral-500">
                  {m.request_outgoing
                    ? selfServiceConnection ? "Your request is pending; phone numbers show if they accept." : "Your request is pending - compatibility answers unlock once they accept."
                    : <>They sent you a request. <Link href="/lounge/requests" className="font-semibold text-[#440D10] hover:underline">Respond</Link></>}
                </p>
              ) : m.request_status === "rejected" || m.request_status === "admin_rejected" ? (
                <p className="mt-2.5 text-sm text-neutral-500">This request was declined.</p>
              ) : viewerCannotSelfSend ? (
                <div className="mt-3.5 space-y-3">
                  {needsUpgrade ? (
                    <div className="rounded-xl border border-[#440D10]/25 bg-[#440D10]/[0.04] p-4 space-y-2.5">
                      <p className="text-sm font-bold text-[#440D10] text-right" dir="rtl" lang="ur">
                        {UPGRADE_NOTICE.titleUr}
                      </p>
                      <p className="text-sm text-neutral-800 text-right leading-relaxed" dir="rtl" lang="ur">
                        {UPGRADE_NOTICE.bodyUr}
                      </p>
                      <p className="text-xs text-neutral-600">{UPGRADE_NOTICE.bodyEn}</p>
                      <Link
                        href="/lounge/packages?highlight=managed#managed-packages"
                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#440D10] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5a1419] transition-colors"
                      >
                        <span dir="rtl" lang="ur">{UPGRADE_NOTICE.ctaUr}</span>
                        <span>· {UPGRADE_NOTICE.ctaEn}</span>
                      </Link>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#440D10]/20 bg-[#440D10]/[0.03] p-4 space-y-2">
                      {/* "Managed by ZOUJJ Team" only when the *profile* is genuinely
                          admin-managed - not merely because the viewer is on a paid tier. */}
                      {m.is_admin_managed && (
                        <p className="text-sm font-bold text-[#440D10] text-right" dir="rtl" lang="ur">
                          {BIG_PACKAGE_MANAGED_NOTICE.titleUr}
                        </p>
                      )}
                      <p className="text-sm text-neutral-800 text-right leading-relaxed" dir="rtl" lang="ur">
                        {BIG_PACKAGE_MANAGED_NOTICE.bodyUr}
                      </p>
                      <p className="text-xs text-neutral-600">{BIG_PACKAGE_MANAGED_NOTICE.bodyEn}</p>
                      {m.is_admin_managed && (
                        <button
                          type="button"
                          disabled
                          className="mt-1 inline-flex min-h-10 items-center justify-center rounded-lg bg-neutral-200 px-4 py-2 text-xs font-semibold text-neutral-500 cursor-not-allowed"
                        >
                          Managed by ZOUJJ Team
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-3.5 max-w-sm">
                  <p className="text-sm text-neutral-500 mb-2">
                    {viewerSelfService
                      ? "Send a simple request. If accepted, both phone numbers are shared and you connect directly."
                      : "Send a request to connect, review compatibility Q&A, and mutually exchange contact details."}
                  </p>
                  {!eventContactAllowance && !viewerSelfService && (
                    <p className="text-xs text-neutral-400 mb-3">
                      {points.used} used, {points.total} left
                      {share?.they_offered ? " · free if you send (they offered to share)" : " · 1 point per request"}
                    </p>
                  )}
                  {!viewerSelfService && points.total < 1 && !share?.they_offered && !hasEventAllowanceLeft ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2">
                      <p className="text-sm font-medium text-amber-900">No contact points left</p>
                      <p className="text-xs text-amber-800 text-right" dir="rtl" lang="ur">
                        رابطہ پوائنٹس ختم ہو چکے ہیں۔ پیکیج خریدیں یا ریفرل ان لاکس حاصل کریں۔
                      </p>
                      <Link
                        href="/lounge/packages"
                        className="inline-flex min-h-10 w-full items-center justify-center rounded-lg bg-[#440D10] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5a1419]"
                      >
                        Get more points
                      </Link>
                    </div>
                  ) : (
                    <RequestButton
                      recipient={m.id}
                      questions={unanswered}
                      skipQuestionsForTierCheck={viewerTier !== m.package_tier}
                      selfService={viewerSelfService}
                      label={viewerSelfService ? "Send request" : share?.they_offered ? "Send request (free)" : "Send contact request"}
                      contactAllowance={eventContactAllowance}
                    />
                  )}
                  {canOfferFreeShare && (
                    <ShareButton
                      other={m.id}
                      iOffered={!!share?.i_offered}
                      theyOffered={!!share?.they_offered}
                    />
                  )}
                </div>
              )}
            </section>

            {!viewerIsAdminManaged && !profile?.is_profile_locked && (
              <div className="flex justify-center print:hidden">
                <BlockButton blockedId={m.id} />
              </div>
            )}
          </div>
        </div>
      </div>
      {profile?.role === "admin" && (
        <NavyGoldProfile
          name={m.display_name}
          profession={m.profession}
          photoUrl={photoUrl}
          initials={initials}
          details={navyDetails}
          location={navyLocation}
          family={navyFamily}
          requirements={requirementsCardText}
          about={aboutText}
          profileCode={m.profile_code}
        />
      )}
      {m.request_id && m.request_status === "accepted" && !selfServiceConnection && <QAFloatingButton connectionId={m.request_id} />}
    </main>
  );
}

function Self({ email, isAdmin }: { email?: string | null; isAdmin: boolean }) {
  return (
    <main className="min-h-screen bg-neutral-50">
      <AppHeader email={email} isAdmin={isAdmin} />
      <div className="max-w-xl mx-auto px-4 py-16 text-center max-md:pb-24">
        <p className="text-sm text-neutral-500">This is your own profile.</p>
        <Link href="/lounge/profile" className="inline-flex items-center min-h-11 mt-4 bg-[#440D10] hover:bg-[#5a1419] text-white rounded-lg px-5 text-sm font-semibold transition-colors">View profile</Link>
      </div>
    </main>
  );
}

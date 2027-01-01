import Link from "next/link";
import AppHeader from "@/components/app-header";
import Photo from "@/components/photo";
import { requireCompleteMember } from "@/lib/member";
import { signVariant } from "@/lib/photos";
import { getEnabledFilters } from "@/lib/directory-filters";
import { isPhotoExemptProfession, PHOTO_EXEMPT_EMPTY_LABEL } from "@/lib/options";
import { formatEventDate, isEventProfile, type ZoujjEvent } from "@/lib/events";

export const instant = false;
const PAGE = 12;

type Row = {
  id: string; display_name: string; city: string | null; current_city: string | null; area: string | null; age: number | null;
  profession: string | null; photo_key: string | null; photo_privacy: string | null; connected: boolean; created_at: string;
  profile_code: string | null;
};

// Photo variant each viewer may sign: clear only when connected or the member
// chose "Visible to all members"; "Visible only after I accept" shows nothing.
function canSeeClear(r: Pick<Row, "connected" | "photo_privacy">) {
  return r.connected || r.photo_privacy === "Visible to all members";
}
function canSeePhoto(r: Pick<Row, "connected" | "photo_privacy">) {
  return canSeeClear(r) || r.photo_privacy !== "Visible only after I accept a request";
}

function IconUsers({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}
function IconSearch({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
    </svg>
  );
}
function IconLock({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}
function IconCalendar({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4" /><path d="M8 2v4" /><path d="M3 10h18" />
    </svg>
  );
}
function IconPin({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" />
    </svg>
  );
}

type EventBanner = Pick<ZoujjEvent, "id" | "name" | "city" | "venue" | "event_date">;


export default async function MembersPage({ searchParams }: PageProps<"/lounge/members">) {
  const sp = await searchParams;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]?.[0] : sp[k]) as string | undefined;
  
  // City filter: pass raw value to RPC which normalizes both sides
  const cityParam = one("city")?.trim() || null;
  const city = cityParam && cityParam !== "Overseas" ? cityParam : null;
  const overseas = cityParam === "Overseas";
  
  const ageMin = Number(one("age_min")) || null;
  const ageMax = Number(one("age_max")) || null;
  const search = (one("search") ?? "").trim().slice(0, 100) || null;
  const after = one("after"); // "<iso>_<uuid>"
  const [afterCreated, afterId] = after?.split("_") ?? [];

  // Extract filter params (future filters will auto-flow through)
  const maritalStatus = one("marital_status") || null;
  const education = one("education") || null;
  const profession = one("profession") || null;
  const sect = one("sect") || null;
  
  const enabledFilters = getEnabledFilters();

  const { supabase, user, profile } = await requireCompleteMember();
  const { data: me } = await supabase.from("profiles").select("gender, is_admin_managed, event_id").eq("id", user.id).single();
  const isManagedPresentation = !!me?.is_admin_managed || !!profile?.is_admin_managed;

  // Event members only see their own event: directory_page scopes rows by the
  // caller's profiles.event_id in the DB, so the UI just loads the event row
  // for the context banner. Main members (event_id null) are unchanged.
  const eventId = isEventProfile(me?.event_id) ? me.event_id : null;
  let event: EventBanner | null = null;
  if (eventId) {
    const { data: ev } = await supabase
      .from("zoujj_events")
      .select("id, name, city, venue, event_date")
      .eq("id", eventId)
      .maybeSingle();
    event = (ev as EventBanner | null) ?? null;
  }
  const lookingFor = me?.gender === "male" ? "female" : me?.gender === "female" ? "male" : null;
  // Gender filter: empty = the matrimonial default (opposite gender);
  // "all" = no gender filter. In managed presentation mode, show all shortlisted profiles by default unless filtered.
  const g = one("gender");
  const gender = g === "female" || g === "male" ? g : g === "all" ? null : isManagedPresentation ? null : lookingFor;

  const { data, error } = await supabase.rpc("directory_page", {
    p_city: city, p_age_min: ageMin, p_age_max: ageMax, p_gender: gender,
    p_marital_status: maritalStatus, p_education: education, p_profession: profession, p_sect: sect,
    p_overseas: overseas, p_search: search,
    p_after_created: afterCreated || null, p_after_id: afterId || null, p_limit: PAGE + 1,
  });
  const rows = (data ?? []) as Row[];
  const hasMore = rows.length > PAGE;
  const page = rows.slice(0, PAGE);

  // Blurred variant unless connected/public - the unblurred file is never sent otherwise.
  const blurred = await signVariant(supabase, page.filter((r) => r.photo_key && !canSeeClear(r) && canSeePhoto(r)).map((r) => r.photo_key!), "blur");
  const clear = await signVariant(supabase, page.filter((r) => r.photo_key && canSeeClear(r)).map((r) => r.photo_key!), "thumb");

  const qs = (extra: Record<string, string | null>) => {
    const p = new URLSearchParams();
    if (cityParam) p.set("city", cityParam);
    if (ageMin) p.set("age_min", String(ageMin));
    if (ageMax) p.set("age_max", String(ageMax));
    if (search) p.set("search", search);
    if (g === "female" || g === "male" || g === "all") p.set("gender", g);
    if (maritalStatus) p.set("marital_status", maritalStatus);
    if (education) p.set("education", education);
    if (profession) p.set("profession", profession);
    if (sect) p.set("sect", sect);
    for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
    return `?${p}`;
  };
  const last = page[page.length - 1];
  const filtering = !!(cityParam || ageMin || ageMax || search || g === "female" || g === "male" || g === "all" || maritalStatus || education || profession || sect);

  return (
    <main className="min-h-screen bg-neutral-50">
      <AppHeader email={user.email} isAdmin={profile?.role === "admin"} />
      <div className="max-w-5xl mx-auto px-4 py-6 sm:py-8 space-y-5 max-md:pb-24">

        {/* Branded header */}
        <div className="rounded-2xl shadow-sm p-5 sm:p-6 text-white bg-gradient-to-br from-[#440D10] to-[#7a2230]">
          <div className="flex items-center gap-3">
            <span className="grid place-items-center h-10 w-10 rounded-full bg-white/15 shrink-0">
              <IconUsers className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-semibold leading-tight">
                {isManagedPresentation ? "Curated Shortlist" : "Member Directory"}
              </h1>
              <p className="text-[13px] text-white/75 mt-0.5">
                {isManagedPresentation
                  ? "Profiles personally shortlisted for you by your ZOUJJ consultant."
                  : "Clear photos and compatibility Q&A unlock after a contact request is accepted."}
              </p>
            </div>
          </div>
        </div>

        {/* Event context banner: only for members with profiles.event_id set */}
        {event && (
          <section aria-label="Event directory" className="rounded-2xl border border-[#440D10]/15 bg-[#FBF4E7] shadow-sm p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <span className="grid place-items-center h-9 w-9 rounded-full bg-[#440D10] text-[#FBF4E7] shrink-0">
                <IconCalendar className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#440D10]/70">Event directory</p>
                <h2 className="text-[15px] sm:text-base font-semibold text-[#440D10] leading-tight break-words">{event.name}</h2>
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[#6b3a30]">
                  <span className="inline-flex items-center gap-1.5">
                    <IconCalendar className="h-3.5 w-3.5 text-[#440D10]" />
                    {formatEventDate(event.event_date) || event.event_date}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <IconPin className="h-3.5 w-3.5 text-[#440D10]" />
                    {[event.venue, event.city].filter(Boolean).join(", ")}
                  </span>
                </div>
              </div>
            </div>
            <p className="mt-3 pt-3 border-t border-[#440D10]/10 text-[13px] text-[#6b3a30]">
              These are members of this event. You can only see and connect with fellow attendees here.
            </p>
          </section>
        )}

        {/* Filters - rendered dynamically from directory-filters config */}
        <form className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-4 flex flex-wrap gap-3 items-end">
          {/* Gender filter */}
          <label className="min-w-[200px] flex-1 max-w-sm block">
            <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wide">Gender</span>
            <select name="gender" defaultValue={g === "female" || g === "male" || g === "all" ? g : ""} className="mt-1.5 w-full min-h-11 border border-neutral-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#440D10]/30 focus:border-[#440D10]/50">
              <option value="">{lookingFor === "female" ? "Bride (Female)" : lookingFor === "male" ? "Groom (Male)" : "All members"}</option>
              {lookingFor !== "female" && <option value="female">Bride (Female)</option>}
              {lookingFor !== "male" && <option value="male">Groom (Male)</option>}
              <option value="all">Everyone</option>
            </select>
          </label>
          <label className="min-w-[220px] flex-1 max-w-sm block">
            <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wide">Search profiles</span>
            <input
              type="search"
              name="search"
              defaultValue={search ?? ""}
              maxLength={100}
              placeholder="Name, city, profession or profile code"
              className="mt-1.5 w-full min-h-11 border border-neutral-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#440D10]/30 focus:border-[#440D10]/50"
            />
          </label>
          {/* Enabled filters from config */}
          {enabledFilters.filter(f => !["city", "gender", "age"].includes(f.key)).map((f) => (
            <label key={f.key} className="w-[170px] block">
              <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wide">{f.label}</span>
              <select name={f.queryParam ?? f.key} defaultValue={one(f.queryParam ?? f.key) ?? ""} className="mt-1.5 w-full min-h-11 border border-neutral-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#440D10]/30 focus:border-[#440D10]/50">
                <option value="">Any {f.label.toLowerCase()}</option>
                {f.options?.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
              </select>
            </label>
          ))}
          {/* Submit button */}
          <div className="flex gap-2">
            <button className="min-h-11 inline-flex items-center justify-center gap-2 bg-[#440D10] hover:bg-[#5a1419] active:scale-[0.97] text-white rounded-lg px-4 py-2 text-sm font-semibold transition-all">
              <IconSearch /> Filter
            </button>
            {filtering && <Link href="/lounge/members" className="min-h-11 inline-flex items-center border border-neutral-200 rounded-lg px-4 py-2 text-sm text-neutral-600 hover:bg-neutral-50 transition-colors">Reset</Link>}
          </div>
        </form>

        {!isManagedPresentation && lookingFor && (
          <div className="flex justify-end">
            {g === "all" ? (
              <Link href={`/lounge/members${qs({})}`} className="text-[13px] font-semibold text-[#440D10] hover:underline">
                Show opposite gender only
              </Link>
            ) : (
              <Link href={`/lounge/members${qs({ gender: "all" })}`} className="text-[13px] font-semibold text-[#440D10] hover:underline">
                Show all genders
              </Link>
            )}
          </div>
        )}

        {error && <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-4 py-3">Could not load members. Please try again.</p>}
        {!error && page.length === 0 && (
          <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-10 text-center">
            <span className="mx-auto grid place-items-center h-12 w-12 rounded-full bg-[#440D10]/10 text-[#440D10]"><IconUsers className="h-6 w-6" /></span>
            <p className="mt-3 text-sm text-neutral-500">{filtering ? "No members match these filters yet." : event ? "No other members of this event to show yet." : "No members to show yet."}</p>
            {filtering && <Link href="/lounge/members" className="mt-2 inline-block text-[13px] font-semibold text-[#440D10] hover:underline">Clear filters</Link>}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {page.map((r) => {
            const img = r.photo_key && canSeePhoto(r) ? (canSeeClear(r) ? clear : blurred).get(r.photo_key) : undefined;
            return (
              <Link key={r.id} href={`/lounge/members/${r.id}`} className="group bg-white border border-neutral-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md hover:border-[#440D10]/30 active:scale-[0.98] transition-all">
                <div className="relative">
                  <Photo
                    webp={img?.webp ?? null}
                    jpg={img?.jpg ?? null}
                    alt=""
                    emptyLabel={isPhotoExemptProfession(r.profession) ? PHOTO_EXEMPT_EMPTY_LABEL : undefined}
                    emptyCode={isPhotoExemptProfession(r.profession) ? undefined : r.profile_code}
                    className="w-full aspect-[4/5] object-cover bg-gradient-to-br from-[#440D10]/10 to-[#7a2230]/15"
                  />
                  {r.connected ? (
                    <span className="absolute top-2 right-2 inline-flex items-center gap-1 text-[10px] font-semibold bg-white/95 text-[#440D10] rounded-full px-2 py-1 shadow-sm">Connected</span>
                  ) : (
                    <span className="absolute top-2 right-2 inline-flex items-center gap-1 text-[10px] font-semibold bg-black/45 text-white rounded-full px-2 py-1 backdrop-blur-sm"><IconLock /> Locked</span>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/25 to-transparent p-3 pt-10">
                    <p className="text-white font-semibold text-[15px] leading-tight truncate">{r.display_name}{r.age ? `, ${r.age}` : ""}</p>
                    <p className="text-white/80 text-xs truncate mt-0.5">{[r.area, r.current_city || r.city].filter(Boolean).join(", ") || "-"}</p>
                  </div>
                </div>
                <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                  <p className="text-xs text-neutral-500 truncate">{r.profession || "Member"}</p>
                  <span className="text-xs font-semibold text-[#440D10] group-hover:translate-x-0.5 transition-transform shrink-0">View →</span>
                </div>
              </Link>
            );
          })}
        </div>

        <div className="flex justify-between items-center">
          {after ? <Link href={`/lounge/members${qs({})}`} className="min-h-11 inline-flex items-center text-sm font-medium border border-neutral-200 rounded-lg px-4 bg-white hover:bg-neutral-50 transition-colors">← First page</Link> : <span />}
          {hasMore && last && (
            <Link href={`/lounge/members${qs({ after: `${last.created_at}_${last.id}` })}`} className="min-h-11 inline-flex items-center text-sm font-semibold bg-[#440D10] hover:bg-[#5a1419] active:scale-[0.97] text-white rounded-lg px-5 transition-all">Next page →</Link>
          )}
        </div>
      </div>
    </main>
  );
}

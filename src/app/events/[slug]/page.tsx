import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import PackagesFooter from "@/app/packages/packages-footer";
import PackagesHeader from "@/app/packages/packages-header";
import {
  formatEventDate,
  isValidEventSlug,
  signupPathForEvent,
  type ZoujjEvent,
} from "@/lib/events";
import { createClient } from "@/lib/supabase/server";
import { getMyEventRegistration } from "./data";
import { attendeeLabel, formatPkr, normalizeEntryFee } from "./fee";
import JoinCard from "./join-card";

export const instant = false;

type EventPageProps = {
  params: Promise<{ slug: string }>;
};

/**
 * Entry fee column added by supabase/migrations/057_event_entry_fee.sql.
 * Optional here so the page keeps compiling and renders as free entry until
 * the shared ZoujjEvent type and the migration are in place.
 */
type EventFeeFields = {
  entry_fee_pkr?: number | string | null;
};

type EventRow = ZoujjEvent & EventFeeFields;

/**
 * Public event row via event_by_slug(p_slug). PostgREST returns either the
 * composite row object or a one-element array depending on how the SQL
 * function is declared, so both shapes are accepted.
 */
const getEventBySlug = cache(async (slug: string): Promise<EventRow | null> => {
  if (!isValidEventSlug(slug)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("event_by_slug", { p_slug: slug });
  if (error || !data) return null;
  const row = (Array.isArray(data) ? data[0] : data) as EventRow | null | undefined;
  if (!row || typeof row !== "object") return null;
  return row;
});

function formatEventDay(dateIso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateIso ?? "");
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      !Number.isNaN(date.getTime()) &&
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    ) {
      try {
        return new Intl.DateTimeFormat("en-GB", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        }).format(date);
      } catch {
        // Fall through to the shared formatter below.
      }
    }
  }
  return formatEventDate(dateIso);
}

function defaultPitch(event: ZoujjEvent): string {
  const city = event.city?.trim() || "your city";
  return `Meet marriage-minded people from ${city} in person. Register to join this event and connect with other attendees inside Zoujj — you will only see and contact people who are part of this event.`;
}

function CalendarIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function TicketIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d="M3 9a3 3 0 0 0 0 6v3a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-3a3 3 0 0 1 0-6V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v3Z" />
      <path d="M13 5v14" strokeDasharray="2 3" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

export async function generateMetadata({ params }: EventPageProps): Promise<Metadata> {
  const { slug } = await params;
  const event = await getEventBySlug(slug);
  if (!event) {
    return {
      title: "Event not found | Zoujj",
      description: "This Zoujj event could not be found.",
    };
  }
  const dateText = event.event_date ? formatEventDay(event.event_date) : "";
  const description =
    event.description?.trim() ||
    `Register for ${event.name}${dateText ? ` on ${dateText}` : ""}${
      event.city ? ` in ${event.city}` : ""
    } and connect with attendees inside Zoujj.`;
  return {
    title: `${event.name} | Zoujj`,
    description,
    openGraph: {
      title: event.name,
      description,
      type: "website",
    },
  };
}

export default async function EventLandingPage({ params }: EventPageProps) {
  const { slug } = await params;
  const event = await getEventBySlug(slug);
  if (!event) notFound();

  const eventName = event.name?.trim() || "Zoujj Event";
  const eventSlug = event.slug?.trim() || slug;
  const city = event.city?.trim() || "";
  const venue = event.venue?.trim() || "";
  const dateText = event.event_date?.trim()
    ? formatEventDay(event.event_date)
    : "Date to be announced";
  const timeLabel = event.time_label?.trim() || null;
  const pitch = event.description?.trim() || defaultPitch(event);
  const registrationOpen = event.registration_open !== false;
  const signupHref = signupPathForEvent(eventSlug);
  const entryFee = normalizeEntryFee(event.entry_fee_pkr);
  const feeLine =
    entryFee > 0
      ? `Entry ${formatPkr(entryFee)} per person.`
      : "Entry is free.";

  // Current visitor: signed-in users see the join card / their registration;
  // guests keep the Register button that carries the slug into signup.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isSignedIn = Boolean(user);
  const registration =
    user && event.id ? await getMyEventRegistration(event.id, user.id) : null;

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF6F0] text-[#2d2426]">
      <PackagesHeader />

      <main className="relative flex-1 overflow-hidden bg-[#FBF7F2]">
        {/* Soft maroon and gold backdrop accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          <div className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[#440D10]/[0.06] blur-3xl" />
          <div className="absolute -right-20 top-24 h-64 w-64 rounded-full bg-[#C89546]/[0.14] blur-3xl" />
          <div className="absolute bottom-0 left-1/2 h-56 w-[36rem] -translate-x-1/2 rounded-full bg-[#440D10]/[0.05] blur-3xl" />
        </div>

        <div className="relative mx-auto w-full max-w-3xl px-5 pb-14 pt-10 sm:px-8 sm:pb-20 sm:pt-14">
          {/* Hero */}
          <header className="text-center">
            <p className="inline-flex items-center gap-2 rounded-full border border-[#440D10]/15 bg-white/80 px-4 py-1.5 text-[12px] font-bold uppercase tracking-[0.16em] text-[#440D10] shadow-[0_2px_10px_rgba(68,13,16,0.06)]">
              <span className="inline-block h-[7px] w-[7px] rounded-full bg-[#C89546]" />
              Zoujj Event{city ? ` · ${city}` : ""}
            </p>
            <h1 className="mt-5 font-serif text-[clamp(2rem,5.5vw,3.25rem)] font-medium leading-[1.12] tracking-[-0.01em] text-[#440D10]">
              {eventName}
            </h1>
            <p className="mx-auto mt-4 max-w-xl whitespace-pre-line text-[15px] leading-relaxed text-[#5c5355] sm:text-base">
              {pitch}
            </p>
          </header>

          {/* Details + registration card */}
          <section
            aria-label="Event details and registration"
            className="mt-9 rounded-[28px] border border-[#eadfd5] bg-white p-5 shadow-[0_18px_50px_rgba(68,13,16,0.09)] sm:p-8"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-3.5 rounded-2xl bg-[#FAF6F0] p-4 sm:p-5">
                <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#440D10]/10 text-[#440D10]">
                  <CalendarIcon />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8a6f63]">
                    Date
                  </p>
                  <p className="mt-1 font-serif text-lg font-semibold leading-snug text-[#440D10]">
                    {dateText}
                  </p>
                  {timeLabel && (
                    <p className="mt-0.5 text-sm text-[#5c5355]">{timeLabel}</p>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-3.5 rounded-2xl bg-[#FAF6F0] p-4 sm:p-5">
                <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#440D10]/10 text-[#440D10]">
                  <PinIcon />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8a6f63]">
                    Venue
                  </p>
                  <p className="mt-1 font-serif text-lg font-semibold leading-snug text-[#440D10]">
                    {venue || "Venue to be announced"}
                  </p>
                  {city && <p className="mt-0.5 text-sm text-[#5c5355]">{city}</p>}
                </div>
              </div>
            </div>

            {/* Entry fee */}
            <div className="mt-4 flex items-start gap-3.5 rounded-2xl border border-[#e2cfae] bg-[#FBF4E6] px-4 py-4 sm:px-5">
              <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#440D10] shadow-[0_2px_10px_rgba(68,13,16,0.08)]">
                <TicketIcon />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-relaxed text-[#440D10] sm:text-[15px]">
                  {feeLine}
                </p>
                {entryFee > 0 && (
                  <p className="mt-1 text-sm leading-relaxed text-[#6b5142]">
                    Parents accompanying you count as attendees. For example, a
                    candidate coming with mother and father is{" "}
                    {attendeeLabel(3)} ({formatPkr(entryFee * 3)}).
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 border-t border-[#f0e7df] pt-6">
              {isSignedIn ? (
                <>
                  {registration ? (
                    <JoinCard
                      eventId={event.id}
                      eventSlug={eventSlug}
                      eventName={eventName}
                      entryFee={entryFee}
                      registration={registration}
                    />
                  ) : registrationOpen ? (
                    <JoinCard
                      eventId={event.id}
                      eventSlug={eventSlug}
                      eventName={eventName}
                      entryFee={entryFee}
                      registration={null}
                    />
                  ) : (
                    <div
                      role="status"
                      className="rounded-2xl border border-[#e2cfae] bg-[#FBF4E6] px-5 py-4 text-center"
                    >
                      <p className="text-base font-semibold text-[#440D10]">
                        Registration for this event is closed.
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-[#6b5142]">
                        New registrations are no longer being accepted for {eventName}.
                      </p>
                    </div>
                  )}

                  <p className="mt-5 text-center text-sm text-[#5c5355]">
                    <Link
                      href="/lounge"
                      className="font-semibold text-[#440D10] underline decoration-[#440D10]/30 underline-offset-4 transition-colors hover:decoration-[#440D10]"
                    >
                      Go to your Zoujj lounge
                    </Link>
                  </p>
                </>
              ) : (
                <div className="text-center">
                  {registrationOpen ? (
                    <>
                      <Link
                        href={signupHref}
                        className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-br from-[#8c2440] to-[#440D10] px-7 py-3.5 text-base font-semibold text-white shadow-[0_10px_24px_rgba(68,13,16,0.26)] transition-all hover:opacity-95 active:scale-[0.98] sm:w-auto sm:min-w-[290px]"
                      >
                        Register for this event
                        <ArrowIcon />
                      </Link>
                      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#6b5142]">
                        {entryFee > 0
                          ? `Entry fee: ${formatPkr(entryFee)} per person. Parents accompanying you count as attendees.`
                          : "Entry is free."}
                      </p>
                    </>
                  ) : (
                    <div
                      role="status"
                      className="rounded-2xl border border-[#e2cfae] bg-[#FBF4E6] px-5 py-4 text-center"
                    >
                      <p className="text-base font-semibold text-[#440D10]">
                        Registration for this event is closed.
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-[#6b5142]">
                        New registrations are no longer being accepted for {eventName}. If
                        you already registered, log in to your Zoujj account to continue.
                      </p>
                    </div>
                  )}

                  <p className="mt-4 text-sm text-[#5c5355]">
                    Already a Zoujj member?{" "}
                    <Link
                      href="/login"
                      className="font-semibold text-[#440D10] underline decoration-[#440D10]/30 underline-offset-4 transition-colors hover:decoration-[#440D10]"
                    >
                      Log in
                    </Link>
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* Event-only visibility note */}
          <aside
            aria-label="Who can see and contact you"
            className="mt-6 flex items-start gap-3.5 rounded-2xl border border-[#440D10]/12 bg-[#440D10]/[0.04] px-4 py-4 sm:px-5"
          >
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#440D10] shadow-[0_2px_10px_rgba(68,13,16,0.08)]">
              <LockIcon />
            </span>
            <p className="text-sm leading-relaxed text-[#4b3b3d]">
              <strong className="font-semibold text-[#440D10]">
                Attendees will only see and contact people from this event.
              </strong>{" "}
              Your profile stays within this event&apos;s circle and is never shown to the
              main Zoujj directory.
            </p>
          </aside>
        </div>
      </main>

      <PackagesFooter />
    </div>
  );
}

"use client";

import { useActionState } from "react";
import Spinner from "@/components/spinner";
import { DEFAULT_EVENT_CONTACT_LIMIT } from "@/lib/events";
import { moveEventApplicantToMain, upsertEvent, type EventActionState } from "./actions";

const input =
  "w-full border border-neutral-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#440D10]/30";

function Note({ s }: { s: EventActionState }) {
  if (s.error) return <p className="text-xs text-red-600 mt-1.5">{s.error}</p>;
  if (s.ok) return <p className="text-xs text-emerald-700 mt-1.5">{s.ok}</p>;
  return null;
}

/** Stored event row shape passed in from the server pages (nullable optional columns). */
export type EventSeed = {
  id: string;
  slug: string;
  name: string;
  city: string;
  venue: string;
  event_date: string;
  time_label: string | null;
  description: string | null;
  contact_limit: number;
  entry_fee_pkr?: number | null;
  registration_open: boolean;
};

function defaultsFor(event?: EventSeed) {
  return {
    id: event?.id ?? "",
    slug: event?.slug ?? "",
    name: event?.name ?? "",
    city: event?.city ?? "",
    venue: event?.venue ?? "",
    event_date: (event?.event_date ?? "").slice(0, 10),
    time_label: event?.time_label ?? "",
    description: event?.description ?? "",
    contact_limit: event?.contact_limit ?? DEFAULT_EVENT_CONTACT_LIMIT,
    entry_fee_pkr: event?.entry_fee_pkr ?? 0,
    registration_open: event?.registration_open !== false,
  };
}

// Uncontrolled fields + a `key` on the edit form (set by the server page from
// event.updated_at) keep the inputs in sync with the stored row after each save.
export function EventForm({ mode, event }: { mode: "create" | "edit"; event?: EventSeed }) {
  const [state, action, pending] = useActionState<EventActionState, FormData>(upsertEvent, {});
  const v = defaultsFor(event);

  return (
    <form action={action} className="space-y-4">
      {mode === "edit" && <input type="hidden" name="id" value={v.id} />}
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="block sm:col-span-2">
          <span className="block text-xs font-medium text-neutral-600 mb-1">Event name</span>
          <input
            name="name"
            required
            maxLength={160}
            defaultValue={v.name}
            placeholder="Zoujj Matchmaking Event, Gulshan Ravi"
            className={input}
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="block text-xs font-medium text-neutral-600 mb-1">Slug (URL)</span>
          <input
            name="slug"
            maxLength={60}
            defaultValue={v.slug}
            placeholder="gulshan-ravi-27-dec"
            pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
            className={`${input} font-mono`}
          />
          <p className="mt-1 text-[11px] text-neutral-400">
            Lowercase letters, numbers and hyphens. Leave blank on a new event to generate it from the name.
          </p>
        </label>
        <label className="block">
          <span className="block text-xs font-medium text-neutral-600 mb-1">Event date</span>
          <input name="event_date" type="date" required defaultValue={v.event_date} className={input} />
        </label>
        <label className="block">
          <span className="block text-xs font-medium text-neutral-600 mb-1">Time label (optional)</span>
          <input
            name="time_label"
            maxLength={80}
            defaultValue={v.time_label}
            placeholder="3:00 PM to 8:00 PM"
            className={input}
          />
        </label>
        <label className="block">
          <span className="block text-xs font-medium text-neutral-600 mb-1">City</span>
          <input name="city" required maxLength={80} defaultValue={v.city} placeholder="Lahore" className={input} />
        </label>
        <label className="block">
          <span className="block text-xs font-medium text-neutral-600 mb-1">Venue</span>
          <input
            name="venue"
            required
            maxLength={160}
            defaultValue={v.venue}
            placeholder="Gulshan Ravi Community Hall"
            className={input}
          />
        </label>
        <label className="block">
          <span className="block text-xs font-medium text-neutral-600 mb-1">Contact limit</span>
          <input
            name="contact_limit"
            type="number"
            required
            min={1}
            max={100}
            defaultValue={v.contact_limit}
            className={input}
          />
          <p className="mt-1 text-[11px] text-neutral-400">
            Outgoing requests allowed per attendee without package credits.
          </p>
        </label>
        <label className="block">
          <span className="block text-xs font-medium text-neutral-600 mb-1">Entry fee (PKR per person)</span>
          <input
            name="entry_fee_pkr"
            type="number"
            min={0}
            max={1000000}
            step={50}
            defaultValue={v.entry_fee_pkr}
            className={input}
          />
          <p className="mt-1 text-[11px] text-neutral-400">
            Charged per person attending, parents included. Profile creation stays free.
          </p>
        </label>
        <label className="flex items-start gap-2.5 text-xs text-neutral-700 cursor-pointer sm:pt-6">
          <input
            type="checkbox"
            name="registration_open"
            defaultChecked={v.registration_open}
            className="mt-0.5 h-4 w-4 accent-[#440D10]"
          />
          <span>
            <strong className="block text-neutral-900">Registration open</strong>
            Attendees can register for this event through its link.
          </span>
        </label>
        <label className="block sm:col-span-2">
          <span className="block text-xs font-medium text-neutral-600 mb-1">Description (optional)</span>
          <textarea
            name="description"
            rows={3}
            maxLength={2000}
            defaultValue={v.description}
            placeholder="Short pitch shown on the event landing page."
            className={`${input} resize-y`}
          />
        </label>
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        <button
          disabled={pending}
          className="min-h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-[#440D10] hover:bg-[#5a1419] px-5 text-sm font-semibold text-white transition-colors disabled:opacity-60"
        >
          {pending && <Spinner />}
          {mode === "create" ? "Create event" : "Save event"}
        </button>
        <Note s={state} />
      </div>
    </form>
  );
}

export function MoveToMainButton({
  userId,
  name,
  eventId,
}: {
  userId: string;
  name: string;
  eventId: string;
}) {
  const [state, action, pending] = useActionState<EventActionState, FormData>(moveEventApplicantToMain, {});
  return (
    <form
      action={action}
      className="inline-flex flex-col items-start"
      onSubmit={(e) => {
        const ok = window.confirm(
          `Move ${name} to the main directory?\n\nThey will leave this event and appear in the main directory. Their profile and requests are kept.`,
        );
        if (!ok) e.preventDefault();
      }}
    >
      <input type="hidden" name="user_id" value={userId} />
      <input type="hidden" name="event_id" value={eventId} />
      <button
        disabled={pending}
        className="whitespace-nowrap border border-neutral-200 hover:border-[#440D10]/30 text-[#440D10] hover:bg-[#440D10]/5 rounded-lg px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-60"
      >
        {pending && <Spinner />}
        Move to main directory
      </button>
      <Note s={state} />
    </form>
  );
}

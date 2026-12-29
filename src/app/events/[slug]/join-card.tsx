"use client";

import { useActionState, useId, useState } from "react";
import { OFFICIAL_WHATSAPP_NUMBER } from "@/lib/matchmaking";
import { joinEvent, type JoinEventState } from "./actions";
import type { EventRegistrationSummary } from "./data";
import {
  ATTENDEE_OPTIONS,
  EVENT_FEE_PAYMENT,
  attendeeLabel,
  formatPkr,
} from "./fee";

const INITIAL_STATE: JoinEventState = { status: "idle" };

type JoinCardProps = {
  eventId: string;
  eventSlug: string;
  eventName: string;
  /** Entry fee per person in PKR (0 means free entry). */
  entryFee: number;
  /** The signed-in visitor's existing registration, when there is one. */
  registration: EventRegistrationSummary | null;
};

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function PaymentInstructions({
  eventName,
  attendees,
  totalPkr,
  paid,
}: {
  eventName: string;
  attendees: number;
  totalPkr: number;
  paid: boolean;
}) {
  if (paid) {
    return (
      <p
        role="status"
        className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-relaxed text-emerald-800"
      >
        <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
          <CheckIcon />
        </span>
        Your payment has been confirmed by the team. See you at the event!
      </p>
    );
  }

  const whatsappText = encodeURIComponent(
    `Assalam o Alaikum, I have joined ${eventName} for ${attendeeLabel(attendees)}. Total entry fee: ${formatPkr(totalPkr)}. I am sending my payment screenshot.`
  );
  const whatsappHref = `https://wa.me/${OFFICIAL_WHATSAPP_NUMBER}?text=${whatsappText}`;

  return (
    <div className="mt-5 rounded-2xl border border-[#e2cfae] bg-[#FBF4E6] p-4 sm:p-5">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8a6f63]">
        {totalPkr > 0 ? "Pay your entry fee" : "Entry fee"}
      </p>

      {totalPkr > 0 ? (
        <>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <p className="font-serif text-2xl font-semibold text-[#440D10]">
              {formatPkr(totalPkr)}
            </p>
            <p className="text-sm text-[#6b5142]">for {attendeeLabel(attendees)}</p>
          </div>

          <dl className="mt-4 space-y-2 rounded-2xl bg-white/80 px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5">
              <dt className="text-[#6b5142]">{EVENT_FEE_PAYMENT.method}</dt>
              <dd className="select-all text-[15px] font-semibold tracking-wide text-[#440D10]">
                {EVENT_FEE_PAYMENT.number}
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5">
              <dt className="text-[#6b5142]">Account title</dt>
              <dd className="font-semibold text-[#440D10]">
                {EVENT_FEE_PAYMENT.accountTitle}
              </dd>
            </div>
          </dl>

          {EVENT_FEE_PAYMENT.qrSrc && (
            <div className="mt-4 flex flex-col items-center gap-2 rounded-2xl bg-white/80 p-3 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={EVENT_FEE_PAYMENT.qrSrc}
                alt="Easypaisa QR code for paying the entry fee"
                width={180}
                height={180}
                loading="lazy"
                className="h-auto w-full max-w-[180px] rounded-xl"
              />
              <p className="text-xs leading-relaxed text-[#6b5142]">
                Scan the QR with Easypaisa, or send the amount to the number above.
              </p>
            </div>
          )}
        </>
      ) : (
        <p className="mt-1 text-sm leading-relaxed text-[#6b5142]">
          Entry to this event is free.
        </p>
      )}

      <p className="mt-4 text-sm leading-relaxed text-[#4b3b3d]">
        Send the payment screenshot on{" "}
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-[#440D10] underline decoration-[#440D10]/30 underline-offset-4 transition-colors hover:decoration-[#440D10]"
        >
          WhatsApp
        </a>{" "}
        and the team will confirm your payment.
      </p>
    </div>
  );
}

function RegistrationPanel({
  eventName,
  attendees,
  totalPkr,
  paid,
}: {
  eventName: string;
  attendees: number;
  totalPkr: number;
  paid: boolean;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8a6f63]">
            Your registration
          </p>
          <h2 className="mt-1 font-serif text-xl font-semibold leading-snug text-[#440D10] sm:text-2xl">
            You&apos;re registered for this event
          </h2>
        </div>
        <span
          className={
            paid
              ? "inline-flex shrink-0 items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800"
              : "inline-flex shrink-0 items-center rounded-full border border-[#e2cfae] bg-[#FBF4E6] px-3 py-1 text-xs font-semibold text-[#8a5a1f]"
          }
        >
          {paid ? "Payment confirmed" : "Payment pending"}
        </span>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3">
        <div className="min-w-0 rounded-2xl bg-[#FAF6F0] p-4">
          <dt className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8a6f63]">
            Attendees
          </dt>
          <dd className="mt-1 font-serif text-xl font-semibold text-[#440D10]">
            {attendees}
          </dd>
          <dd className="mt-0.5 text-xs text-[#5c5355]">
            {attendees === 1 ? "Just you" : "Including accompanying parents"}
          </dd>
        </div>
        <div className="min-w-0 rounded-2xl bg-[#FAF6F0] p-4">
          <dt className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8a6f63]">
            Entry fee
          </dt>
          <dd className="mt-1 font-serif text-xl font-semibold text-[#440D10]">
            {totalPkr > 0 ? formatPkr(totalPkr) : "Free"}
          </dd>
          <dd className="mt-0.5 text-xs text-[#5c5355]">Total for your group</dd>
        </div>
      </dl>

      <PaymentInstructions
        eventName={eventName}
        attendees={attendees}
        totalPkr={totalPkr}
        paid={paid}
      />
    </div>
  );
}

export default function JoinCard({
  eventId,
  eventSlug,
  eventName,
  entryFee,
  registration,
}: JoinCardProps) {
  const [state, formAction, pending] = useActionState(joinEvent, INITIAL_STATE);
  const [attendees, setAttendees] = useState(registration?.attendees ?? 1);
  const selectId = useId();

  const current =
    registration ??
    (state.status === "joined"
      ? { attendees: state.attendees, feePkr: state.totalPkr, paid: false }
      : null);

  const total = entryFee * attendees;

  return (
    <div>
      {current && (
        <RegistrationPanel
          eventName={eventName}
          attendees={current.attendees}
          totalPkr={current.feePkr}
          paid={current.paid}
        />
      )}

      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8a6f63]">
        {current ? "Change attendees" : "Your registration"}
      </p>
      <h2 className="mt-1 font-serif text-xl font-semibold leading-snug text-[#440D10] sm:text-2xl">
        {current ? "Change number of attendees" : "Join this event"}
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-[#5c5355]">
        Choose how many people are attending, including yourself. Parents
        accompanying you count as attendees.
      </p>

      <form action={formAction} className="mt-4 space-y-4">
        <input type="hidden" name="event_id" value={eventId} />
        <input type="hidden" name="slug" value={eventSlug} />

        <div>
          <label
            htmlFor={selectId}
            className="block text-[11px] font-bold uppercase tracking-[0.14em] text-[#8a6f63]"
          >
            Attendees
          </label>
          <select
            id={selectId}
            name="attendees"
            value={attendees}
            onChange={(e) => setAttendees(Number(e.target.value))}
            disabled={pending}
            className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#e2d5c8] bg-[#FAF6F0] px-4 py-2.5 text-base text-[#2d2426] outline-none transition-colors focus:border-[#440D10]/50 focus:ring-2 focus:ring-[#440D10]/15 disabled:opacity-60"
          >
            {ATTENDEE_OPTIONS.map((n) => (
              <option key={n} value={n} className="bg-white text-[#2d2426]">
                {n === 1 ? "1 person (just me)" : `${n} people`}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl border border-[#eadfd5] bg-[#FAF6F0] px-4 py-3.5">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#8a6f63]">
              Total entry fee
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-[#5c5355]">
              {entryFee > 0
                ? `${formatPkr(entryFee)} × ${attendeeLabel(attendees)}`
                : "Free entry."}
            </p>
          </div>
          <p
            aria-live="polite"
            className="font-serif text-2xl font-semibold text-[#440D10]"
          >
            {total > 0 ? formatPkr(total) : "Free"}
          </p>
        </div>

        {state.status === "error" && (
          <p
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-relaxed text-red-700"
          >
            {state.error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-br from-[#8c2440] to-[#440D10] px-7 py-3.5 text-base font-semibold text-white shadow-[0_10px_24px_rgba(68,13,16,0.26)] transition-all hover:opacity-95 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {pending ? "Saving…" : current ? "Update attendees" : "Join this event"}
          {!pending && (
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
          )}
        </button>

        <p className="text-center text-xs leading-relaxed text-[#6b5142]">
          {total > 0
            ? "No payment is taken here. After joining you will see the Easypaisa details and QR to send the entry fee."
            : "After joining you will be registered for this event."}
        </p>
      </form>
    </div>
  );
}

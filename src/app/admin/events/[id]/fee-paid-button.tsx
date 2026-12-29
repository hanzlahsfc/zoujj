"use client";

import { useActionState } from "react";
import Spinner from "@/components/spinner";
import { setEventFeePaid, type EventActionState } from "../actions";

export function FeePaidButton({
  registrationId,
  eventId,
  paid,
  name,
  feeLabel,
}: {
  registrationId: string;
  eventId: string;
  paid: boolean;
  name: string;
  feeLabel: string;
}) {
  const [state, action, pending] = useActionState<EventActionState, FormData>(setEventFeePaid, {});
  return (
    <form
      action={action}
      className="inline-flex flex-col items-start"
      onSubmit={(e) => {
        if (!paid) return;
        const ok = window.confirm(
          `Mark ${name} as unpaid?\n\nThis resets the payment status for ${feeLabel}.`,
        );
        if (!ok) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={registrationId} />
      <input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="paid" value={paid ? "false" : "true"} />
      <button
        disabled={pending}
        className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 border transition-colors disabled:opacity-60 ${
          paid
            ? "border-neutral-200 hover:border-neutral-400 text-neutral-600 hover:bg-neutral-50"
            : "border-emerald-200 text-emerald-800 hover:bg-emerald-50"
        }`}
      >
        {pending && <Spinner />}
        {paid ? "Mark unpaid" : "Mark paid"}
      </button>
      {state.error && <p className="text-xs text-red-600 mt-1.5">{state.error}</p>}
    </form>
  );
}

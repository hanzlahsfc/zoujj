"use client";
import { useActionState } from "react";
import { reopenRequest, type ActionState } from "./actions";
import Spinner from "@/components/spinner";

export default function ReopenForm({ requestId }: { requestId: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(reopenRequest, {});

  return (
    <form action={action} className="shrink-0">
      <input type="hidden" name="request" value={requestId} />
      <button
        disabled={pending}
        onClick={() => navigator.vibrate?.(8)}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#440D10]/30 px-3.5 text-[12px] font-semibold text-[#440D10] hover:bg-[#440D10]/5 active:scale-[0.97] transition-all disabled:opacity-60"
      >
        {pending && <Spinner />}
        {pending ? "Reopening…" : "Reconsider"}
      </button>
      {state.error && <p className="mt-1 text-xs text-red-600">{state.error}</p>}
    </form>
  );
}

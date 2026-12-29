"use client";
import { useActionState } from "react";
import { blockMember, type ActionState } from "@/app/lounge/requests/actions";
import Spinner from "@/components/spinner";

export default function BlockButton({ blockedId }: { blockedId: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(blockMember, {});
  return (
    <form action={action} className="text-center space-y-1">
      <input type="hidden" name="blocked" value={blockedId} />
      <button
        disabled={pending || !!state.ok}
        onClick={() => navigator.vibrate?.(8)}
        className="min-h-11 inline-flex items-center gap-2 text-[13px] font-medium text-neutral-400 hover:text-red-600 active:scale-[0.97] transition-all disabled:opacity-50"
      >
        {pending && <Spinner className="border-neutral-300 border-t-neutral-600" />}
        {pending ? "Blocking…" : state.ok ?? "Block member"}
      </button>
      {state.error && <p className="text-xs text-red-600">{state.error}</p>}
    </form>
  );
}

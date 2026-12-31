"use client";
import { useActionState, useState } from "react";
import { respondRequest, type ActionState } from "./actions";
import { OPTION_LETTERS, STAGE_HEADING_UR, type GenderType } from "@/lib/matchmaking";
import type { SendQuestion } from "@/app/lounge/members/[id]/request-button";
import Spinner from "@/components/spinner";

export default function RespondForm({
  requestId,
  name,
  questions = [],
  selfService = false,
}: {
  requestId: string;
  name: string;
  questions?: SendQuestion[];
  selfService?: boolean;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(respondRequest, {});
  const [confirm, setConfirm] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [picked, setPicked] = useState<Record<number, number>>({});

  const allAnswered = questions.every((q) => picked[q.question_id] != null);
  const stageGender = (questions[0]?.target_gender ?? null) as GenderType | null;

  return (
    <form action={action} className="flex flex-col gap-1.5">
      <input type="hidden" name="request" value={requestId} />
      {questions.length > 0 && <input type="hidden" name="qa" value={JSON.stringify(picked)} />}
      <div className="flex gap-2 w-full">
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            navigator.vibrate?.(8);
            setConfirm(true);
          }}
          className="flex-1 min-h-11 inline-flex items-center justify-center gap-2 bg-[#440D10] text-white hover:bg-[#5a1419] active:scale-[0.97] rounded-lg px-5 py-2 text-sm font-semibold transition-all disabled:opacity-60"
        >
          Accept
        </button>
        <button
          name="accept"
          value="0"
          disabled={pending}
          onClick={() => {
            setDeclining(true);
            navigator.vibrate?.(10);
          }}
          className="flex-1 min-h-11 inline-flex items-center justify-center gap-2 border border-neutral-300 text-neutral-600 hover:bg-neutral-50 active:scale-[0.97] rounded-lg px-5 py-2 text-sm font-medium transition-all disabled:opacity-60"
        >
          {pending && declining && <Spinner className="border-neutral-400 border-t-neutral-600" />}
          {pending && declining ? "Declining…" : "Decline"}
        </button>
      </div>
      {state.error && <p className="text-xs text-red-600">{state.error}</p>}

      {confirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-4"
          onClick={() => !pending && setConfirm(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl shadow-xl p-5 sm:p-6 max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="mx-auto grid place-items-center h-12 w-12 rounded-full bg-[#440D10]/10 text-[#440D10]">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6" aria-hidden="true">
                <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
              </svg>
            </span>
            <h3 className="mt-3 text-center text-[17px] font-semibold text-neutral-900">
              Accept {name}&apos;s request?
            </h3>
            <p className="mt-1.5 text-center text-[13px] text-neutral-500">
              {selfService
                ? "Accepting shares both phone numbers so you can contact each other directly. ZOUJJ does not coordinate self-service conversations."
                : "Accepting connects your profiles and unlocks mutual compatibility Q&A:"}
            </p>
            {!selfService && <ul className="mt-3 space-y-1.5 text-[13px] text-neutral-700">
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#440D10] shrink-0" /> Clear profile photos &amp; verified details
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#440D10] shrink-0" /> Compatibility Q&amp;A answers (3 + 3 MCQs)
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#440D10] shrink-0" /> WhatsApp numbers stay private unless both sides later choose mutual exchange
              </li>
            </ul>}

            {questions.length > 0 && (
              <div className="mt-5 pt-4 border-t border-neutral-200 space-y-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
                    Your compatibility questions
                  </p>
                  {stageGender && (
                    <p className="mt-1 text-sm font-semibold text-[#440D10] text-right" dir="rtl" lang="ur">
                      {STAGE_HEADING_UR[stageGender]}
                    </p>
                  )}
                </div>

                {questions.map((q, qIdx) => {
                  const text = q.question_ur || q.question_en;
                  const num = q.sort ?? qIdx + 1;
                  return (
                    <div key={q.question_id} className="space-y-2" dir="rtl" lang="ur">
                      <p className="text-[14px] font-semibold text-neutral-900 text-right">
                        <span className="font-sans text-xs font-bold text-[#440D10] ml-1.5" dir="ltr">
                          Q{num}.
                        </span>{" "}
                        {text}
                      </p>
                      <div className="space-y-2">
                        {q.options.map((opt, idx) => (
                          <label
                            key={idx}
                            className={`flex items-start gap-3 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                              picked[q.question_id] === idx
                                ? "border-[#440D10] bg-[#440D10]/5"
                                : "border-neutral-200 hover:bg-neutral-50"
                            }`}
                          >
                            <input
                              type="radio"
                              name={`accept-q-${requestId}-${q.question_id}`}
                              checked={picked[q.question_id] === idx}
                              onChange={() => setPicked({ ...picked, [q.question_id]: idx })}
                              className="mt-1.5 h-4 w-4 shrink-0 accent-[#440D10]"
                            />
                            <span className="font-sans text-xs font-semibold text-[#440D10] mt-1 shrink-0" dir="ltr">
                              [{OPTION_LETTERS[idx] ?? idx + 1}]
                            </span>
                            <span className="text-sm text-neutral-800 text-right flex-1">{opt}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => setConfirm(false)}
                className="flex-1 min-h-11 border border-neutral-300 rounded-lg py-2 text-sm font-medium hover:bg-neutral-50 active:scale-[0.97] transition-all disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                name="accept"
                value="1"
                disabled={pending || !allAnswered}
                onClick={() => {
                  setDeclining(false);
                  navigator.vibrate?.(10);
                }}
                className="flex-1 min-h-11 inline-flex items-center justify-center gap-2 bg-[#440D10] hover:bg-[#5a1419] active:scale-[0.97] text-white rounded-lg py-2 px-3 text-sm font-semibold transition-all disabled:opacity-50"
              >
                {pending && !declining && <Spinner />}
                {pending && !declining ? "Accepting…" : selfService ? "Accept & share numbers" : "Accept & view Q&A"}
              </button>
            </div>
            {state.error && <p className="mt-2 text-xs text-red-600">{state.error}</p>}
          </div>
        </div>
      )}
    </form>
  );
}

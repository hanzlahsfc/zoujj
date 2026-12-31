"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { sendRequest, sendRequestWithAnswers, type ActionState } from "@/app/lounge/requests/actions";
import {
  BIG_PACKAGE_MANAGED_NOTICE,
  OPTION_LETTERS,
  SAME_TIER_NOTICE,
  STAGE_HEADING_UR,
  UPGRADE_NOTICE,
  type GenderType,
} from "@/lib/matchmaking";
import Spinner from "@/components/spinner";

export type SendQuestion = {
  question_id: number;
  question_en: string;
  question_ur: string | null;
  options: string[];
  sort?: number;
  target_gender?: GenderType | null;
};

const btn =
  "w-full min-h-11 inline-flex items-center justify-center gap-2 bg-[#440D10] hover:bg-[#5a1419] active:scale-[0.97] text-white rounded-lg px-4 py-2.5 text-sm font-semibold transition-all disabled:opacity-60";

function ErrorFeedback({ state }: { state: ActionState }) {
  if (state.errorCode === "TIER_UPGRADE_REQUIRED") {
    return (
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
          className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#440D10] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5a1419] transition-colors"
        >
          <span dir="rtl" lang="ur">{UPGRADE_NOTICE.ctaUr}</span>
          <span>· {UPGRADE_NOTICE.ctaEn}</span>
        </Link>
      </div>
    );
  }

  if (state.errorCode === "TIER_MISMATCH") {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-1.5">
        <p className="text-sm font-medium text-amber-900 text-right" dir="rtl" lang="ur">
          {SAME_TIER_NOTICE.bodyUr}
        </p>
        <p className="text-xs text-amber-800">{SAME_TIER_NOTICE.bodyEn}</p>
      </div>
    );
  }

  if (state.errorCode === "BIG_PACKAGE_ADMIN_ONLY") {
    return (
      <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 space-y-1.5">
        <p className="text-sm font-medium text-neutral-800 text-right" dir="rtl" lang="ur">
          {BIG_PACKAGE_MANAGED_NOTICE.bodyUr}
        </p>
        <p className="text-xs text-neutral-600">{BIG_PACKAGE_MANAGED_NOTICE.bodyEn}</p>
      </div>
    );
  }

  if (state.error) {
    return <p className="text-xs text-red-600">{state.error}</p>;
  }

  return null;
}

export default function RequestButton({
  recipient,
  questions = [],
  label = "Send contact request",
  skipQuestionsForTierCheck = false,
  selfService = false,
  contactAllowance = null,
}: {
  recipient: string;
  questions?: SendQuestion[];
  label?: string;
  skipQuestionsForTierCheck?: boolean;
  selfService?: boolean;
  contactAllowance?: { used: number; limit: number } | null;
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [state, action, pending] = useActionState<ActionState, FormData>(sendRequest, {});
  const [qState, qAction, qPending] = useActionState<ActionState, FormData>(sendRequestWithAnswers, {});

  const done = state.ok || qState.ok;
  const allAnswered = questions.every((q) => picked[q.question_id] != null);
  const stageGender = questions[0]?.target_gender ?? null;
  const allowanceLine = contactAllowance
    ? `${contactAllowance.limit} contacts include hain, ${contactAllowance.used} use ho chuke`
    : null;

  if (selfService || questions.length === 0 || skipQuestionsForTierCheck) {
    return (
      <form action={action} className="space-y-3">
        <input type="hidden" name="recipient" value={recipient} />
        {selfService && (
          <p className="text-xs leading-relaxed text-neutral-500">
            Self-service: no per-request fee or compatibility questions. If they accept, both numbers are shared and you contact each other directly; ZOUJJ does not coordinate.
          </p>
        )}
        {allowanceLine && <p className="text-xs text-neutral-500">{allowanceLine}</p>}
        <button disabled={pending || !!done} onClick={() => navigator.vibrate?.(10)} className={btn}>
          {pending && <Spinner />}
          {pending ? "Sending request…" : state.ok ?? label}
        </button>
        <ErrorFeedback state={state} />
      </form>
    );
  }

  return (
    <>
      <div className="space-y-3">
        {allowanceLine && <p className="text-xs text-neutral-500">{allowanceLine}</p>}
        <button
          type="button"
          disabled={!!done}
          onClick={() => {
            navigator.vibrate?.(10);
            setOpen(true);
          }}
          className={btn}
        >
          {qState.ok ?? label}
        </button>
        {!open && <ErrorFeedback state={qState} />}
      </div>

      {open && !done && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-4"
          onClick={() => !qPending && setOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl shadow-xl p-5 sm:p-6 max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-[17px] font-semibold text-center text-neutral-900">
              Answer compatibility questions first
            </h3>
            {stageGender && (
              <p className="mt-1.5 text-center text-sm font-semibold text-[#440D10]" dir="rtl" lang="ur">
                {STAGE_HEADING_UR[stageGender]}
              </p>
            )}
            <p className="mt-1.5 text-center text-[13px] text-neutral-500">
              Complete {questions.length === 1 ? "this question" : `these ${questions.length} questions`} before sending your request. Your answers are shared only after the request is accepted.
            </p>

            <form action={qAction} className="mt-5 space-y-5">
              <input type="hidden" name="recipient" value={recipient} />
              <input type="hidden" name="qa" value={JSON.stringify(picked)} />
              {questions.map((q, qIdx) => {
                const text = q.question_ur || q.question_en;
                const num = q.sort ?? qIdx + 1;
                return (
                  <div key={q.question_id} className="space-y-2.5" dir="rtl" lang="ur">
                    <p className="text-[15px] font-semibold text-neutral-900 text-right">
                      <span className="font-sans text-xs font-bold text-[#440D10] ml-1.5" dir="ltr">
                        Q{num}.
                      </span>{" "}
                      {text}
                    </p>
                    <div className="space-y-2">
                      {q.options.map((opt, idx) => (
                        <label
                          key={idx}
                          className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                            picked[q.question_id] === idx
                              ? "border-[#440D10] bg-[#440D10]/5"
                              : "border-neutral-200 hover:bg-neutral-50"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`q-${q.question_id}`}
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

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={qPending}
                  onClick={() => setOpen(false)}
                  className="flex-1 min-h-11 border border-neutral-300 rounded-lg py-2 text-sm font-medium hover:bg-neutral-50 active:scale-[0.97] transition-all disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  disabled={!allAnswered || qPending}
                  onClick={() => navigator.vibrate?.(10)}
                  className={btn.replace("w-full", "flex-1")}
                >
                  {qPending && <Spinner />}
                  {qPending ? "Sending…" : "Send request"}
                </button>
              </div>
              <ErrorFeedback state={qState} />
            </form>
          </div>
        </div>
      )}
    </>
  );
}

"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { submitAnswer, submitDecision } from "./actions";
import {
  CONSULTANCY_SERVICES,
  CONSULTANCY_WHATSAPP_HREF,
  FINAL_OPTIONS,
  OPTION_LETTERS,
  STAGE_HEADING_UR,
  whatsappHref,
  type DecisionChoice,
  type GenderType,
} from "@/lib/matchmaking";
import Spinner from "@/components/spinner";

export type MatchQuestion = {
  question_id: number;
  question_en: string;
  question_ur: string | null;
  options: string[];
  sort: number;
  answer_index: number | null;
};

export type MatchmakingState = {
  connection_id: string;
  status: "accepted" | "closed";
  viewer_is_sender: boolean;
  other_id: string;
  other_name: string;
  my_gender: GenderType | null;
  other_gender: GenderType | null;
  my_questions: MatchQuestion[];
  their_questions: MatchQuestion[];
  their_total_questions: number;
  their_answered_count: number;
  my_answered_all: boolean;
  their_answered_all: boolean;
  both_answered: boolean;
  my_choice: DecisionChoice | null;
  their_choice: DecisionChoice | null;
  mutual_whatsapp: boolean;
  other_whatsapp: string | null;
  my_whatsapp: string | null;
};

export default function QAPanel({ initial }: { initial: MatchmakingState }) {
  const router = useRouter();
  const [myAnswers, setMyAnswers] = useState<Map<number, number>>(
    new Map(
      initial.my_questions
        .filter((q) => q.answer_index != null)
        .map((q) => [q.question_id, q.answer_index!])
    )
  );
  const [savingQ, setSavingQ] = useState<number | null>(null);
  const [actingChoice, setActingChoice] = useState<DecisionChoice | null>(null);
  const [showConsultancy, setShowConsultancy] = useState(initial.my_choice === "packages");
  const [confirmClose, setConfirmClose] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  if (initial.status === "closed") {
    return (
      <section className="bg-white border border-neutral-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-neutral-100 px-3 py-1 text-xs font-semibold text-neutral-600">
            Interaction Closed
          </span>
          <h2 className="text-base font-semibold text-neutral-900" dir="rtl" lang="ur">
            {FINAL_OPTIONS.close.titleUr}
          </h2>
        </div>
        <p
          className="rounded-xl bg-neutral-50 border border-neutral-200 p-4 text-[15px] text-neutral-800 text-right"
          dir="rtl"
          lang="ur"
        >
          {FINAL_OPTIONS.close.textUr}
        </p>
        <p className="text-sm text-neutral-500">
          This interaction has been respectfully closed. Compatibility Q&amp;A and WhatsApp number exchange are no longer active.
        </p>
        <div className="pt-1 flex flex-wrap gap-2.5">
          <Link
            href="/lounge/requests"
            className="inline-flex min-h-10 items-center rounded-lg border border-neutral-300 px-4 text-sm font-medium text-neutral-700 hover:bg-neutral-50 transition-colors"
          >
            Back to requests
          </Link>
          <Link
            href="/lounge/members"
            className="inline-flex min-h-10 items-center rounded-lg bg-[#440D10] px-4 text-sm font-semibold text-white hover:bg-[#5a1419] transition-colors"
          >
            Browse directory
          </Link>
        </div>
      </section>
    );
  }

  const myAllLocal =
    initial.my_questions.length > 0 &&
    initial.my_questions.every((q) => myAnswers.has(q.question_id));
  const bothReady = (initial.my_answered_all || myAllLocal) && initial.their_answered_all;

  const onAnswer = async (qid: number, idx: number) => {
    setSavingQ(qid);
    setError(null);
    const res = await submitAnswer(initial.connection_id, qid, idx);
    setSavingQ(null);
    if (res.error) {
      setError(res.error);
      return;
    }
    const next = new Map(myAnswers).set(qid, idx);
    setMyAnswers(next);
    startTransition(() => {
      router.refresh();
    });
  };

  const onChoose = (choice: DecisionChoice) => {
    setError(null);
    setActingChoice(choice);
    startTransition(async () => {
      const res = await submitDecision(initial.connection_id, choice);
      setActingChoice(null);
      if (res?.error) {
        setError(res.error);
        return;
      }
      setConfirmClose(false);
      router.refresh();
    });
  };

  const stepsExplainer = (
    <section className="bg-white border border-neutral-200 rounded-2xl p-4 sm:p-5 shadow-sm">
      <ol className="grid grid-cols-3 gap-2 sm:gap-3">
        {[
          { label: "You answer your 3 questions", done: myAllLocal, active: !myAllLocal },
          { label: `${initial.other_name} answers theirs`, done: initial.their_answered_all, active: myAllLocal && !initial.their_answered_all },
          { label: "Both choose how to proceed", done: false, active: bothReady },
        ].map((s, i) => (
          <li key={i} className="flex items-start gap-2.5">
            <span className={`mt-0.5 grid place-items-center h-6 w-6 shrink-0 rounded-full text-[11px] font-bold ${
              s.done ? "bg-[#440D10] text-white" : s.active ? "border-2 border-[#440D10] text-[#440D10]" : "bg-neutral-100 text-neutral-400"
            }`}>
              {s.done ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3"><path d="M20 6 9 17l-5-5" /></svg>
              ) : i + 1}
            </span>
            <span className={`text-[11px] sm:text-xs font-medium leading-snug ${s.done || s.active ? "text-neutral-800" : "text-neutral-400"}`}>{s.label}</span>
          </li>
        ))}
      </ol>
    </section>
  );

  const myQuestionsSection = (
    <section className="bg-white border border-neutral-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-base font-semibold text-neutral-900">Your Compatibility Answers</h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Questions meant for you — {initial.other_name} can see these. Answered {myAnswers.size} of {initial.my_questions.length}
          </p>
        </div>
        {initial.my_gender && (
          <p className="text-sm font-semibold text-[#440D10] text-right" dir="rtl" lang="ur">
            {STAGE_HEADING_UR[initial.my_gender]}
          </p>
        )}
      </div>

      {!myAllLocal && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
          Complete all {initial.my_questions.length} questions below to unlock the final matchmaking options.
        </div>
      )}

      <div className="space-y-4">
        {initial.my_questions.map((q) => {
          const ans = myAnswers.get(q.question_id);
          const text = q.question_ur || q.question_en;
          return (
            <div
              key={q.question_id}
              className="rounded-xl border border-neutral-200 p-4 space-y-3"
              dir="rtl"
              lang="ur"
            >
              <h3 className="font-semibold text-neutral-900 text-right text-[15px]">
                <span className="font-sans text-xs font-bold text-[#440D10] ml-1.5" dir="ltr">
                  Q{q.sort}.
                </span>{" "}
                {text}
              </h3>
              <div className="space-y-2">
                {q.options.map((opt, idx) => (
                  <label
                    key={idx}
                    className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                      ans === idx
                        ? "border-[#440D10] bg-[#440D10]/5"
                        : "border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50"
                    } ${savingQ === q.question_id ? "opacity-60 pointer-events-none" : ""}`}
                  >
                    <input
                      type="radio"
                      name={`my-q-${q.question_id}`}
                      checked={ans === idx}
                      onChange={() => onAnswer(q.question_id, idx)}
                      disabled={savingQ === q.question_id}
                      className="mt-1.5 h-4 w-4 shrink-0 accent-[#440D10]"
                    />
                    <span className="font-sans text-xs font-semibold text-[#440D10] mt-1 shrink-0" dir="ltr">
                      [{OPTION_LETTERS[idx] ?? idx + 1}]
                    </span>
                    <span className="text-sm text-neutral-800 text-right flex-1">{opt}</span>
                  </label>
                ))}
              </div>
              {savingQ === q.question_id && (
                <p className="text-xs text-neutral-400 inline-flex items-center gap-1.5 font-sans" dir="ltr">
                  <Spinner /> Saving…
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );

  const theirQuestionsSection = (
    <section className="bg-white border border-neutral-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-base font-semibold text-neutral-900">
            {initial.other_name}&apos;s Compatibility Answers
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            {initial.their_answered_all
              ? `All ${initial.their_total_questions} answered — read-only for you`
              : `Waiting for ${initial.other_name} to finish answering`}
          </p>
        </div>
        {initial.other_gender && (
          <p className="text-sm font-semibold text-[#440D10] text-right" dir="rtl" lang="ur">
            {STAGE_HEADING_UR[initial.other_gender]}
          </p>
        )}
      </div>

      {!initial.their_answered_all && (
        <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 space-y-1.5">
          <p className="text-sm font-semibold text-neutral-800 text-right" dir="rtl" lang="ur">
            دوسرے فریق کے جوابات مکمل ہونے کا انتظار ہے۔
          </p>
          <p className="text-xs text-neutral-500">
            Waiting for {initial.other_name} to complete their compatibility questions (
            {initial.their_answered_count} of {initial.their_total_questions} answered).
          </p>
        </div>
      )}

      {initial.their_questions.length > 0 && (
        <div className="space-y-3.5">
          {initial.their_questions.map((q) => {
            const chosen = q.answer_index != null ? q.options[q.answer_index] : null;
            if (chosen == null || q.answer_index == null) return null;
            const text = q.question_ur || q.question_en;
            return (
              <div
                key={q.question_id}
                className="rounded-xl border border-neutral-200 p-4 space-y-2.5"
                dir="rtl"
                lang="ur"
              >
                <h3 className="font-semibold text-neutral-900 text-right text-[15px]">
                  <span className="font-sans text-xs font-bold text-[#440D10] ml-1.5" dir="ltr">
                    Q{q.sort}.
                  </span>{" "}
                  {text}
                </h3>
                <div className="flex items-start gap-2.5 rounded-lg bg-[#440D10]/5 border border-[#440D10]/20 px-3.5 py-2.5">
                  <span className="font-sans text-xs font-bold text-[#440D10] mt-1 shrink-0" dir="ltr">
                    [{OPTION_LETTERS[q.answer_index] ?? q.answer_index + 1}]
                  </span>
                  <p className="text-sm font-medium text-[#440D10] text-right flex-1">{chosen}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  const waUrl = whatsappHref(initial.other_whatsapp);

  const finalOptionsSection = bothReady ? (
    <section className="bg-white border border-neutral-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
      <div className="space-y-1">
        <span className="inline-flex items-center rounded-full bg-[#440D10]/10 px-3 py-1 text-[11px] font-semibold text-[#440D10]">
          Both sides completed 3 + 3 answers
        </span>
        <h2 className="text-lg font-semibold text-neutral-900 pt-1">Choose How to Proceed</h2>
        <p className="text-xs text-neutral-500">
          Review both sets of compatibility answers above, then choose one of the three options below.
        </p>
      </div>

      <div className="space-y-3.5">
        {/* Option 1: Mutual WhatsApp Exchange */}
        <div
          className={`rounded-2xl border p-4 sm:p-5 transition-colors space-y-3 ${
            initial.mutual_whatsapp
              ? "border-emerald-300 bg-emerald-50/50"
              : initial.my_choice === "exchange_whatsapp"
                ? "border-[#440D10] bg-[#440D10]/[0.03]"
                : "border-neutral-200 bg-white"
          }`}
        >
          <div className="flex items-start justify-between gap-3 flex-wrap" dir="rtl" lang="ur">
            <h3 className="text-base font-bold text-[#440D10]">1. {FINAL_OPTIONS.exchange_whatsapp.titleUr}</h3>
            {initial.mutual_whatsapp ? (
              <span className="font-sans text-[11px] font-semibold rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-1" dir="ltr">
                Mutual Consent Complete
              </span>
            ) : initial.my_choice === "exchange_whatsapp" ? (
              <span className="font-sans text-[11px] font-semibold rounded-full bg-amber-100 text-amber-800 px-2.5 py-1" dir="ltr">
                Waiting for other member
              </span>
            ) : null}
          </div>

          <p className="text-sm text-neutral-700 text-right" dir="rtl" lang="ur">
            {FINAL_OPTIONS.exchange_whatsapp.textUr}
          </p>

          {initial.mutual_whatsapp ? (
            <div className="rounded-xl border border-emerald-200 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <p className="text-xs text-neutral-500">{initial.other_name}&apos;s WhatsApp / Mobile</p>
                  <p className="text-lg font-bold tracking-wide text-neutral-900 mt-0.5">
                    {initial.other_whatsapp || "No number on profile"}
                  </p>
                </div>
                {initial.other_whatsapp && (
                  <div className="flex flex-wrap gap-2">
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#440D10] px-4 text-xs font-semibold text-white hover:bg-[#5a1419] transition-colors"
                      >
                        Open WhatsApp
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(initial.other_whatsapp!);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }}
                      className="inline-flex min-h-10 items-center rounded-lg border border-neutral-300 px-3.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 transition-colors"
                    >
                      {copied ? "Copied" : "Copy number"}
                    </button>
                  </div>
                )}
              </div>
              {initial.my_whatsapp && (
                <p className="text-[11px] text-neutral-400">
                  Your number ({initial.my_whatsapp}) is also now visible to {initial.other_name}.
                </p>
              )}
            </div>
          ) : initial.my_choice === "exchange_whatsapp" ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 space-y-1">
              <p className="text-sm font-medium text-amber-900 text-right" dir="rtl" lang="ur">
                آپ کی رضامندی درج کر لی گئی ہے۔ دوسرے فریق کی رضامندی کا انتظار ہے۔
              </p>
              <p className="text-xs text-amber-800">
                Waiting for {initial.other_name} to choose this option. Numbers are revealed only when both members agree.
              </p>
            </div>
          ) : (
            <button
              type="button"
              disabled={actingChoice !== null}
              onClick={() => onChoose("exchange_whatsapp")}
              className="w-full sm:w-auto min-h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#440D10] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#5a1419] active:scale-[0.98] transition-all disabled:opacity-60"
            >
              {actingChoice === "exchange_whatsapp" && <Spinner />}
              Agree to Exchange WhatsApp Number
            </button>
          )}
        </div>

        {/* Option 2: ZOUJJ Consultancy */}
        <div
          className={`rounded-2xl border p-4 sm:p-5 transition-colors space-y-3 ${
            initial.my_choice === "packages" || showConsultancy
              ? "border-[#440D10] bg-[#440D10]/[0.03]"
              : "border-neutral-200 bg-white"
          }`}
        >
          <div className="flex items-start justify-between gap-3 flex-wrap" dir="rtl" lang="ur">
            <h3 className="text-base font-bold text-neutral-900">2. {FINAL_OPTIONS.packages.titleUr}</h3>
            {initial.my_choice === "packages" && (
              <span className="font-sans text-[11px] font-semibold rounded-full bg-[#440D10]/10 text-[#440D10] px-2.5 py-1" dir="ltr">
                Selected
              </span>
            )}
          </div>
          <p className="text-sm text-neutral-700 text-right" dir="rtl" lang="ur">
            {FINAL_OPTIONS.packages.textUr}
          </p>

          {!showConsultancy ? (
            <button
              type="button"
              disabled={actingChoice !== null}
              onClick={() => {
                setShowConsultancy(true);
                if (initial.my_choice !== "packages") {
                  onChoose("packages");
                }
              }}
              className="w-full sm:w-auto min-h-11 inline-flex items-center justify-center gap-2 rounded-lg border border-[#440D10] bg-white px-5 py-2.5 text-sm font-semibold text-[#440D10] hover:bg-[#440D10]/5 active:scale-[0.98] transition-all disabled:opacity-60"
            >
              {actingChoice === "packages" && <Spinner className="border-[#440D10]/30 border-t-[#440D10]" />}
              ZOUJJ کی کنسلٹنسی لیں
            </button>
          ) : (
            <div className="space-y-3 pt-1">
              <div className="space-y-2.5">
                {CONSULTANCY_SERVICES.map((svc) => (
                  <div
                    key={svc.titleEn}
                    className="rounded-xl border border-neutral-200 bg-white p-3.5 space-y-1.5"
                  >
                    <p className="text-sm font-bold text-[#440D10] text-right" dir="rtl" lang="ur">
                      {svc.titleUr}
                    </p>
                    <p className="text-xs text-neutral-700 text-right leading-relaxed" dir="rtl" lang="ur">
                      {svc.descUr}
                    </p>
                    <p className="text-[11px] text-neutral-500 pt-0.5">
                      <span className="font-semibold text-neutral-700">{svc.titleEn}:</span> {svc.descEn}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <a
                  href={CONSULTANCY_WHATSAPP_HREF}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto min-h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-[#25D366] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1fb858] active:scale-[0.98] transition-all shadow-sm"
                >
                  WhatsApp ZOUJJ Team (+92 333 4685684)
                </a>
                <Link
                  href="/lounge/packages?highlight=managed#managed-packages"
                  className="w-full sm:w-auto min-h-11 inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 transition-colors"
                >
                  View Full Packages
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Option 3: Close Interaction */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5 space-y-3">
          <div dir="rtl" lang="ur">
            <h3 className="text-base font-bold text-neutral-800">3. {FINAL_OPTIONS.close.titleUr}</h3>
          </div>
          <p className="text-sm text-neutral-600 text-right" dir="rtl" lang="ur">
            {FINAL_OPTIONS.close.textUr}
          </p>
          {!confirmClose ? (
            <button
              type="button"
              disabled={actingChoice !== null}
              onClick={() => setConfirmClose(true)}
              className="w-full sm:w-auto min-h-11 inline-flex items-center justify-center gap-2 rounded-lg border border-neutral-300 px-5 py-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 active:scale-[0.98] transition-all disabled:opacity-60"
            >
              Close Interaction
            </button>
          ) : (
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 space-y-3">
              <p className="text-xs text-neutral-600">
                Closing permanently ends Q&amp;A and contact exchange for both sides with the respectful message above. Confirm?
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={actingChoice !== null}
                  onClick={() => setConfirmClose(false)}
                  className="min-h-10 rounded-lg border border-neutral-300 bg-white px-4 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={actingChoice !== null}
                  onClick={() => onChoose("close")}
                  className="min-h-10 inline-flex items-center gap-2 rounded-lg bg-[#440D10] px-4 text-xs font-semibold text-white hover:bg-[#5a1419] disabled:opacity-60"
                >
                  {actingChoice === "close" && <Spinner />}
                  Yes, close respectfully
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  ) : (
    <section className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-sm">
      <p className="text-sm font-semibold text-neutral-800">Next steps unlock after both sides finish</p>
      <p className="text-xs text-neutral-500 mt-1">
        Once both you and {initial.other_name} answer all 3 of your own questions (step 1 and 2 above), three options appear here: mutual WhatsApp exchange, ZOUJJ Consultancy, or respectfully closing the interaction.
      </p>
    </section>
  );

  return (
    <div className="space-y-5">
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {stepsExplainer}

      {!myAllLocal ? (
        <>
          {myQuestionsSection}
          {theirQuestionsSection}
          {finalOptionsSection}
        </>
      ) : (
        <>
          {theirQuestionsSection}
          {finalOptionsSection}
          {myQuestionsSection}
        </>
      )}
    </div>
  );
}

"use client";
import { useState } from "react";
import { answerMine } from "./actions";
import { OPTION_LETTERS, type GenderType } from "@/lib/matchmaking";
import Spinner from "@/components/spinner";

export type MyQuestionRow = {
  question_id: number;
  question_en: string;
  question_ur: string | null;
  options: string[];
  sort: number;
  target_gender?: GenderType | null;
  my_answer_index: number | null;
};

export default function MyAnswers({ questions }: { questions: MyQuestionRow[] }) {
  const [my, setMy] = useState<Map<number, number>>(
    new Map(questions.filter((q) => q.my_answer_index != null).map((q) => [q.question_id, q.my_answer_index!]))
  );
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const answer = async (qid: number, idx: number) => {
    setSaving(qid);
    setError(null);
    const res = await answerMine(qid, idx);
    if (res.error) setError(res.error);
    else setMy(new Map(my).set(qid, idx));
    setSaving(null);
  };

  return (
    <div className="space-y-4">
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {questions.map((q) => {
        const mine = my.get(q.question_id);
        const text = q.question_ur || q.question_en;
        return (
          <div
            key={q.question_id}
            className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-sm space-y-3.5"
            dir="rtl"
            lang="ur"
          >
            <h3 className="font-semibold text-neutral-900 text-right text-[15px]">
              <span className="font-sans text-xs font-bold text-[#440D10] ml-1.5" dir="ltr">
                Q{q.sort}.
              </span>{" "}
              {text}
            </h3>
            <div className="space-y-2.5">
              {q.options.map((opt, idx) => (
                <label
                  key={idx}
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    mine === idx
                      ? "border-[#440D10] bg-[#440D10]/5"
                      : "border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50"
                  } ${saving === q.question_id ? "opacity-60 pointer-events-none" : ""}`}
                >
                  <input
                    type="radio"
                    name={`q-${q.question_id}`}
                    checked={mine === idx}
                    onChange={() => answer(q.question_id, idx)}
                    disabled={saving === q.question_id}
                    className="mt-1.5 h-4 w-4 shrink-0 accent-[#440D10]"
                  />
                  <span className="font-sans text-xs font-semibold text-[#440D10] mt-1 shrink-0" dir="ltr">
                    [{OPTION_LETTERS[idx] ?? idx + 1}]
                  </span>
                  <span className="text-sm text-neutral-800 text-right flex-1">{opt}</span>
                </label>
              ))}
            </div>
            {saving === q.question_id && (
              <p className="text-xs text-neutral-400 inline-flex items-center gap-1.5 font-sans" dir="ltr">
                <Spinner /> Saving…
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

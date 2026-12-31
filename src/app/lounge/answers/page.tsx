import AppHeader from "@/components/app-header";
import { redirect } from "next/navigation";
import { requireCompleteMember } from "@/lib/member";
import { STAGE_HEADING_UR, type GenderType } from "@/lib/matchmaking";
import MyAnswers, { type MyQuestionRow } from "./my-answers";

export const instant = false;
export const metadata = { title: "My answers - Zoujj" };

export default async function AnswersPage() {
  const { supabase, user, profile } = await requireCompleteMember();
  if (profile?.self_service_paid) redirect("/lounge");
  const { data } = await supabase.rpc("get_my_qa");
  const questions = (data ?? []) as MyQuestionRow[];
  const answered = questions.filter((q) => q.my_answer_index != null).length;
  const targetGender = (questions[0]?.target_gender ?? null) as GenderType | null;

  return (
    <main className="min-h-screen bg-neutral-50">
      <AppHeader email={user.email} isAdmin={profile?.role === "admin"} />
      <div className="max-w-2xl mx-auto px-4 py-6 sm:py-8 max-md:pb-24 space-y-5">
        <div className="space-y-1.5">
          <h1 className="text-xl font-semibold text-neutral-900">Compatibility Questions</h1>
          {targetGender && (
            <p className="text-sm font-semibold text-[#440D10] text-right" dir="rtl" lang="ur">
              {STAGE_HEADING_UR[targetGender]}
            </p>
          )}
          <p className="text-sm text-neutral-500">
            Answered {answered} of {questions.length}. Your answers are shared only after a contact request is accepted.
          </p>
        </div>
        <MyAnswers questions={questions} />
      </div>
    </main>
  );
}

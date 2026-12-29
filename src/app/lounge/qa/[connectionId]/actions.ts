"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { DecisionChoice } from "@/lib/matchmaking";

export async function submitAnswer(connectionId: string, questionId: number, answerIndex: number) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please sign in again." };

  const { data, error } = await supabase.rpc("save_qa_answer", {
    p_question_id: questionId,
    p_answer_index: answerIndex,
  });
  if (error) return { error: error.message };
  const result = data?.[0] as { success: boolean; error_msg: string | null } | undefined;
  if (!result?.success) return { error: result?.error_msg || "Failed to save answer" };

  revalidatePath(`/lounge/qa/${connectionId}`);
  revalidatePath("/lounge/answers");
  return { success: true };
}

export async function submitDecision(connectionId: string, choice: DecisionChoice) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Please sign in again." };

  if (!["exchange_whatsapp", "packages", "close"].includes(choice)) {
    return { error: "Invalid option selected." };
  }

  const { data, error } = await supabase.rpc("save_connection_decision", {
    p_connection_id: connectionId,
    p_choice: choice,
  });
  if (error) return { error: error.message };

  const result = data?.[0] as
    | {
        success: boolean;
        error_msg: string | null;
        mutual_whatsapp: boolean;
        other_whatsapp: string | null;
        closed: boolean;
      }
    | undefined;

  if (!result?.success) {
    return { error: result?.error_msg || "Could not record your decision." };
  }

  revalidatePath(`/lounge/qa/${connectionId}`);
  revalidatePath("/lounge/requests");
  revalidatePath("/lounge/members");

  return {
    success: true,
    mutualWhatsapp: result.mutual_whatsapp,
    otherWhatsapp: result.other_whatsapp,
    closed: result.closed,
  };
}

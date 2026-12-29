"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function answerMine(questionId: number, answerIndex: number) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Please sign in again." };
  const { data, error } = await supabase.rpc("save_qa_answer", {
    p_question_id: questionId,
    p_answer_index: answerIndex,
  });
  if (error) return { error: error.message };
  const result = data?.[0] as { success: boolean; error_msg: string | null } | undefined;
  if (!result?.success) return { error: result?.error_msg || "Failed to save answer" };
  revalidatePath("/lounge/answers");
  return { success: true };
}

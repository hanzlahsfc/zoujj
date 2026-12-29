"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type RequestErrorCode =
  | "TIER_UPGRADE_REQUIRED"
  | "TIER_MISMATCH"
  | "BIG_PACKAGE_ADMIN_ONLY";

export type ActionState = {
  error?: string;
  ok?: string;
  errorCode?: RequestErrorCode;
  targetTier?: string;
};

function parseRpcError(raw: string): ActionState {
  if (raw.includes("TIER_UPGRADE_REQUIRED")) {
    const tierMatch = raw.match(/TIER_UPGRADE_REQUIRED:([a-z0-9_]+)/i);
    return {
      errorCode: "TIER_UPGRADE_REQUIRED",
      targetTier: tierMatch?.[1],
      error: "Upgrade your package first to send a contact request to this member.",
    };
  }
  if (raw.includes("TIER_MISMATCH")) {
    return {
      errorCode: "TIER_MISMATCH",
      error: "Contact requests are only allowed between members on the same package tier.",
    };
  }
  if (raw.includes("BIG_PACKAGE_ADMIN_ONLY")) {
    return {
      errorCode: "BIG_PACKAGE_ADMIN_ONLY",
      error: "Under your managed package, the ZOUJJ team sends requests on your behalf.",
    };
  }
  if (raw.includes("PROFILE_LOCKED")) return { error: "This profile is managed by the ZOUJJ team." };
  if (raw.includes("profile incomplete")) return { error: "Complete your profile first." };
  if (raw.includes("answer compatibility questions first")) {
    return { error: "Please answer your 3 compatibility questions first." };
  }
  if (raw.includes("already exists")) return { error: "A request already exists between you two." };
  if (raw.includes("no contact points")) {
    return { error: "You have no contact points left. Buy a package or earn referral unlocks." };
  }
  if (raw.includes("rate limit")) return { error: "Too many actions - please wait a minute and try again." };
  if (raw.includes("request not found")) return { error: "This request is no longer pending." };
  return { error: "Something went wrong. Please try again." };
}

export async function sendRequest(_p: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const id = String(form.get("recipient") ?? "");
  const { error } = await supabase.rpc("send_contact_request", { p_recipient: id });
  if (error) return parseRpcError(error.message);
  revalidatePath(`/lounge/members/${id}`);
  revalidatePath("/lounge/requests");
  return { ok: "Request sent." };
}

export async function sendRequestWithAnswers(_p: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const id = String(form.get("recipient") ?? "");
  let answers: Record<string, number> = {};
  try {
    answers = JSON.parse(String(form.get("qa") ?? "{}"));
  } catch {
    return { error: "Something went wrong. Please try again." };
  }
  for (const [qid, idx] of Object.entries(answers)) {
    const { data, error } = await supabase.rpc("save_qa_answer", {
      p_question_id: Number(qid),
      p_answer_index: Number(idx),
    });
    if (error || !data?.[0]?.success) {
      return data?.[0]?.error_msg ? { error: data[0].error_msg } : parseRpcError(error?.message ?? "");
    }
  }
  const { error } = await supabase.rpc("send_contact_request", { p_recipient: id });
  if (error) return parseRpcError(error.message);
  revalidatePath(`/lounge/members/${id}`);
  revalidatePath("/lounge/requests");
  revalidatePath("/lounge/answers");
  return { ok: "Request sent." };
}

export async function respondRequest(_p: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const requestId = String(form.get("request") ?? "");
  const accept = form.get("accept") === "1";

  if (accept) {
    const rawQa = form.get("qa");
    if (rawQa) {
      let answers: Record<string, number> = {};
      try {
        answers = JSON.parse(String(rawQa));
      } catch {
        return { error: "Something went wrong. Please try again." };
      }
      for (const [qid, idx] of Object.entries(answers)) {
        const { data, error } = await supabase.rpc("save_qa_answer", {
          p_question_id: Number(qid),
          p_answer_index: Number(idx),
        });
        if (error || !data?.[0]?.success) {
          return data?.[0]?.error_msg ? { error: data[0].error_msg } : parseRpcError(error?.message ?? "");
        }
      }
    }
  }

  const { error } = await supabase.rpc("respond_contact_request", {
    p_request: requestId,
    p_accept: accept,
  });
  if (error) return parseRpcError(error.message);

  revalidatePath("/lounge/requests");
  revalidatePath("/lounge/answers");
  if (accept) {
    revalidatePath(`/lounge/qa/${requestId}`);
    redirect(`/lounge/qa/${requestId}`);
  }
  return { ok: "Done." };
}

export async function reopenRequest(_p: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("reopen_contact_request", {
    p_request: String(form.get("request") ?? ""),
  });
  if (error) return parseRpcError(error.message);
  revalidatePath("/lounge/requests");
  return { ok: "Request reopened." };
}

export async function blockMember(_p: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const id = String(form.get("blocked") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Something went wrong. Please try again." };
  const { error } = await supabase.rpc("block_member", { p_id: id });
  if (error) return parseRpcError(error.message);
  revalidatePath("/lounge/members");
  revalidatePath(`/lounge/members/${id}`);
  revalidatePath("/lounge/security");
  return { ok: "Member blocked." };
}

export async function unblockMember(_p: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const id = String(form.get("blocked") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Something went wrong. Please try again." };
  const { error } = await supabase.rpc("unblock_member", { p_id: id });
  if (error) return parseRpcError(error.message);
  revalidatePath("/lounge/members");
  revalidatePath("/lounge/security");
  return { ok: "Member unblocked." };
}

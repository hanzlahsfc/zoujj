"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type PayState = { error?: string; ok?: string };

const PROOF_BUCKET = "payment-proofs";
const MAX_BYTES = 5 * 1024 * 1024;
const MIME: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// Upload proof -> payment-proofs/<uid>/<uuid>.<ext>, then register the
// transaction via the definer RPC (rate-limited, one pending at a time).
export async function submitPayment(_prev: PayState, form: FormData): Promise<PayState> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Please sign in again." };

  const packageId = Number(form.get("package_id"));
  if (!Number.isInteger(packageId)) return { error: "Pick a package first." };

  const file = form.get("proof");
  if (!(file instanceof File) || file.size === 0) return { error: "Attach your payment receipt (screenshot or photo)." };
  if (file.size > MAX_BYTES) return { error: "File too large (max 5 MB)." };
  const ext = MIME[file.type];
  if (!ext) return { error: "Receipt must be a JPG, PNG or WebP image." };

  const path = `${user.id}/${randomUUID()}.${ext}`;
  const { error: up } = await supabase.storage
    .from(PROOF_BUCKET)
    .upload(path, await file.arrayBuffer(), { contentType: file.type });
  if (up) return { error: "Upload failed - please try again." };

  const note = String(form.get("note") ?? "").trim() || null;
  const selfServiceAck = form.get("self_service_ack") === "yes";
  const { error } = await supabase.rpc("submit_payment_request", {
    p_package_id: packageId,
    p_proof_path: path,
    p_note: note,
    p_self_service_ack: selfServiceAck,
  });
  if (error) {
    await supabase.storage.from(PROOF_BUCKET).remove([path]);
    const msg = error.message.includes("awaiting review")
      ? "You already have a payment awaiting review."
      : error.message.includes("Too many") ? "Too many attempts - please wait a minute."
      : "Could not submit - please try again.";
    return { error: msg };
  }
  revalidatePath("/lounge/packages");
  return { ok: "Submitted - we'll verify it within 24-48 hours." };
}

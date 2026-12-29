import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { maskMemberName } from "@/lib/matchmaking";

export type NotificationPayload = {
  recipientUserId: string;
  actorUserId?: string | null;
  actorFullName?: string | null;
  kind: "request_received" | "request_approved" | "request_responded" | "login_alert" | "security_alert";
  meta?: Record<string, unknown>;
};

// Centralized notification guard for all member-targeted alerts (email / SMS / WhatsApp).
// Rules enforced here:
// 1. Admin-managed accounts NEVER receive outbound SMS, WhatsApp, or email notifications.
//    All alerts for admin-managed accounts are routed exclusively to the Admin Dashboard
//    (public.events with event_type 'managed_account.*').
// 2. Whenever another member's name is included in any outbound member notification,
//    it is masked via maskMemberName() ("Ahmed Raza Khan" -> "M.A.K") so full names
//    are never exposed.
export async function dispatchMemberNotification(
  supabase: SupabaseClient,
  payload: NotificationPayload
): Promise<{ deliveredTo: "admin_dashboard_only" | "member_channel"; maskedActorName: string | null }> {
  const maskedActorName = payload.actorFullName ? maskMemberName(payload.actorFullName) : null;

  const { data: recipient } = await supabase
    .from("profiles")
    .select("id, is_admin_managed")
    .eq("id", payload.recipientUserId)
    .maybeSingle();

  if (recipient?.is_admin_managed) {
    await supabase.from("events").insert({
      user_id: payload.actorUserId ?? null,
      event_type: `managed_account.${payload.kind}`,
      target_id: payload.recipientUserId,
      meta: {
        ...payload.meta,
        channels_suppressed: ["email", "sms", "whatsapp"],
      },
    });
    return { deliveredTo: "admin_dashboard_only", maskedActorName };
  }

  // Outbound email/SMS/WhatsApp providers are not enabled yet; when wired up,
  // all outbound templates must strictly consume `maskedActorName` (never raw full_name).
  return { deliveredTo: "member_channel", maskedActorName };
}

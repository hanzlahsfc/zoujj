"use server";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

// Token bucket per client IP (10 burst, 2/min refill) for sign-in / sign-up attempts.
// Backed by public.rate_limit_auth() so limits hold across serverless instances.
export async function authRateGate(action: "login" | "signup"): Promise<{ ok: boolean }> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("rate_limit_auth", { p_ip: ip, p_action: action });
  // fail open on infrastructure errors so a DB hiccup doesn't lock everyone out
  if (error) return { ok: true };
  return { ok: data !== false };
}

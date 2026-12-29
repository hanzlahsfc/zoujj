import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Points = {
  purchased: number;
  referral: number;
  total: number;
  used: number;
  earned: number;
};

export async function getPoints(supabase: SupabaseClient): Promise<Points> {
  const { data } = await supabase.rpc("my_points");
  const row = Array.isArray(data) ? data[0] : data;
  return {
    purchased: Number(row?.purchased ?? 0),
    referral: Number(row?.referral ?? 0),
    total: Number(row?.total ?? 0),
    used: Number(row?.used ?? 0),
    earned: Number(row?.earned ?? 0),
  };
}

export const usageLabel = (p: Points) => `${p.used} used, ${p.total} left`;

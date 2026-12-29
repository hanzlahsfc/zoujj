// Referral reward tiers — keep in sync with public.referral_unlocks_earned()
// in supabase/migrations/041_referrals.sql (milestone thresholds, not additive).
export const REFERRAL_TIERS = [
  { invites: 3, unlocks: 1 },
  { invites: 5, unlocks: 2 },
  { invites: 10, unlocks: 5 },
] as const;

export function referralUnlocksEarned(invites: number): number {
  let earned = 0;
  for (const tier of REFERRAL_TIERS) {
    if (invites >= tier.invites) earned = tier.unlocks;
  }
  return earned;
}

export function nextReferralTier(invites: number) {
  return REFERRAL_TIERS.find((t) => invites < t.invites) ?? null;
}

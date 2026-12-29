export type WebsiteRegistrationRow = {
  submission_id: number;
  email: string;
  details: Record<string, string | number> | null;
  photos: { url: string; key: string }[] | null;
  claimed_by: string | null;
  created_at: string;
  login_started_at: string | null;
  last_login_started_at: string | null;
  login_attempts: number;
  home_clicked_at: string | null;
  account_user_id: string | null;
  account_created_at: string | null;
  email_verified_at: string | null;
  authenticated_at: string | null;
  claimed_at: string | null;
};

export const INACTIVE_AFTER_MS = 48 * 60 * 60 * 1000;

function toMs(value: string | null): number {
  if (!value) return NaN;
  return new Date(value).getTime();
}

/**
 * Returns the latest tracked activity timestamp (in epoch ms) at or after submission creation.
 * Pre-existing account timestamps (created before the popup submission) do not count as new activity.
 */
export function latestRegistrationActivityMs(row: WebsiteRegistrationRow): number {
  const created = toMs(row.created_at);
  let latest = Number.isFinite(created) ? created : 0;
  for (const value of [
    row.login_started_at,
    row.last_login_started_at,
    row.home_clicked_at,
    row.account_created_at,
    row.email_verified_at,
    row.authenticated_at,
    row.claimed_at,
  ]) {
    const ms = toMs(value);
    if (Number.isFinite(ms) && ms > latest) latest = ms;
  }
  return latest;
}

export function getPopupRegistrationProgress(
  row: WebsiteRegistrationRow,
  now = Date.now(),
): { label: string; style: string } {
  if (row.claimed_by || row.claimed_at) {
    return { label: "Profile created", style: "bg-emerald-50 text-emerald-800 border-emerald-200" };
  }

  const inactive = now - latestRegistrationActivityMs(row) >= INACTIVE_AFTER_MS;

  if (row.authenticated_at) {
    if (inactive) {
      return { label: "Signed in · likely left before confirming", style: "bg-rose-50 text-rose-800 border-rose-200" };
    }
    return { label: "Signed in · awaiting confirmation", style: "bg-sky-50 text-sky-800 border-sky-200" };
  }

  if (row.account_created_at) {
    const accountCreatedMs = toMs(row.account_created_at);
    const createdMs = toMs(row.created_at);
    if (Number.isFinite(accountCreatedMs) && Number.isFinite(createdMs) && accountCreatedMs < createdMs) {
      if (inactive) {
        return { label: "Existing account · likely left before sign-in", style: "bg-rose-50 text-rose-800 border-rose-200" };
      }
      return { label: "Existing account · not yet signed in", style: "bg-indigo-50 text-indigo-800 border-indigo-200" };
    }
    if (!row.email_verified_at) {
      if (inactive) {
        return { label: "Likely left · email verification pending", style: "bg-rose-50 text-rose-800 border-rose-200" };
      }
      return { label: "Account created · email verification pending", style: "bg-amber-50 text-amber-800 border-amber-200" };
    }
    if (inactive) {
      return { label: "Likely left · profile not claimed", style: "bg-rose-50 text-rose-800 border-rose-200" };
    }
    return { label: "Account created · profile not claimed", style: "bg-violet-50 text-violet-800 border-violet-200" };
  }

  const homeMs = toMs(row.home_clicked_at);
  const lastLoginMs = toMs(row.last_login_started_at ?? row.login_started_at);
  if (Number.isFinite(homeMs) && (!Number.isFinite(lastLoginMs) || homeMs > lastLoginMs)) {
    return { label: "Returned to homepage", style: "bg-neutral-100 text-neutral-700 border-neutral-200" };
  }

  if (row.login_started_at) {
    if (inactive) {
      return { label: "Likely left during sign-in", style: "bg-rose-50 text-rose-800 border-rose-200" };
    }
    return { label: "Opened sign-in · no account yet", style: "bg-amber-50 text-amber-800 border-amber-200" };
  }

  if (inactive) {
    return { label: "Likely left before sign-in", style: "bg-rose-50 text-rose-800 border-rose-200" };
  }
  return { label: "Submitted · not opened", style: "bg-neutral-100 text-neutral-700 border-neutral-200" };
}

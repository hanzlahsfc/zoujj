// Entry-fee helpers shared by the event landing page (server) and the join
// card (client). Dependency-free and deterministic so server and client
// renders always produce identical text.

/** Highest attendee head count a visitor can pick on the landing page. */
export const MAX_JOIN_ATTENDEES = 6;

/** Options offered in the attendees select. */
export const ATTENDEE_OPTIONS = [1, 2, 3, 4, 5, 6] as const;

/** Payment details for the entry fee, configured through environment variables. */
export const EVENT_FEE_PAYMENT = {
  method: "Easypaisa",
  number: process.env.NEXT_PUBLIC_PAYMENT_EASYPAISA_NUMBER ?? "",
  accountTitle: process.env.NEXT_PUBLIC_PAYMENT_EASYPAISA_TITLE ?? "",
  qrSrc: process.env.NEXT_PUBLIC_PAYMENT_EASYPAISA_QR_URL ?? "",
} as const;

/**
 * Read entry_fee_pkr from an event row (number or numeric string from
 * PostgREST). Missing, zero, negative or non-numeric values mean free entry.
 */
export function normalizeEntryFee(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n);
}

/** Format an amount as "Rs 1,500" with plain ASCII grouping (no Intl). */
export function formatPkr(amount: number): string {
  const rounded = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));
  return `Rs ${rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

/** "1 attendee" / "3 attendees". */
export function attendeeLabel(count: number): string {
  return `${count} ${count === 1 ? "attendee" : "attendees"}`;
}

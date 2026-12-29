// M05 / M09 payments & package tiers — types + verbatim live website constants.
// Internal enum keys (gold_25k / platinum_50k / royal_100k) stay stable for DB
// compatibility. User-facing labels mirror zoujj.com/pricing-plan (Lahore Only).

export type PackageTier = "free" | "diy" | "gold_25k" | "platinum_50k" | "royal_100k";

export const PACKAGE_TIER_RANK: Record<PackageTier, number> = {
  free: 0,
  diy: 1,
  gold_25k: 2,
  platinum_50k: 3,
  royal_100k: 4,
};

export const PACKAGE_TIER_LABELS: Record<PackageTier, string> = {
  free: "Free",
  diy: "DIY Paid (Self-Service)",
  gold_25k: "25,000 Package — Lahore Only",
  platinum_50k: "50,000 Package — Lahore Only",
  royal_100k: "100,000 Package — Platinum (Lahore Only)",
};

export const PACKAGE_TIER_SHORT: Record<PackageTier, string> = {
  free: "Free",
  diy: "DIY",
  gold_25k: "25k · Lahore",
  platinum_50k: "50k · Lahore",
  royal_100k: "Platinum · 100k",
};

export function isBigPackageTier(tier: string | null | undefined): tier is "gold_25k" | "platinum_50k" | "royal_100k" {
  return tier === "gold_25k" || tier === "platinum_50k" || tier === "royal_100k";
}

/** Paid managed tiers only — used by admin-managed create/edit (no Free / DIY). */
export const MANAGED_PACKAGE_TIERS = ["gold_25k", "platinum_50k", "royal_100k"] as const;
export type ManagedPackageTier = (typeof MANAGED_PACKAGE_TIERS)[number];

export function isManagedPackageTier(tier: string | null | undefined): tier is ManagedPackageTier {
  return isBigPackageTier(tier);
}

export function tierRank(tier: string | null | undefined): number {
  if (!tier || !(tier in PACKAGE_TIER_RANK)) return 0;
  return PACKAGE_TIER_RANK[tier as PackageTier];
}

export type PackageRow = {
  id: number;
  type: "diy_local" | "diy_intl" | "managed";
  label: string;
  price_pkr: number;
  contact_limit: number | null;
  validity_days: number | null;
  tagline?: string | null;
  advance_pkr?: number | null;
  remaining_pkr?: number | null;
  remaining_terms?: string | null;
  features?: string[] | null;
  note?: string | null;
};

export type LiveManagedSpec = {
  label: string;
  tagline: string;
  totalPriceLabel: string;
  advanceLabel: string;
  advancePkr: number;
  remainingHeading: string;
  remainingPkr: number;
  remainingTerms: string;
  servicesIncluded: string[];
  note?: string;
};

// Copy shown on /packages and /lounge/packages (managed Lahore packages section).
// The eyebrow was removed on 13 Dec; the empty string keeps the shared TIERS
// shape on the lounge page working without rendering an eyebrow.
export const LIVE_MANAGED_SECTION = {
  eyebrow: "",
  title: "Personal Matchmaking Plans (Lahore Only)",
  sub: "Currently available in Lahore only. Choose a package to get started with a non-refundable advance, and pay the remaining balance upon match confirmation.",
} as const;

export const LIVE_MANAGED_PACKAGES: Record<number, LiveManagedSpec> = {
  25000: {
    label: "25,000 Package — Lahore Only",
    tagline: "",
    totalPriceLabel: "25,000 / Total Package Price",
    advanceLabel: "PKR 10,000",
    advancePkr: 10000,
    remainingHeading: "Remaining: PKR 15,000",
    remainingPkr: 15000,
    remainingTerms: "Payable upon match confirmation (Rishta Tay Hone Par).",
    servicesIncluded: [
      "1 Initial in-home family & lifestyle assessment visit",
      "High-quality curated profile recommendations matching your requirements",
      "Profile screening and basic quality filtering",
      "Controlled match access (families connect directly after mutual interest)",
      "Basic consultation and guidance support",
    ],
    note: "(Note: One initial in-home assessment visit is included. The rest of the meeting scheduling, venues, and physical meetings will be managed by both families themselves.)",
  },
  50000: {
    label: "50,000 Package — Lahore Only",
    tagline: "",
    totalPriceLabel: "50,000 / Total Package Price",
    advanceLabel: "PKR 20,000",
    advancePkr: 20000,
    remainingHeading: "Remaining: PKR 30,000",
    remainingPkr: 30000,
    remainingTerms: "Payable upon match confirmation (Rishta Tay Hone Par).",
    servicesIncluded: [
      "1 Initial in-home family & lifestyle assessment visit",
      "Priority profile search and tailored shortlisting based on your preferences",
      "Complete phone coordination and mutual interest confirmation with both families",
      "Meeting scheduling and time/venue coordination between matched families",
      "Post-meeting feedback follow-up and next-step guidance.",
    ],
    note: "Field verification is not included in this package; it can be booked separately for PKR 10,000 if needed. (Note: One initial in-home assessment visit is included, and our team coordinates the meeting schedule remotely. The rest of the physical meetings will be managed by both families themselves, as physical presence of ZOUJJ consultant at meetings is exclusive to Platinum.)",
  },
  100000: {
    label: "100,000 Package — Platinum (Lahore Only)",
    tagline: "",
    totalPriceLabel: "100,000 / Total Package Price",
    advanceLabel: "PKR 30,000",
    advancePkr: 30000,
    remainingHeading: "Remaining: PKR 70,000",
    remainingPkr: 70000,
    remainingTerms: "Payable upon match confirmation (Rishta Tay Hone Par).",
    servicesIncluded: [
      "Dedicated ZOUJJ consultant",
      "Individual attention",
      "Field verification included (Lahore Only)",
      "Direct communication with prospective families",
      "End-to-end VIP support until the match is finalized",
    ],
  },
};

export function resolveManagedSpec(pkg: PackageRow): LiveManagedSpec | null {
  if (pkg.type !== "managed") return null;
  const fallback = LIVE_MANAGED_PACKAGES[pkg.price_pkr];
  const advancePkr = pkg.advance_pkr ?? fallback?.advancePkr ?? pkg.price_pkr;
  const remainingPkr = pkg.remaining_pkr ?? fallback?.remainingPkr ?? Math.max(0, pkg.price_pkr - advancePkr);
  const features = Array.isArray(pkg.features) && pkg.features.length > 0
    ? pkg.features
    : fallback?.servicesIncluded ?? [];
  const note = (pkg.note && pkg.note.trim()) || fallback?.note || undefined;
  return {
    label: fallback?.label ?? pkg.label,
    tagline: pkg.tagline || fallback?.tagline || "",
    totalPriceLabel: `${pkg.price_pkr.toLocaleString("en-PK")} / Total Package Price`,
    advanceLabel: `PKR ${advancePkr.toLocaleString("en-PK")}`,
    advancePkr,
    remainingHeading: `Remaining: PKR ${remainingPkr.toLocaleString("en-PK")}`,
    remainingPkr,
    remainingTerms: pkg.remaining_terms || fallback?.remainingTerms || "Payable upon match confirmation (Rishta Tay Hone Par).",
    servicesIncluded: features,
    note,
  };
}

export type TxRow = {
  id: string;
  status: "pending" | "approved" | "rejected";
  member_note: string | null;
  admin_note: string | null;
  created_at: string;
  package_label: string;
  price_pkr: number;
};

// Where members send the money. Account details and the QR image URL are
// configured through environment variables so they are not hardcoded here.
export type PaymentDetail = { label: string; value: string; qr?: string };

const PAYMENT_EASYPAISA_NUMBER = process.env.NEXT_PUBLIC_PAYMENT_EASYPAISA_NUMBER ?? "";
const PAYMENT_EASYPAISA_TITLE = process.env.NEXT_PUBLIC_PAYMENT_EASYPAISA_TITLE ?? "";
const PAYMENT_EASYPAISA_QR_URL = process.env.NEXT_PUBLIC_PAYMENT_EASYPAISA_QR_URL ?? "";

export const PAYMENT_DETAILS: PaymentDetail[] = [
  ...(PAYMENT_EASYPAISA_NUMBER
    ? [{ label: "Easypaisa", value: PAYMENT_EASYPAISA_NUMBER }]
    : []),
  ...(PAYMENT_EASYPAISA_TITLE
    ? [{ label: "Easypaisa account title", value: PAYMENT_EASYPAISA_TITLE }]
    : []),
  ...(PAYMENT_EASYPAISA_QR_URL
    ? [{ label: "Easypaisa QR (ZOUJJ)", value: "Scan to pay", qr: PAYMENT_EASYPAISA_QR_URL }]
    : []),
];

// Client-approved advisory copy (docs/milestones.md).
export const PAYMENT_ADVISORY =
  "Send the Easypaisa payment and share the screenshot on WhatsApp. Payment verification takes 24 to 48 hours.";

export function pkr(n: number) {
  return `Rs. ${n.toLocaleString("en-PK")}`;
}

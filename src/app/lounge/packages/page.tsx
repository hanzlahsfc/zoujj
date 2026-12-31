import AppHeader from "@/components/app-header";
import { requireCompleteMember } from "@/lib/member";
import { getPoints } from "@/lib/points";
import {
  LIVE_MANAGED_SECTION,
  PACKAGE_TIER_LABELS,
  PAYMENT_ADVISORY,
  pkr,
  resolveManagedSpec,
  type PackageRow,
} from "@/lib/payments";
import { FINAL_OPTIONS } from "@/lib/matchmaking";
import BuyForm from "./buy-form";
import ManagedScroll from "./managed-scroll";
import { cookies } from "next/headers";

export const instant = false;
export const metadata = { title: "Packages - Zoujj" };

const TIERS: { type: PackageRow["type"]; eyebrow?: string; title: string; sub: string }[] = [
  {
    type: "diy_local",
    title: "Self-Service",
    sub: "Optional one-time access. Build your own profile and manage conversations directly; no ZOUJJ coordination.",
  },
  {
    type: "managed",
    eyebrow: LIVE_MANAGED_SECTION.eyebrow,
    title: LIVE_MANAGED_SECTION.title,
    sub: LIVE_MANAGED_SECTION.sub,
  },
];

const pill: Record<string, { label: string; cls: string; dot: string }> = {
  pending: { label: "Under review", cls: "bg-amber-50 text-amber-700", dot: "bg-amber-500" },
  approved: { label: "Approved", cls: "bg-[#440D10]/10 text-[#440D10]", dot: "bg-[#440D10]" },
  rejected: { label: "Declined", cls: "bg-neutral-100 text-neutral-500", dot: "bg-neutral-400" },
};

export default async function PackagesPage({
  searchParams,
}: {
  searchParams: Promise<{ highlight?: string; plan?: string }>;
}) {
  const { highlight, plan } = await searchParams;
  const highlightManaged = highlight === "managed";
  const requestedPlan = plan ?? (await cookies()).get("zj_plan")?.value;
  const selectedPlan = requestedPlan && /^[1-9]$/.test(requestedPlan) ? Number(requestedPlan) : null;
  const returnTo = selectedPlan ? `/lounge/packages?plan=${selectedPlan}` : "/lounge/packages";
  const { supabase, user, profile } = await requireCompleteMember(returnTo);
  const [{ data: me }, { data: pkgs }, { data: txs }, points] = await Promise.all([
    supabase
      .from("profiles")
      .select("contact_credits, package_valid_until, package_tier, self_service_paid")
      .eq("id", user.id)
      .single(),
    supabase
      .from("packages")
      .select("id, sort, type, label, price_pkr, contact_limit, validity_days, tagline, advance_pkr, remaining_pkr, remaining_terms, features, note")
      .eq("active", true)
      .order("sort"),
    supabase
      .from("payment_transactions")
      .select("id, status, member_note, admin_note, created_at, packages(label, price_pkr)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    getPoints(supabase),
  ]);
  const packages = ((pkgs ?? []) as unknown as (PackageRow & { sort: number })[])
    .filter((p) => p.type === "managed" || (p.type === "diy_local" && p.label === "Self-Service"));
  const history = (txs ?? []).map((t) => {
    const pk = t.packages as unknown as { label: string; price_pkr: number } | null;
    return { ...t, package_label: pk?.label ?? "Package", price_pkr: pk?.price_pkr ?? 0 };
  });
  const hasPending = history.some((t) => t.status === "pending");
  const validUntil = me?.package_valid_until ? new Date(me.package_valid_until) : null;
  const currentTier = (me?.package_tier ?? profile?.package_tier ?? "free") as keyof typeof PACKAGE_TIER_LABELS;
  const selfServicePaid = !!(me as { self_service_paid?: boolean } | null)?.self_service_paid;

  const orderedTiers = highlightManaged
    ? [...TIERS.filter((t) => t.type === "managed"), ...TIERS.filter((t) => t.type !== "managed")]
    : TIERS;

  return (
    <main className="min-h-screen bg-neutral-50">
      <AppHeader email={user.email} isAdmin={profile?.role === "admin"} />
      <ManagedScroll active={highlightManaged} />
      <div className="max-w-5xl mx-auto px-4 py-8 max-md:pb-24 space-y-6">
        <div>
          <h1 className="text-xl font-semibold">Packages</h1>
          <p className="text-sm text-neutral-500 mt-1">
            Choose the optional one-time self-service plan or one of the paid coordination packages.
          </p>
        </div>

        {highlightManaged && (
          <div className="rounded-2xl border border-[#440D10]/30 bg-gradient-to-br from-[#440D10] to-[#7a2230] p-5 text-white shadow-sm space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-white/75">
              ZOUJJ Services &amp; Packages
            </p>
            <p className="text-base font-semibold text-right" dir="rtl" lang="ur">
              {FINAL_OPTIONS.packages.textUr}
            </p>
            <p className="text-xs text-white/80">
              Choose the 25,000, 50,000, or 100,000 Platinum package below (Lahore Only).
            </p>
          </div>
        )}

        {/* Current tier & balance */}
        <div className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-sm flex flex-wrap items-center gap-x-8 gap-y-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">Current package tier</p>
            <p className="mt-1 text-lg font-semibold text-[#440D10]">{PACKAGE_TIER_LABELS[currentTier] ?? "Free"}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">Contact points</p>
            <p className="mt-1 text-2xl font-semibold text-[#440D10]">
              {selfServicePaid ? "Unlimited self-service requests" : `${points.used} used, ${points.total} left`}
            </p>
            <p className="text-xs text-neutral-400 mt-0.5">
              {points.purchased} package · {points.referral} referral
            </p>
          </div>
          {validUntil && validUntil > new Date() && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">Valid until</p>
              <p className="mt-1 text-lg font-semibold text-neutral-800">
                {validUntil.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
              </p>
            </div>
          )}
          {hasPending && (
            <p className="ml-auto text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
              A payment is under review - new purchases open once it&apos;s decided.
            </p>
          )}
        </div>

        {/* Tiers */}
        {orderedTiers.map((t) => {
          const list = packages.filter((p) => p.type === t.type);
          if (!list.length) return null;
          const isManaged = t.type === "managed";
          const isSelfService = t.type === "diy_local";
          return (
            <section
              key={t.type}
              id={isManaged ? "managed-packages" : undefined}
              className={`space-y-3.5 scroll-mt-20 ${
                isManaged && highlightManaged
                  ? "rounded-2xl border-2 border-[#440D10] bg-[#440D10]/[0.03] p-4 sm:p-5"
                  : ""
              }`}
            >
              <div>
                {t.eyebrow && (
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#440D10]">
                    {t.eyebrow}
                  </p>
                )}
                <h2 className="text-base font-semibold text-neutral-900">{t.title}</h2>
                <p className="text-sm text-neutral-500 max-w-2xl">{t.sub}</p>
              </div>
              <div className={`grid ${isSelfService ? "sm:grid-cols-2" : "sm:grid-cols-3"} gap-4 items-stretch`}>
                {list.map((p) => {
                  const spec = resolveManagedSpec(p);
                  return (
                    <div
                      key={p.id}
                      id={`plan-${p.sort}`}
                      className={`bg-white border rounded-2xl p-5 shadow-sm flex flex-col transition-all ${
                        isManaged && highlightManaged
                          ? "border-[#440D10]/40 ring-1 ring-[#440D10]/15"
                          : "border-neutral-200"
                      }`}
                    >
                      {isSelfService ? (
                        <>
                          <div>
                            <h3 className="text-lg font-bold text-neutral-900">Self-Service</h3>
                            <p className="mt-2.5 text-xl font-bold text-[#440D10]">{pkr(p.price_pkr)} · one time</p>
                          </div>
                          <ul className="mt-4 mb-4 space-y-2 text-sm text-neutral-700 flex-1">
                            <li>Create and manage your own profile</li>
                            <li>Unlimited requests after payment approval</li>
                            <li>Numbers show after a request is accepted</li>
                            <li>No calls, messages, verification, or coordination by ZOUJJ; users manage their own information and conversations</li>
                            <li>Photo blur and profile privacy remain unchanged</li>
                          </ul>
                        </>
                      ) : spec ? (
                        <>
                          <div>
                            <h3 className="text-lg font-bold text-neutral-900">{spec.label}</h3>
                            {spec.tagline && (
                              <p className="text-xs font-medium text-neutral-500 mt-0.5">{spec.tagline}</p>
                            )}
                            <p className="mt-2.5 text-xl font-bold text-[#440D10]">
                              PKR {spec.totalPriceLabel}
                            </p>
                          </div>

                          <div className="mt-3.5 rounded-xl border border-[#440D10]/15 bg-[#440D10]/[0.03] p-3.5 space-y-2">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                                Advance Payment (Non-Refundable)
                              </span>
                              <span className="text-sm font-bold text-[#440D10]">{spec.advanceLabel}</span>
                            </div>
                            <div className="pt-2 border-t border-[#440D10]/10">
                              <p className="text-xs font-semibold text-neutral-800">{spec.remainingHeading}</p>
                              <p className="text-[11px] text-neutral-500 mt-0.5">{spec.remainingTerms}</p>
                            </div>
                          </div>

                          <div className="mt-4 mb-4 flex-1">
                            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400 mb-2">
                              Services Included
                            </p>
                            <ul className="space-y-1.5 text-sm text-neutral-700">
                              {spec.servicesIncluded.map((feat) => (
                                <li key={feat} className="flex items-start gap-2">
                                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#440D10] shrink-0" />
                                  <span>{feat}</span>
                                </li>
                              ))}
                            </ul>
                            {spec.note && (
                              <p className="mt-3 text-[11px] leading-relaxed text-neutral-500 italic">
                                {spec.note}
                              </p>
                            )}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex items-baseline justify-between gap-2">
                            <h3 className="font-semibold text-neutral-900">{p.label}</h3>
                            <p className="text-lg font-bold text-[#440D10]">{pkr(p.price_pkr)}</p>
                          </div>
                          <ul className="mt-2.5 mb-4 space-y-1 text-sm text-neutral-600 flex-1">
                            {p.contact_limit != null && <li>{p.contact_limit} contacts</li>}
                            <li>No expiry</li>
                          </ul>
                        </>
                      )}

                      <div className="mt-auto">
                        {isSelfService && selfServicePaid ? (
                          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-center text-sm font-semibold text-emerald-700">Self-Service active</p>
                        ) : (
                          <BuyForm key={String(selectedPlan === p.sort)} pkg={p} hasPending={hasPending} selected={selectedPlan === p.sort} />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}

        {/* Payment history */}
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-neutral-900">Payment history</h2>
          <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm divide-y divide-neutral-100">
            {history.length === 0 && (
              <p className="px-5 py-8 text-center text-sm text-neutral-400">No payments yet.</p>
            )}
            {history.map((t) => {
              const p = pill[t.status];
              return (
                <div key={t.id} className="px-5 py-3.5 flex items-center gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-neutral-900 truncate">
                      {t.package_label} - {pkr(t.price_pkr)}
                    </p>
                    <p className="text-xs text-neutral-400">
                      {new Date(t.created_at).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                      {t.status === "rejected" && t.admin_note ? ` · ${t.admin_note}` : ""}
                    </p>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${p.cls}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${p.dot}`} />
                    {p.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <p className="text-xs text-neutral-400 leading-relaxed">
          {PAYMENT_ADVISORY} Once approved, your package tier or contact balance updates automatically.
        </p>
      </div>
    </main>
  );
}

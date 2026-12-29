import Link from "next/link";
import type { Points } from "@/lib/points";

/** "2 used, 3 left" usage counter with package / referral breakdown. */
export default function PointsCounter({ points, compact }: { points: Points; compact?: boolean }) {
  if (compact) {
    return (
      <span className="text-xs text-neutral-500">
        <b className="text-neutral-900">{points.used}</b> used,{" "}
        <b className="text-neutral-900">{points.total}</b> left
      </span>
    );
  }

  return (
    <section className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-sm flex items-center justify-between gap-4 flex-wrap">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">Contact points</p>
        <p className="mt-1 text-lg font-semibold text-[#440D10]">
          {points.used} used, {points.total} left
        </p>
        <p className="text-xs text-neutral-500 mt-0.5" dir="rtl" lang="ur">
          استعمال شدہ {points.used} · باقی {points.total}
        </p>
        <p className="text-xs text-neutral-400 mt-1">
          {points.purchased} package · {points.referral} referral unlock{points.referral === 1 ? "" : "s"}
        </p>
      </div>
      <Link
        href="/lounge/packages"
        className="text-sm border border-neutral-200 rounded-lg px-4 py-2 font-medium text-[#440D10] hover:bg-[#440D10]/5 transition-colors"
      >
        Get more points
      </Link>
    </section>
  );
}

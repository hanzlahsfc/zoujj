import Link from "next/link";
import PackagesFooter from "@/app/packages/packages-footer";
import PackagesHeader from "@/app/packages/packages-header";

export default function EventNotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-[#FAF6F0] text-[#2d2426]">
      <PackagesHeader />
      <main className="flex flex-1 items-center justify-center bg-[#FBF7F2] px-5 py-14 sm:py-20">
        <div className="w-full max-w-lg rounded-[28px] border border-[#eadfd5] bg-white px-6 py-9 text-center shadow-[0_18px_50px_rgba(68,13,16,0.09)] sm:px-10 sm:py-11">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#440D10]/10 text-[#440D10]">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-6 w-6"
              aria-hidden="true"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <path d="M16 2v4M8 2v4M3 10h18M9 15l6 2M15 15l-6 2" />
            </svg>
          </span>
          <h1 className="mt-4 font-serif text-[clamp(1.7rem,4.5vw,2.3rem)] font-medium leading-tight text-[#440D10]">
            Event not found
          </h1>
          <p className="mx-auto mt-3 max-w-sm text-[15px] leading-relaxed text-[#5c5355]">
            This event link may be incorrect, or the event is no longer available. Check the
            link you received or head back to Zoujj to explore other ways to join.
          </p>
          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <a
              href="https://zoujj.com/"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-gradient-to-br from-[#8c2440] to-[#440D10] px-6 py-3 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(68,13,16,0.22)] transition-opacity hover:opacity-95"
            >
              Go to Zoujj.com
            </a>
            <Link
              href="/packages"
              className="inline-flex min-h-12 items-center justify-center rounded-full border-[1.5px] border-[#440D10]/25 bg-white px-6 py-3 text-sm font-semibold text-[#440D10] transition-colors hover:border-[#440D10]/50 hover:bg-[#FAF6F0]"
            >
              View packages
            </Link>
          </div>
        </div>
      </main>
      <PackagesFooter />
    </div>
  );
}

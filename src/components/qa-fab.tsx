"use client";
import Link from "next/link";
import { useState } from "react";

// WhatsApp-style floating action button for Q&A
export default function QAFloatingButton({ connectionId }: { connectionId: string }) {
  const [tooltip, setTooltip] = useState(false);

  return (
    <div className="fixed bottom-24 right-6 z-40 md:bottom-8 md:right-8">
      <Link
        href={`/lounge/qa/${connectionId}`}
        onMouseEnter={() => setTooltip(true)}
        onMouseLeave={() => setTooltip(false)}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-[#440D10] text-white shadow-lg hover:bg-[#5a1419] active:scale-95 transition-all"
        aria-label="Open Compatibility Q&A"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          <path d="M9 10h6" />
          <path d="M9 14h3" />
        </svg>

        {/* Tooltip */}
        {tooltip && (
          <span className="absolute bottom-full right-0 mb-2 whitespace-nowrap rounded-lg bg-neutral-900 px-3 py-1.5 text-xs text-white shadow-lg">
            Compatibility Q&amp;A
          </span>
        )}
      </Link>
    </div>
  );
}

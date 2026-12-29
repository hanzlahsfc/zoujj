"use client";

import { useState } from "react";

/** Opens the browser print dialog so the member profile can be saved as a clean PDF. */
export default function DownloadPdfButton({ name }: { name?: string }) {
  const [busy, setBusy] = useState(false);

  function handleDownload() {
    if (busy) return;
    setBusy(true);
    const prevTitle = document.title;
    if (name) document.title = `${name} - Zoujj Profile`;
    // window.print() blocks until the print dialog closes on desktop; on mobile
    // it opens the system print sheet. Give the UI a tick to set the title first.
    window.setTimeout(() => {
      try {
        window.print();
      } finally {
        window.setTimeout(() => {
          document.title = prevTitle;
          setBusy(false);
        }, 400);
      }
    }, 80);
  }

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={busy}
      className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#440D10]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#440D10] shadow-sm transition-colors hover:bg-[#440D10]/[0.04] active:scale-[0.98] disabled:opacity-60 print:hidden"
      aria-label="Download profile as PDF"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
        <path d="M12 3v12" />
        <path d="m7 10 5 5 5-5" />
        <path d="M5 21h14" />
      </svg>
      {busy ? "Opening..." : "Download PDF"}
    </button>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { logProfilePdfDownload } from "@/app/admin/profile-code";

type TemplateId = "classic" | "navy";

/**
 * Admin-only PDF export controls: pick a profile template, then open the
 * browser print dialog. "Navy Gold" prints the separate card sheet rendered on
 * the member page; "Classic" prints the normal profile page.
 * The downloaded file is named with the profile code (e.g. LHR-M23-1-90435).
 */
export default function ProfilePdfExport({
  name,
  profileId,
  profileCode,
}: {
  name?: string;
  profileId?: string;
  profileCode?: string | null;
}) {
  const [template, setTemplate] = useState<TemplateId>("classic");
  const [busy, setBusy] = useState(false);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("zoujj-pdf-template");
      if (saved === "navy" || saved === "classic") setTemplate(saved);
    } catch { /* storage unavailable */ }
    return () => cleanupRef.current?.();
  }, []);

  function choose(next: TemplateId) {
    setTemplate(next);
    try { window.localStorage.setItem("zoujj-pdf-template", next); } catch { /* ignore */ }
  }

  function handleDownload() {
    if (busy) return;
    setBusy(true);
    const prevTitle = document.title;
    if (profileCode) document.title = profileCode;
    else if (name) document.title = `${name} - Zoujj Profile`;
    if (profileId && profileCode) {
      void logProfilePdfDownload(profileId, profileCode).catch(() => {});
    }
    document.body.classList.toggle("profile-template-navy", template === "navy");
    const cleanup = () => {
      document.body.classList.remove("profile-template-navy");
      document.title = prevTitle;
      setBusy(false);
      cleanupRef.current = null;
      window.removeEventListener("afterprint", cleanup);
    };
    cleanupRef.current = cleanup;
    window.addEventListener("afterprint", cleanup);
    // window.print() blocks until the print dialog closes on desktop; on mobile
    // it opens the system print sheet. Give the UI a tick to set the template.
    window.setTimeout(() => {
      try {
        window.print();
      } finally {
        window.setTimeout(() => {
          if (cleanupRef.current === cleanup) cleanup();
        }, template === "navy" ? 1200 : 400);
      }
    }, 80);
  }

  return (
    <div className="flex items-center gap-2 print:hidden">
      <label className="sr-only" htmlFor="profile-pdf-template">PDF template</label>
      <select
        id="profile-pdf-template"
        value={template}
        disabled={busy}
        onChange={(e) => choose(e.target.value === "navy" ? "navy" : "classic")}
        className="min-h-9 rounded-lg border border-[#440D10]/25 bg-white px-2.5 py-2 text-xs font-semibold text-[#440D10] shadow-sm outline-none focus:border-[#440D10] disabled:opacity-60"
      >
        <option value="classic">Template: Classic</option>
        <option value="navy">Template: Maroon Gold Card</option>
      </select>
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
    </div>
  );
}

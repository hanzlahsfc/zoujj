"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { submitPayment, type PayState } from "./actions";
import { PAYMENT_ADVISORY, PAYMENT_DETAILS, pkr, resolveManagedSpec, type PackageRow } from "@/lib/payments";
import Spinner from "@/components/spinner";

const input = "w-full border border-neutral-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#440D10]/30";

async function compressReceipt(file: File): Promise<File> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file;
  const scale = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.85));
  return blob ? new File([blob], "receipt.jpg", { type: "image/jpeg" }) : file;
}

export default function BuyForm({ pkg, hasPending, selected }: { pkg: PackageRow; hasPending: boolean; selected: boolean }) {
  const [open, setOpen] = useState(selected && !hasPending);
  const triggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!selected) return;
    document.cookie = "zj_plan=;path=/;max-age=0;SameSite=Lax";
    triggerRef.current?.scrollIntoView({ block: "center" });
  }, [selected]);
  const [s, action, pending] = useActionState<PayState, FormData>(submitPayment, {});
  const fileRef = useRef<HTMLInputElement>(null);
  const [compressing, setCompressing] = useState(false);
  const spec = resolveManagedSpec(pkg);
  const isSelfService = pkg.label === "Self-Service";

  const onPick = async () => {
    const el = fileRef.current;
    const file = el?.files?.[0];
    if (!el || !file) return;
    setCompressing(true);
    try {
      const small = await compressReceipt(file);
      if (small !== file) {
        const dt = new DataTransfer();
        dt.items.add(small);
        el.files = dt.files;
      }
    } finally {
      setCompressing(false);
    }
  };

  if (s.ok) {
    return <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2.5 text-sm text-emerald-800">{s.ok}</div>;
  }

  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        disabled={hasPending}
        onClick={() => setOpen(true)}
        title={hasPending ? "A payment is already under review" : undefined}
        className="w-full min-h-11 rounded-lg py-2.5 px-3 text-sm font-semibold bg-[#440D10] text-white hover:bg-[#5a1419] active:scale-[0.97] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {hasPending
          ? "Payment under review"
          : isSelfService
            ? `Choose Self-Service (${pkr(pkg.price_pkr)})`
            : spec
            ? `Choose ${spec.label} (${spec.advanceLabel} Advance)`
            : `Choose ${pkr(pkg.price_pkr)}`}
      </button>

      {open && !hasPending && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-4"
          onClick={() => !pending && setOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
                {spec ? spec.label : pkg.label}
              </p>
              <h3 className="mt-0.5 text-xl font-bold text-[#440D10]">
                {spec ? `PKR ${spec.totalPriceLabel}` : pkr(pkg.price_pkr)}
              </h3>
              {spec ? (
                <div className="mt-2 rounded-xl bg-[#440D10]/[0.04] border border-[#440D10]/15 px-3.5 py-2.5 text-left space-y-1">
                  <p className="text-xs font-semibold text-[#440D10]">
                    Advance Payment now: {spec.advanceLabel} (Non-Refundable)
                  </p>
                  <p className="text-[11px] text-neutral-600">
                    {spec.remainingHeading} — {spec.remainingTerms}
                  </p>
                </div>
              ) : isSelfService ? (
                <p className="mt-1 text-[13px] text-neutral-500">
                  One-time payment. The plan activates after receipt approval.
                </p>
              ) : (
                <p className="mt-1 text-[13px] text-neutral-500">
                  {pkg.contact_limit != null ? `${pkg.contact_limit} contacts` : ""}
                  {pkg.validity_days ? ` · ${pkg.validity_days}-day validity` : ""}
                </p>
              )}
            </div>

            <form action={action} className="mt-5 space-y-4 text-left">
              <input type="hidden" name="package_id" value={pkg.id} />
              <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-4 space-y-1.5">
                <p className="text-xs font-semibold text-neutral-700">
                  Send {spec ? `${spec.advanceLabel} (Advance Payment, Non-Refundable)` : pkr(pkg.price_pkr)} to:
                </p>
                {PAYMENT_DETAILS.map((d) => (
                  <div key={d.label} className="text-[13px] text-neutral-600 flex justify-between items-center gap-3">
                    <span className="text-neutral-400 shrink-0">{d.label}</span>
                    {d.qr ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={d.qr} alt={`${d.label} - scan to pay`} className="h-24 w-auto rounded-lg border border-neutral-200 bg-white" />
                    ) : (
                      <span className="font-medium text-right">{d.value}</span>
                    )}
                  </div>
                ))}
                <p className="text-[11px] leading-relaxed text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-2 !mt-3">
                  {PAYMENT_ADVISORY}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1.5">Payment receipt *</label>
                <input
                  ref={fileRef}
                  onChange={onPick}
                  name="proof"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  required
                  className="w-full text-xs text-neutral-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#440D10]/10 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-[#440D10] hover:file:bg-[#440D10]/15"
                />
                {compressing && (
                  <p className="mt-1.5 text-xs text-neutral-500 inline-flex items-center gap-1.5">
                    <Spinner /> Preparing image…
                  </p>
                )}
              </div>
              {isSelfService && (
                <label className="flex items-start gap-2.5 rounded-xl border border-neutral-200 bg-white p-3 text-xs leading-relaxed text-neutral-600">
                  <input
                    type="checkbox"
                    name="self_service_ack"
                    value="yes"
                    required
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#440D10]"
                  />
                  <span>
                    I will create and manage my profile and conversations myself. ZOUJJ will not call, message, verify, or coordinate these matches and is not responsible for profile information or conversations. If a request is accepted, both phone numbers will be shared.
                  </span>
                </label>
              )}
              <input name="note" placeholder="Transaction reference (optional)" maxLength={200} className={input} />

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setOpen(false)}
                  className="flex-1 min-h-11 border border-neutral-300 rounded-lg py-2 text-sm font-medium hover:bg-neutral-50 active:scale-[0.97] transition-all disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  disabled={pending || compressing}
                  className="flex-1 min-h-11 inline-flex items-center justify-center gap-2 bg-[#440D10] hover:bg-[#5a1419] active:scale-[0.97] text-white rounded-lg py-2 text-sm font-semibold transition-all disabled:opacity-50"
                >
                  {pending && <Spinner />}Submit for review
                </button>
              </div>
              {s.error && <p className="text-xs text-red-600">{s.error}</p>}
            </form>
          </div>
        </div>
      )}
    </>
  );
}

// Signed private-bucket image: WebP primary with JPEG fallback.
export default function Photo({
  webp, jpg, alt, className, emptyLabel, emptyCode,
}: {
  webp: string | null; jpg: string | null; alt: string; className?: string;
  /** Shown when there is no image (e.g. photo-exempt profession copy). */
  emptyLabel?: string;
  /** Optional profile code shown under the empty label. */
  emptyCode?: string | null;
}) {
  if (!webp && !jpg) {
    return (
      <div className={`bg-neutral-100 flex flex-col items-center justify-center gap-1 text-neutral-400 text-[11px] leading-snug text-center px-2 ${className ?? ""}`}>
        <span>{emptyLabel ?? "No photo"}</span>
        {emptyCode && (
          <span className="font-mono text-[10px] font-bold tracking-wide text-[#440D10] break-all">
            {emptyCode}
          </span>
        )}
      </div>
    );
  }
  return (
    <picture>
      {webp && <source srcSet={webp} type="image/webp" />}
      <img src={jpg ?? webp ?? ""} alt={alt} className={className} loading="lazy" />
    </picture>
  );
}

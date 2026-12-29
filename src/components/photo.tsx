// Signed private-bucket image: WebP primary with JPEG fallback.
export default function Photo({
  webp, jpg, alt, className, emptyLabel,
}: {
  webp: string | null; jpg: string | null; alt: string; className?: string;
  /** Shown when there is no image (e.g. photo-exempt profession copy). */
  emptyLabel?: string;
}) {
  if (!webp && !jpg) {
    return (
      <div className={`bg-neutral-100 flex items-center justify-center text-neutral-400 text-[11px] leading-snug text-center px-2 ${className ?? ""}`}>
        {emptyLabel ?? "No photo"}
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

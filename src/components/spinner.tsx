export default function Spinner({ className = "border-white/40 border-t-white" }: { className?: string }) {
  return <span className={`inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 ${className}`} aria-hidden="true" />;
}

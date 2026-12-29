export default function Loading() {
  return (
    <main className="min-h-screen bg-neutral-50">
      <div className="h-16 bg-white/80 border-b border-neutral-200/70" />
      <div className="max-w-2xl mx-auto px-4 py-6 sm:py-8 space-y-5 max-md:pb-24 animate-pulse">
        <div className="space-y-2"><div className="h-7 w-32 bg-neutral-200 rounded" /><div className="h-4 w-56 bg-neutral-100 rounded" /></div>
        <div className="h-12 rounded-full bg-neutral-200/60" />
        <div className="bg-white border border-neutral-200 rounded-2xl p-4 space-y-4">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-full bg-neutral-200 shrink-0" />
            <div className="flex-1 space-y-2"><div className="h-4 w-28 bg-neutral-200 rounded" /><div className="h-3 w-40 bg-neutral-100 rounded" /></div>
          </div>
          <div className="flex gap-2"><div className="flex-1 h-11 bg-neutral-200 rounded-lg" /><div className="flex-1 h-11 bg-neutral-100 rounded-lg" /></div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-2xl divide-y divide-neutral-100">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3.5 px-4 py-3.5">
              <div className="w-12 h-12 rounded-full bg-neutral-200 shrink-0" />
              <div className="flex-1 space-y-2"><div className="h-3.5 w-28 bg-neutral-200 rounded" /><div className="h-3 w-20 bg-neutral-100 rounded" /></div>
              <div className="h-6 w-20 bg-neutral-100 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}

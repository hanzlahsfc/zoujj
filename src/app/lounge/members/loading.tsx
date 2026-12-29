export default function Loading() {
  return (
    <main className="min-h-screen bg-neutral-50">
      <div className="h-16 bg-white/80 border-b border-neutral-200/70" />
      <div className="max-w-5xl mx-auto px-4 py-6 sm:py-8 space-y-5 max-md:pb-24 animate-pulse">
        <div className="rounded-2xl h-[92px] bg-gradient-to-br from-[#440D10]/15 to-[#7a2230]/15" />
        <div className="bg-white border border-neutral-200 rounded-2xl h-[104px]" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="bg-white border border-neutral-200 rounded-2xl overflow-hidden">
              <div className="aspect-[4/5] bg-neutral-200" />
              <div className="px-3 py-2.5"><div className="h-3 w-2/3 bg-neutral-200 rounded" /></div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}

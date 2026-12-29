export default function Loading() {
  return (
    <main className="min-h-screen bg-neutral-50">
      <div className="h-16 bg-white/80 border-b border-neutral-200/70" />
      <div className="max-w-4xl mx-auto px-4 py-6 sm:py-8 space-y-5 max-md:pb-24 animate-pulse">
        <div className="h-4 w-28 bg-neutral-200 rounded" />
        <div className="grid md:grid-cols-[320px_1fr] gap-5 items-start">
          <div className="aspect-[4/5] bg-neutral-200 rounded-2xl" />
          <div className="space-y-4">
            <div className="rounded-2xl h-[120px] bg-gradient-to-br from-[#440D10]/15 to-[#7a2230]/15" />
            <div className="bg-white border border-neutral-200 rounded-2xl h-[200px]" />
            <div className="bg-white border border-neutral-200 rounded-2xl h-[130px]" />
          </div>
        </div>
      </div>
    </main>
  );
}

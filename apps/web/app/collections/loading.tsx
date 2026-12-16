export default function CollectionsLoading() {
  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-14 lg:py-16" aria-busy="true">
      <p className="sr-only">Loading the catalogue</p>
      <div className="h-3 w-24 animate-pulse rounded-full bg-line" />
      <div className="mt-5 h-10 w-full max-w-2xl animate-pulse rounded-lg bg-line/80" />
      <div className="mt-4 h-4 w-full max-w-xl animate-pulse rounded-full bg-line/60" />

      <div className="mt-8 flex gap-2">
        {[64, 96, 88, 80].map((width) => (
          <div
            key={width}
            className="h-9 animate-pulse rounded-full bg-line/70"
            style={{ width }}
          />
        ))}
      </div>

      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <div key={index} className="overflow-hidden rounded-2xl border border-line bg-surface">
            <div className="aspect-[4/3] animate-pulse bg-line/50" />
            <div className="space-y-3 p-5">
              <div className="h-2.5 w-16 animate-pulse rounded-full bg-line" />
              <div className="h-4 w-40 animate-pulse rounded-full bg-line/80" />
              <div className="h-3 w-24 animate-pulse rounded-full bg-line/60" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

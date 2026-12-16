export default function ProductLoading() {
  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-10 lg:py-14" aria-busy="true">
      <p className="sr-only">Loading the piece</p>
      <div className="h-3 w-40 animate-pulse rounded-full bg-line" />

      <div className="mt-8 grid gap-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-14">
        <div className="aspect-[4/3] animate-pulse rounded-[28px] border border-line bg-line/50" />

        <div className="space-y-4">
          <div className="h-3 w-20 animate-pulse rounded-full bg-line" />
          <div className="h-12 w-3/4 animate-pulse rounded-lg bg-line/80" />
          <div className="h-4 w-40 animate-pulse rounded-full bg-line/70" />
          <div className="h-3 w-full animate-pulse rounded-full bg-line/60" />
          <div className="h-3 w-5/6 animate-pulse rounded-full bg-line/60" />
          <div className="mt-4 flex gap-2">
            {[88, 76, 64, 96].map((width) => (
              <div
                key={width}
                className="h-8 animate-pulse rounded-full bg-line/70"
                style={{ width }}
              />
            ))}
          </div>
          <div className="mt-4 flex gap-3">
            <div className="h-10 w-44 animate-pulse rounded-full bg-line/80" />
            <div className="h-10 w-28 animate-pulse rounded-full bg-line/60" />
          </div>
        </div>
      </div>
    </div>
  );
}

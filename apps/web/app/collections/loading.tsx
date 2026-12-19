/** Route-level loading skeleton for /collections (shown during navigation). */
export default function CollectionsLoading() {
  return (
    <div aria-busy="true" aria-label="Loading the collection" className="pb-16">
      <section className="border-b border-line/70 bg-surface/40">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[0.98fr_1.02fr] lg:gap-14 lg:py-16">
          <div>
            <div className="h-3 w-40 animate-pulse rounded-full bg-line/70" />
            <div className="mt-5 h-10 w-full max-w-md animate-pulse rounded-xl bg-line/70" />
            <div className="mt-3 h-10 w-4/5 max-w-sm animate-pulse rounded-xl bg-line/70" />
            <div className="mt-5 h-4 w-full max-w-lg animate-pulse rounded-full bg-line/60" />
            <div className="mt-2 h-4 w-3/4 max-w-md animate-pulse rounded-full bg-line/60" />
            <div className="mt-7 flex gap-3">
              <div className="h-11 w-40 animate-pulse rounded-full bg-line/70" />
              <div className="h-11 w-36 animate-pulse rounded-full bg-line/60" />
            </div>
            <div className="mt-9 grid max-w-lg grid-cols-3 gap-4 border-t border-line pt-5">
              {[0, 1, 2].map((index) => (
                <div key={index}>
                  <div className="h-3 w-16 animate-pulse rounded-full bg-line/60" />
                  <div className="mt-2 h-7 w-10 animate-pulse rounded-lg bg-line/70" />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 sm:space-y-4">
            <div className="aspect-[4/3] animate-pulse rounded-[28px] bg-line/60" />
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <div className="aspect-[4/3] animate-pulse rounded-3xl bg-line/50" />
              <div className="aspect-[4/3] animate-pulse rounded-3xl bg-line/50" />
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-6xl px-4 pt-10 sm:px-6 lg:pt-12">
        <div className="h-3 w-24 animate-pulse rounded-full bg-line/70" />
        <div className="mt-4 h-9 w-72 animate-pulse rounded-xl bg-line/70" />
        <div className="mt-8 h-12 w-full animate-pulse rounded-full bg-line/50" />
        <div className="mt-4 flex gap-2">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="h-11 w-24 animate-pulse rounded-full bg-line/60" />
          ))}
        </div>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 9 }, (_, index) => (
            <div key={index} className="overflow-hidden rounded-3xl border border-line bg-surface">
              <div className="aspect-[4/3] animate-pulse bg-line/50" />
              <div className="p-5">
                <div className="h-5 w-40 animate-pulse rounded-lg bg-line/70" />
                <div className="mt-3 h-3 w-24 animate-pulse rounded-full bg-line/60" />
                <div className="mt-3 h-5 w-28 animate-pulse rounded-lg bg-line/70" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

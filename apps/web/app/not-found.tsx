import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-20 text-center sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">404</p>
      <h1 className="mt-4 font-display text-4xl font-medium tracking-tight sm:text-5xl">
        This page is not in the catalogue.
      </h1>
      <p className="mx-auto mt-4 max-w-md text-base leading-relaxed text-muted">
        The piece may have been unpublished, or the link may be mistyped. The seeded collection is
        three pieces, and every one of them is reachable from the catalogue.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/collections"
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
        >
          Browse the collection
        </Link>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface px-5 text-sm font-semibold text-ink transition-colors hover:border-bronze"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}

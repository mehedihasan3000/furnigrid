import Link from "next/link";

import type { CategoryTile } from "@/lib/catalogue";
import {
  COLLECTION_SORTS,
  collectionHref,
  hasActiveFilters,
  type CollectionQuery,
} from "@/lib/collection-query";

function SearchIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      className="size-3"
    >
      <path d="m6 6 12 12" />
      <path d="m18 6-12 12" />
    </svg>
  );
}

function FilterChip({ label, href }: { label: string; href: string }) {
  return (
    <Link
      href={href}
      aria-label={`Remove filter: ${label}`}
      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-xs font-medium text-ink transition-colors hover:border-bronze"
    >
      {label}
      <span className="grid size-5 place-items-center rounded-full bg-canvas text-muted">
        <CloseIcon />
      </span>
    </Link>
  );
}

/**
 * URL-driven filter bar: a GET search form (works without JavaScript), category
 * pills, sort links, and removable active-filter chips.
 */
export function CollectionToolbar({
  query,
  tiles,
  total,
  filtered,
  from,
  to,
}: {
  query: CollectionQuery;
  tiles: CategoryTile[];
  total: number;
  filtered: number;
  from: number;
  to: number;
}) {
  const categoryLabel = tiles.find((tile) => tile.key === query.category)?.label;
  const sortLabel = COLLECTION_SORTS.find((option) => option.key === query.sort)?.label;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <form
          action="/collections"
          method="get"
          role="search"
          className="flex w-full gap-2 sm:w-auto"
        >
          {query.category ? <input type="hidden" name="category" value={query.category} /> : null}
          {query.sort !== "featured" ? (
            <input type="hidden" name="sort" value={query.sort} />
          ) : null}
          <div className="relative min-w-0 flex-1 sm:w-72">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              name="q"
              defaultValue={query.q}
              placeholder="Search pieces, materials, categories..."
              aria-label="Search the collection"
              className="min-h-11 w-full rounded-full border border-line bg-surface pl-10 pr-4 text-sm text-ink outline-none placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            />
          </div>
          <button
            type="submit"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-ink px-4 text-xs font-semibold text-canvas transition-colors hover:bg-ink/90"
          >
            Search
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1 rounded-full border border-line bg-surface p-1">
          <span className="px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
            Sort
          </span>
          {COLLECTION_SORTS.map((option) => {
            const active = query.sort === option.key;
            return (
              <Link
                key={option.key}
                href={collectionHref(query, { sort: option.key })}
                aria-current={active ? "true" : undefined}
                title={option.label}
                className={`inline-flex min-h-11 items-center rounded-full px-3 text-xs font-medium transition-colors ${
                  active ? "bg-ink text-canvas" : "text-muted hover:bg-canvas hover:text-ink"
                }`}
              >
                {option.short}
              </Link>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={collectionHref(query, { category: undefined })}
          aria-current={!query.category ? "page" : undefined}
          className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm transition-colors ${
            !query.category
              ? "border-ink bg-ink text-canvas"
              : "border-line bg-surface text-muted hover:border-bronze hover:text-ink"
          }`}
        >
          All
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
              !query.category ? "bg-canvas/15 text-canvas" : "bg-canvas text-muted"
            }`}
          >
            {total}
          </span>
        </Link>
        {tiles.map((tile) => {
          const active = query.category === tile.key;
          return (
            <Link
              key={tile.key}
              href={collectionHref(query, { category: tile.key })}
              aria-current={active ? "page" : undefined}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm transition-colors ${
                active
                  ? "border-ink bg-ink text-canvas"
                  : "border-line bg-surface text-muted hover:border-bronze hover:text-ink"
              }`}
            >
              {tile.label}
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                  active ? "bg-canvas/15 text-canvas" : "bg-canvas text-muted"
                }`}
              >
                {tile.count}
              </span>
            </Link>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-xs text-muted" role="status">
          {filtered === 0 ? (
            "No pieces match this view"
          ) : (
            <>
              Showing{" "}
              <span className="font-semibold text-ink">
                {from}
                {to > from ? `-${to}` : ""}
              </span>{" "}
              of <span className="font-semibold text-ink">{filtered}</span>{" "}
              {filtered === 1 ? "piece" : "pieces"}
              {filtered !== total ? <> from {total} in the collection</> : null}
            </>
          )}
          {query.q ? (
            <>
              {" "}
              for <span className="font-semibold text-ink">&ldquo;{query.q}&rdquo;</span>
            </>
          ) : null}
        </p>

        {hasActiveFilters(query) ? (
          <div className="flex flex-wrap items-center gap-2">
            {query.category && categoryLabel ? (
              <FilterChip
                label={categoryLabel}
                href={collectionHref(query, { category: undefined })}
              />
            ) : null}
            {query.q ? (
              <FilterChip label={`“${query.q}”`} href={collectionHref(query, { q: undefined })} />
            ) : null}
            {query.sort !== "featured" && sortLabel ? (
              <FilterChip label={sortLabel} href={collectionHref(query, { sort: "featured" })} />
            ) : null}
            <Link
              href="/collections"
              className="inline-flex min-h-11 items-center px-2 text-xs font-semibold text-terracotta-dark underline decoration-terracotta/40 underline-offset-4 hover:decoration-terracotta"
            >
              Clear all
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}

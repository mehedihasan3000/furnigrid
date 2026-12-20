import Link from "next/link";

import { collectionHref, type CollectionQuery } from "@/lib/collection-query";

function Chevron({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      {direction === "left" ? <path d="m15 5-7 7 7 7" /> : <path d="m9 5 7 7-7 7" />}
    </svg>
  );
}

/** Compact page window: first, last, and the neighbourhood of the current page. */
function pageWindow(current: number, total: number): (number | "gap")[] {
  const items: (number | "gap")[] = [];
  for (let page = 1; page <= total; page += 1) {
    if (page === 1 || page === total || Math.abs(page - current) <= 1) {
      items.push(page);
    } else if (items.at(-1) !== "gap") {
      items.push("gap");
    }
  }
  return items;
}

/**
 * Server-rendered pagination: every link is a normal href that preserves the
 * active search, category, and sort, so paging works without JavaScript.
 */
export function CollectionPagination({
  query,
  page,
  totalPages,
}: {
  query: CollectionQuery;
  page: number;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;

  const previous = page > 1 ? page - 1 : null;
  const next = page < totalPages ? page + 1 : null;

  return (
    <nav
      aria-label="Collection pages"
      className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6"
    >
      <p className="text-xs text-muted">
        Page <span className="font-semibold text-ink">{page}</span> of {totalPages}
      </p>

      <ul className="flex flex-wrap items-center gap-1">
        <li>
          {previous ? (
            <Link
              href={collectionHref(query, { page: previous })}
              rel="prev"
              aria-label="Previous page"
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-bronze"
            >
              <Chevron direction="left" />
              <span className="hidden sm:inline">Previous</span>
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full border border-line/60 px-3 text-xs font-semibold text-muted/60"
            >
              <Chevron direction="left" />
              <span className="hidden sm:inline">Previous</span>
            </span>
          )}
        </li>

        {pageWindow(page, totalPages).map((item, index) =>
          item === "gap" ? (
            <li key={`gap-${index}`} aria-hidden className="px-1 text-xs text-muted">
              &hellip;
            </li>
          ) : (
            <li key={item}>
              <Link
                href={collectionHref(query, { page: item })}
                aria-current={item === page ? "page" : undefined}
                aria-label={`Page ${item}`}
                className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border text-xs font-semibold transition-colors ${
                  item === page
                    ? "border-ink bg-ink text-canvas"
                    : "border-line bg-surface text-muted hover:border-bronze hover:text-ink"
                }`}
              >
                {item}
              </Link>
            </li>
          ),
        )}

        <li>
          {next ? (
            <Link
              href={collectionHref(query, { page: next })}
              rel="next"
              aria-label="Next page"
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-bronze"
            >
              <span className="hidden sm:inline">Next</span>
              <Chevron direction="right" />
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full border border-line/60 px-3 text-xs font-semibold text-muted/60"
            >
              <span className="hidden sm:inline">Next</span>
              <Chevron direction="right" />
            </span>
          )}
        </li>
      </ul>
    </nav>
  );
}

import type { Metadata } from "next";
import Link from "next/link";

import { ProductCard } from "@/components/product-card";
import { RefreshButton } from "@/components/refresh-button";
import { categoryLabel, categoryTiles, fetchCatalogue } from "@/lib/catalogue";

export const metadata: Metadata = {
  title: "Collections",
  description:
    "Every published FurniGrid piece, with a whole-rupee PKR starting estimate. Seeded demo catalogue for Pakistan.",
};

export const dynamic = "force-dynamic";

type CollectionsPageProps = {
  searchParams: Promise<{ category?: string | string[] }>;
};

export default async function CollectionsPage({ searchParams }: CollectionsPageProps) {
  const params = await searchParams;
  const raw = Array.isArray(params.category) ? params.category[0] : params.category;
  const requested = raw?.trim().toLowerCase() || undefined;

  const catalogue = await fetchCatalogue({ limit: 100 });

  if (!catalogue.ok) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
          Collections
        </p>
        <h1 className="mt-3 font-display text-4xl font-medium tracking-tight">
          The catalogue is not loading.
        </h1>
        <div role="status" className="mt-8 rounded-2xl border border-line bg-surface p-6">
          <p className="text-sm text-muted">
            {catalogue.message}
            {catalogue.requestId ? (
              <>
                {" "}
                Reference <code className="font-mono text-xs">{catalogue.requestId}</code>.
              </>
            ) : null}
          </p>
          <RefreshButton label="Reload the catalogue" />
        </div>
      </div>
    );
  }

  const { products } = catalogue;
  const tiles = categoryTiles(products);
  const filtered = requested
    ? products.filter((product) => product.category === requested)
    : products;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-16">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
        Collections
      </p>
      <h1 className="mt-3 max-w-3xl font-display text-4xl font-medium leading-tight tracking-tight sm:text-5xl">
        Pieces you can price before you commit.
      </h1>
      <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted">
        Everything here is seeded demo content read from PostgreSQL. Prices are starting estimates
        in PKR; the configured total comes from the server, never from the browser.
      </p>

      <nav aria-label="Filter by category" className="mt-8 flex flex-wrap gap-2">
        <CategoryTab href="/collections" active={!requested} label="All" count={products.length} />
        {tiles.map((tile) => (
          <CategoryTab
            key={tile.key}
            href={`/collections?category=${tile.key}`}
            active={requested === tile.key}
            label={tile.label}
            count={tile.count}
          />
        ))}
      </nav>

      <div className="mt-10 flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
        <h2 className="font-display text-2xl font-medium tracking-tight sm:text-3xl">
          {requested ? categoryLabel(requested) : "All pieces"}
        </h2>
        <p className="text-sm text-muted">
          {filtered.length} {filtered.length === 1 ? "piece" : "pieces"}
          <span className="hidden text-xs uppercase tracking-[0.14em] text-muted sm:inline">
            {" "}
            &middot; PKR, whole rupees
          </span>
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-line bg-surface p-8 text-center">
          <h2 className="font-display text-2xl font-medium">No published pieces here yet.</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Only categories with a published piece appear in the filters. Clear the filter to see
            the full seeded catalogue.
          </p>
          <Link
            href="/collections"
            className="mt-5 inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-4 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
          >
            Show all pieces
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((product, index) => (
            <ProductCard key={product.id} product={product} index={index} />
          ))}
        </div>
      )}

      <p className="mt-10 max-w-2xl text-xs leading-relaxed text-muted">
        Every card opens the piece itself: images, the real option prices, and the starting
        estimate. The 3D studio, saved designs, and quote requests are live - and nothing is charged
        at any point.
      </p>
    </div>
  );
}

function CategoryTab({
  href,
  label,
  count,
  active,
}: {
  href: string;
  label: string;
  count: number;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm transition-colors ${
        active
          ? "border-ink bg-ink text-canvas"
          : "border-line bg-surface text-muted hover:border-bronze hover:text-ink"
      }`}
    >
      {label}
      <span
        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
          active ? "bg-canvas/15 text-canvas" : "bg-canvas text-muted"
        }`}
      >
        {count}
      </span>
    </Link>
  );
}

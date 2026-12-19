import type { Metadata } from "next";
import Link from "next/link";

import { CollectionHero } from "@/components/collections/collection-hero";
import { CollectionPagination } from "@/components/collections/collection-pagination";
import { CollectionToolbar } from "@/components/collections/collection-toolbar";
import { ProductCard } from "@/components/product-card";
import { RefreshButton } from "@/components/refresh-button";
import { categoryTiles, fetchCatalogue } from "@/lib/catalogue";
import {
  applyCollectionQuery,
  paginateCollection,
  parseCollectionQuery,
} from "@/lib/collection-query";

export const metadata: Metadata = {
  title: "Collections",
  description:
    "Browse every published FurniGrid piece with its real PKR starting estimate. Filter by collection, search the catalogue, and open any piece to configure it in 3D and request a quote.",
};

export const dynamic = "force-dynamic";

type CollectionsPageProps = {
  searchParams: Promise<{
    category?: string | string[];
    q?: string | string[];
    sort?: string | string[];
    page?: string | string[];
  }>;
};

const workflow = [
  {
    title: "Choose a piece",
    body: "Every card shows the server's real starting estimate in PKR - no browser-side arithmetic.",
  },
  {
    title: "Make it yours",
    body: "Open the studio to change finish, hardware, storage, and dimensions on the seeded 3D model.",
  },
  {
    title: "Request a quote",
    body: "Send the exact configuration. The studio replies with availability and final pricing.",
  },
] as const;

export default async function CollectionsPage({ searchParams }: CollectionsPageProps) {
  const params = await searchParams;
  const query = parseCollectionQuery(params);
  const catalogue = await fetchCatalogue({ limit: 100 });

  if (!catalogue.ok) {
    return (
      <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
          Collections
        </p>
        <h1 className="mt-3 max-w-2xl font-display text-4xl font-medium leading-tight tracking-tight sm:text-5xl">
          The collection is taking a moment.
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted">
          The catalogue could not be read right now. This is the API being unavailable or waking up
          - not an empty collection.
        </p>
        <div role="status" className="mt-8 max-w-xl rounded-2xl border border-line bg-surface p-6">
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
  const filtered = applyCollectionQuery(products, query);
  const pagination = paginateCollection(filtered, query.page);
  const studioProduct =
    products.find((product) => product.slug === "executive-desk") ?? products[0];

  return (
    <div className="pb-16">
      <CollectionHero products={products} tiles={tiles} />

      <section
        id="pieces"
        className="mx-auto w-full max-w-6xl scroll-mt-24 px-4 pt-10 sm:px-6 lg:pt-12"
        aria-labelledby="pieces-heading"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
              Browse
            </p>
            <h2
              id="pieces-heading"
              className="mt-3 font-display text-3xl font-medium tracking-tight sm:text-4xl"
            >
              The published collection
            </h2>
          </div>
          <p className="max-w-sm text-xs leading-relaxed text-muted">
            Every piece below is read from PostgreSQL. Prices are starting estimates in PKR; the
            configured total comes from the server.
          </p>
        </div>

        <div className="mt-7">
          <CollectionToolbar
            query={query}
            tiles={tiles}
            total={products.length}
            filtered={filtered.length}
            from={pagination.from}
            to={pagination.to}
          />
        </div>

        {filtered.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-dashed border-line bg-surface/60 px-6 py-12 text-center">
            <p className="font-display text-2xl font-medium tracking-tight text-ink">
              No pieces match that view.
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
              Try a shorter search, another collection, or clear the filters to see the whole
              published catalogue.
            </p>
            <Link
              href="/collections"
              className="mt-5 inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
            >
              Show all pieces
            </Link>
          </div>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {pagination.items.map((product, index) => (
              <ProductCard key={product.id} product={product} index={index} />
            ))}
          </div>
        )}

        <CollectionPagination
          query={query}
          page={pagination.page}
          totalPages={pagination.totalPages}
        />
      </section>

      <section className="mt-16 border-y border-line/80 bg-surface/70">
        <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 lg:py-14">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
                The workflow
              </p>
              <h2 className="mt-3 max-w-xl font-display text-3xl font-medium tracking-tight sm:text-4xl">
                From browsing to a quote.
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-muted">
              FurniGrid is quote-first: configure what you want, then let the studio confirm
              availability and the final price.
            </p>
          </div>

          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {workflow.map((step, index) => (
              <li
                key={step.title}
                className="motion-card rounded-2xl border border-line bg-surface p-5"
                style={{ animationDelay: `${index * 40}ms` }}
              >
                <span className="font-display text-3xl text-bronze">0{index + 1}</span>
                <h3 className="mt-3 text-base font-semibold text-ink">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-16">
        <div className="grid overflow-hidden rounded-[32px] border border-line bg-surface lg:grid-cols-[1.05fr_0.95fr]">
          <div className="p-7 sm:p-10 lg:p-12">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
              Go deeper
            </p>
            <h2 className="mt-4 max-w-md font-display text-3xl font-medium leading-tight tracking-tight sm:text-4xl">
              Change the finish. Keep the price honest.
            </h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
              The Executive Desk studio runs the same seeded 3D model you see here. Adjust the
              options, watch the model and PKR estimate update, and save the configuration when it
              is right.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/products/executive-desk#preview"
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
              >
                Open the 3D studio
              </Link>
              <Link
                href="/products/executive-desk"
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-canvas px-5 text-sm font-semibold text-ink transition-colors hover:border-bronze"
              >
                See the Executive Desk
              </Link>
            </div>
          </div>

          <div className="relative min-h-64 bg-canvas lg:min-h-full">
            {studioProduct?.imageUrl ? (
              <img
                src={studioProduct.imageUrl}
                alt={studioProduct.name}
                loading="lazy"
                decoding="async"
                width={1280}
                height={960}
                className="absolute inset-0 size-full object-contain p-4 sm:p-6"
              />
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}

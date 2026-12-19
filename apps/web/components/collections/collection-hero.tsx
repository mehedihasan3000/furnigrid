import { formatPkr, type ProductSummary } from "@furnigrid/contracts";
import Link from "next/link";

import type { CategoryTile } from "@/lib/catalogue";

/**
 * Editorial hero for the collections index. It uses only real catalogue data:
 * the product count, the derived collections, and each piece's starting price.
 */
export function CollectionHero({
  products,
  tiles,
}: {
  products: ProductSummary[];
  tiles: CategoryTile[];
}) {
  const [lead, ...rest] = products;
  const leadPrice = lead ? formatPkr(lead.basePrice.amountMinor) : null;

  return (
    <section className="relative overflow-hidden border-b border-line/70 bg-surface/40">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -top-28 size-80 rounded-full bg-terracotta/10 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-24 left-1/3 size-72 rounded-full bg-bronze/10 blur-3xl"
      />

      <div className="relative mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[0.98fr_1.02fr] lg:gap-14 lg:py-16">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-terracotta-dark">
            The FurniGrid collection
          </p>
          <h1 className="mt-4 max-w-xl font-display text-[clamp(2.2rem,4vw,3.3rem)] font-medium leading-[1.06] tracking-tight text-ink">
            Every piece, ready to be made yours.
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-muted sm:text-base">
            Browse the published collection with real PKR starting estimates. Open any piece to
            change its finish, hardware, and storage in the studio - then send the exact
            configuration for a quote.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="#pieces"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
            >
              Browse all pieces
            </Link>
            <Link
              href="/products/executive-desk#preview"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface px-5 text-sm font-semibold text-ink transition-colors hover:border-bronze"
            >
              Open the 3D studio
            </Link>
          </div>

          <dl className="mt-9 grid max-w-lg grid-cols-3 gap-4 border-t border-line pt-5">
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                Pieces
              </dt>
              <dd className="mt-1 font-display text-2xl font-medium tabular-nums text-ink">
                {products.length}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                Collections
              </dt>
              <dd className="mt-1 font-display text-2xl font-medium tabular-nums text-ink">
                {tiles.length}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                Pricing
              </dt>
              <dd className="mt-1 font-display text-2xl font-medium text-ink">PKR</dd>
            </div>
          </dl>
          <p className="mt-4 text-[11px] leading-relaxed text-muted">
            No cart, no checkout. The workflow ends with a quote request you can follow from your
            account.
          </p>
        </div>

        {lead ? (
          <div className="relative">
            <div
              aria-hidden
              className="absolute inset-x-8 bottom-6 h-40 rounded-[50%] bg-bronze/10 blur-2xl"
            />
            <div className="relative space-y-3 sm:space-y-4">
              <Link
                href={`/products/${lead.slug}`}
                className="group relative block overflow-hidden rounded-[28px] bg-canvas shadow-[0_1px_2px_rgba(28,26,23,0.05),0_24px_60px_rgba(28,26,23,0.08)]"
              >
                {lead.imageUrl ? (
                  <img
                    src={lead.imageUrl}
                    alt=""
                    width={1280}
                    height={960}
                    loading="eager"
                    fetchPriority="high"
                    decoding="async"
                    className="aspect-[4/3] w-full object-cover transition-transform duration-700 group-hover:scale-[1.03] motion-reduce:transform-none"
                  />
                ) : null}
                <span className="absolute bottom-4 left-4 rounded-full border border-line/70 bg-canvas/95 px-4 py-2 text-xs font-semibold text-ink shadow-sm backdrop-blur">
                  {lead.name}
                  {leadPrice ? <span className="text-muted"> · from {leadPrice}</span> : null}
                </span>
              </Link>

              {rest.length > 0 ? (
                <div className="grid grid-cols-2 gap-3 sm:gap-4">
                  {rest.slice(0, 2).map((product) => (
                    <Link
                      key={product.id}
                      href={`/products/${product.slug}`}
                      className="group relative overflow-hidden rounded-3xl bg-canvas shadow-[0_1px_2px_rgba(28,26,23,0.04),0_14px_34px_rgba(28,26,23,0.06)]"
                    >
                      {product.imageUrl ? (
                        <img
                          src={product.imageUrl}
                          alt=""
                          width={1280}
                          height={960}
                          loading="lazy"
                          decoding="async"
                          className="aspect-[4/3] w-full object-cover transition-transform duration-700 group-hover:scale-[1.04] motion-reduce:transform-none"
                        />
                      ) : null}
                      <span className="absolute inset-x-3 bottom-3 truncate rounded-full bg-canvas/95 px-3 py-1.5 text-[11px] font-semibold text-ink shadow-sm">
                        {product.name}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

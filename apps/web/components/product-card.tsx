import { formatPkr, type ProductSummary } from "@furnigrid/contracts";
import Link from "next/link";

import { categoryLabel } from "@/lib/catalogue";

/** Shared product card: warm stage, real starting estimate, no invented claims. */
export function ProductCard({ product, index = 0 }: { product: ProductSummary; index?: number }) {
  return (
    <Link
      href={`/products/${product.slug}`}
      data-product-card={product.slug}
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
      className="motion-card motion-hover-lift group relative flex flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_1px_2px_rgba(28,26,23,0.05),0_12px_32px_rgba(28,26,23,0.06)] hover:border-bronze/60 hover:shadow-[0_1px_2px_rgba(28,26,23,0.06),0_24px_54px_rgba(28,26,23,0.12)]"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-canvas">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            decoding="async"
            width={1280}
            height={960}
            className="size-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] motion-reduce:transform-none"
          />
        ) : (
          <div className="flex size-full items-center justify-center px-6 text-center text-sm text-muted">
            Image coming soon
          </div>
        )}

        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-linear-to-t from-ink/30 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 motion-reduce:opacity-100"
        />
        <span className="absolute left-4 top-4 rounded-full border border-line/70 bg-canvas/90 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink backdrop-blur">
          {categoryLabel(product.category)}
        </span>
        <span className="pointer-events-none absolute bottom-4 right-4 inline-flex translate-y-1 items-center gap-1.5 rounded-full bg-canvas/95 px-3.5 py-2 text-[11px] font-semibold text-ink opacity-0 shadow-sm transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:transition-none">
          View the piece
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-3.5"
          >
            <path d="M5 12h14" />
            <path d="m13 6 6 6-6 6" />
          </svg>
        </span>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="font-display text-xl font-medium tracking-tight text-ink">{product.name}</h3>
        <p className="mt-1 text-xs text-muted">Starting estimate</p>
        <p className="mt-1.5 text-lg font-semibold tabular-nums text-ink">
          {formatPkr(product.basePrice.amountMinor)}
        </p>

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3">
          <span className="text-[11px] text-muted">Starting price in PKR</span>
          <span className="text-xs font-semibold text-terracotta-dark">View piece</span>
        </div>
      </div>
    </Link>
  );
}

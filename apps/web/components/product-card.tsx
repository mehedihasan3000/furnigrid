import { formatPkr, type ProductSummary } from "@furnigrid/contracts";
import Link from "next/link";

import { categoryLabel } from "@/lib/catalogue";

export function ProductCard({ product, index = 0 }: { product: ProductSummary; index?: number }) {
  return (
    <Link
      href={`/products/${product.slug}`}
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
      className="motion-card motion-hover-lift group block overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_1px_2px_rgba(28,26,23,0.05),0_12px_32px_rgba(28,26,23,0.06)] hover:border-bronze/70 hover:shadow-[0_1px_2px_rgba(28,26,23,0.06),0_18px_44px_rgba(28,26,23,0.1)]"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-line/40">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            decoding="async"
            width={1600}
            height={1200}
            className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transform-none"
          />
        ) : (
          <div className="flex size-full items-center justify-center px-6 text-center text-sm text-muted">
            Image coming soon
          </div>
        )}
      </div>

      <div className="p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-terracotta-dark">
          {categoryLabel(product.category)}
        </p>
        <h3 className="mt-2 text-lg font-semibold tracking-tight text-ink">{product.name}</h3>
        <p className="mt-1.5 text-sm text-muted">
          From{" "}
          <span className="font-semibold text-ink">{formatPkr(product.basePrice.amountMinor)}</span>
        </p>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Starting estimate in PKR. The configured total is calculated by the server.
        </p>
        <p className="mt-3 text-xs font-semibold text-ink underline decoration-line decoration-2 underline-offset-4 group-hover:decoration-terracotta">
          View the piece
        </p>
      </div>
    </Link>
  );
}

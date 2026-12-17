"use client";

import { formatPkr } from "@furnigrid/contracts";

import { formatAdjustment } from "@/lib/price";
import { useStudioStore } from "@/lib/studio-store";

/**
 * PKR breakdown of the server estimate. Every number here comes from the
 * estimate response - the browser never sums prices itself - so the UI total is
 * exactly the server total.
 */
export function PriceSummary() {
  const estimate = useStudioStore((state) => state.estimate);
  const status = useStudioStore((state) => state.status);
  const pending = status === "checking";

  const emptyMessage = pending
    ? "Checking the price with the server..."
    : status === "invalid"
      ? "This combination has no estimate. Adjust the options to continue."
      : status === "unavailable"
        ? "The server estimate is unavailable right now."
        : "Pick the options to see a live estimate.";

  return (
    <section
      aria-labelledby="price-summary-heading"
      className="mt-5 rounded-2xl border border-line bg-canvas/60 p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3
          id="price-summary-heading"
          className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted"
        >
          Estimated price
        </h3>
        <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
          Estimate
        </span>
      </div>

      {estimate ? (
        <dl
          className={`mt-3 space-y-1.5 text-xs transition-opacity ${
            pending ? "opacity-50" : "opacity-100"
          }`}
        >
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-muted">Base price</dt>
            <dd className="tabular-nums text-ink">{formatPkr(estimate.basePriceMinor)}</dd>
          </div>
          {estimate.adjustments.map((adjustment, index) => (
            <div
              key={`${adjustment.label}-${adjustment.amountMinor}-${index}`}
              className="flex items-baseline justify-between gap-4"
            >
              <dt className="text-muted">{adjustment.label}</dt>
              <dd className="tabular-nums text-ink">{formatAdjustment(adjustment.amountMinor)}</dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between gap-4 border-t border-line pt-2">
            <dt className="text-sm font-semibold text-ink">Total</dt>
            <dd aria-live="polite" className="text-lg font-semibold tabular-nums text-ink">
              {formatPkr(estimate.totalMinor)}
            </dd>
          </div>
        </dl>
      ) : (
        <p role="status" className="mt-3 text-xs leading-relaxed text-muted">
          {emptyMessage}
        </p>
      )}

      <p className="mt-3 text-[11px] leading-relaxed text-muted">
        {pending
          ? "Updating the estimate..."
          : estimate
            ? `Calculated by the server, rule v${estimate.priceRuleVersion}. Final pricing is confirmed through the quote process.`
            : "Final pricing is confirmed through the quote process."}
      </p>
    </section>
  );
}

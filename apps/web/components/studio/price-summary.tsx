"use client";

import { formatPkr } from "@furnigrid/contracts";
import Link from "next/link";
import { useState } from "react";

import { formatAdjustment } from "@/lib/price";
import { useStudioStore } from "@/lib/studio-store";

import { QuoteRequest } from "./quote-request";

type SaveState =
  | { phase: "idle" }
  | { phase: "saved"; designId: string }
  | { phase: "error"; message: string; needsSignIn?: boolean };

/**
 * PKR breakdown of the server estimate. Every number here comes from the
 * estimate response - the browser never sums prices itself - so the UI total is
 * exactly the server total. The save form freezes the valid configuration as an
 * immutable snapshot in the customer's account.
 */
export function PriceSummary() {
  const estimate = useStudioStore((state) => state.estimate);
  const status = useStudioStore((state) => state.status);
  const saveDesign = useStudioStore((state) => state.saveDesign);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>({ phase: "idle" });
  const pending = status === "checking";
  const canSave = status === "valid" && Boolean(estimate);

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || saving) return;
    setSaving(true);
    setSaveState({ phase: "idle" });
    const result = await saveDesign(name.trim() || undefined);
    setSaving(false);
    if (result.ok) setSaveState({ phase: "saved", designId: result.designId });
    else setSaveState({ phase: "error", message: result.message, needsSignIn: result.needsSignIn });
  }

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
      data-price-status={status}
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
            <dd
              aria-live="polite"
              data-price-total={estimate.totalMinor}
              className="text-lg font-semibold tabular-nums text-ink"
            >
              <span key={estimate.totalMinor} className="motion-price inline-block">
                {formatPkr(estimate.totalMinor)}
              </span>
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

      <form onSubmit={handleSave} className="mt-3 flex flex-wrap gap-2">
        <label htmlFor="design-name" className="sr-only">
          Design name
        </label>
        <input
          id="design-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={120}
          placeholder="Design name (optional)"
          className="min-h-11 min-w-0 flex-1 rounded-full border border-line bg-surface px-4 text-xs text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        />
        <button
          type="submit"
          disabled={!canSave || saving}
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-ink px-4 text-xs font-semibold text-canvas transition-colors hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save design"}
        </button>
      </form>

      {saveState.phase === "saved" ? (
        <p role="status" className="mt-2 text-[11px] text-success">
          Saved.{" "}
          <Link href="/account/designs" className="inline-flex min-h-11 items-center underline">
            Open your designs
          </Link>
          .
        </p>
      ) : null}
      {saveState.phase === "error" ? (
        <p role="alert" className="mt-2 text-[11px] text-danger">
          {saveState.message}{" "}
          {saveState.needsSignIn ? (
            <Link href="/login" className="inline-flex min-h-11 items-center underline">
              Sign in
            </Link>
          ) : null}
        </p>
      ) : null}

      <QuoteRequest />
    </section>
  );
}

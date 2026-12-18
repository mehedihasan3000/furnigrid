"use client";

import { formatPkr, type QuoteDetail } from "@furnigrid/contracts";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { apiFetch } from "@/lib/api";
import { formatAdjustment } from "@/lib/price";
import { quoteStatusLabel, quoteStatusTone } from "@/lib/quote";

type State =
  | { phase: "loading" }
  | { phase: "anonymous" }
  | { phase: "missing" }
  | { phase: "ready"; quote: QuoteDetail }
  | { phase: "error"; message: string };

const dateFormatter = new Intl.DateTimeFormat("en-PK", {
  dateStyle: "medium",
  timeStyle: "short",
});

/** One quote request: reference, status, contact copy, frozen estimate and history. */
export function QuoteDetailPanel({ quoteId }: { quoteId: string }) {
  const [state, setState] = useState<State>({ phase: "loading" });

  const load = useCallback(async () => {
    setState({ phase: "loading" });
    const result = await apiFetch<QuoteDetail>(`/api/v1/me/quotes/${quoteId}`);
    if (result.ok) {
      setState({ phase: "ready", quote: result.data });
      return;
    }
    if (result.status === 401) {
      setState({ phase: "anonymous" });
      return;
    }
    if (result.status === 404) {
      setState({ phase: "missing" });
      return;
    }
    setState({ phase: "error", message: result.message });
  }, [quoteId]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb" className="text-xs text-muted">
        <Link
          href="/account"
          className="inline-flex min-h-11 items-center transition-colors hover:text-ink"
        >
          Account
        </Link>{" "}
        /{" "}
        <Link
          href="/account/quotes"
          className="inline-flex min-h-11 items-center transition-colors hover:text-ink"
        >
          Quote requests
        </Link>{" "}
        / {state.phase === "ready" ? state.quote.reference : "Request"}
      </nav>

      {state.phase === "loading" ? (
        <p
          role="status"
          className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted"
        >
          Loading the quote request...
        </p>
      ) : null}

      {state.phase === "anonymous" ? (
        <div className="rounded-2xl border border-line bg-surface p-6">
          <p className="text-sm text-ink">Sign in to view this quote request.</p>
          <Link
            href="/login"
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
          >
            Sign in
          </Link>
        </div>
      ) : null}

      {state.phase === "missing" ? (
        <div className="rounded-2xl border border-line bg-surface p-6">
          <p className="text-sm text-ink">
            That quote request does not exist, or it belongs to someone else.
          </p>
          <Link
            href="/account/quotes"
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-sm font-semibold text-ink transition-colors hover:border-bronze"
          >
            Back to your quote requests
          </Link>
        </div>
      ) : null}

      {state.phase === "error" ? (
        <div className="rounded-2xl border border-line bg-surface p-6">
          <p role="alert" className="text-sm text-danger">
            {state.message}
          </p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-sm font-semibold text-ink transition-colors hover:border-bronze"
          >
            Try again
          </button>
        </div>
      ) : null}

      {state.phase === "ready" ? <QuoteView quote={state.quote} /> : null}
    </div>
  );
}

function QuoteView({ quote }: { quote: QuoteDetail }) {
  return (
    <>
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
          Quote request
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="font-display text-4xl font-medium tracking-tight">{quote.reference}</h1>
          <span
            className={`rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] ${quoteStatusTone(quote.status)}`}
          >
            {quoteStatusLabel(quote.status)}
          </span>
        </div>
        <p className="mt-2 text-sm text-muted">
          {quote.productName} · submitted {dateFormatter.format(new Date(quote.createdAt))}
        </p>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface p-6">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
            Contact for this request
          </h2>
          <dl className="mt-3 space-y-1.5 text-sm">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Name</dt>
              <dd className="text-right text-ink">{quote.contact.fullName}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Phone</dt>
              <dd className="text-right tabular-nums text-ink">{quote.contact.phone}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">City</dt>
              <dd className="text-right text-ink">{quote.contact.city}</dd>
            </div>
            {quote.contact.email ? (
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted">Email</dt>
                <dd className="break-all text-right text-ink">{quote.contact.email}</dd>
              </div>
            ) : null}
          </dl>
          {quote.notes ? (
            <>
              <h2 className="mt-5 border-t border-line pt-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                Your notes
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink">
                {quote.notes}
              </p>
            </>
          ) : null}
        </div>

        <div className="rounded-2xl border border-line bg-surface p-6">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
            Estimate captured with the request
          </h2>
          <dl className="mt-3 space-y-1.5 text-sm">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-muted">Base price</dt>
              <dd className="tabular-nums text-ink">{formatPkr(quote.price.basePriceMinor)}</dd>
            </div>
            {quote.price.adjustments.map((adjustment, index) => (
              <div
                key={`${adjustment.label}-${index}`}
                className="flex items-baseline justify-between gap-4"
              >
                <dt className="text-muted">{adjustment.label}</dt>
                <dd className="tabular-nums text-ink">
                  {formatAdjustment(adjustment.amountMinor)}
                </dd>
              </div>
            ))}
            <div className="flex items-baseline justify-between gap-4 border-t border-line pt-2">
              <dt className="font-semibold text-ink">Total</dt>
              <dd className="text-lg font-semibold tabular-nums text-ink">
                {formatPkr(quote.price.totalMinor)}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-[11px] leading-relaxed text-muted">
            Captured with pricing rule v{quote.price.priceRuleVersion}. Final pricing is confirmed
            through the quote process.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
          Status history
        </h2>
        {quote.statusHistory.length > 0 ? (
          <ol className="mt-4 space-y-4">
            {quote.statusHistory.map((event, index) => (
              <li key={`${event.toStatus}-${event.createdAt}-${index}`} className="flex gap-3">
                <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-bronze" />
                <div>
                  <p className="flex flex-wrap items-center gap-2 text-sm text-ink">
                    {event.fromStatus ? (
                      <>
                        <span className="text-muted">{quoteStatusLabel(event.fromStatus)}</span>
                        <span aria-hidden className="text-muted">
                          →
                        </span>
                      </>
                    ) : null}
                    <span className="font-medium">{quoteStatusLabel(event.toStatus)}</span>
                  </p>
                  {event.note ? (
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">{event.note}</p>
                  ) : null}
                  <p className="mt-0.5 text-[11px] text-muted">
                    {dateFormatter.format(new Date(event.createdAt))}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-3 text-sm text-muted">No status changes have been recorded yet.</p>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/account/quotes"
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface px-5 text-sm font-semibold text-ink transition-colors hover:border-bronze"
        >
          All quote requests
        </Link>
        <Link
          href="/products/executive-desk#preview"
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
        >
          Back to the studio
        </Link>
      </div>
    </>
  );
}

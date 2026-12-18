"use client";

import {
  QUOTE_TRANSITIONS,
  formatPkr,
  quoteStatusSchema,
  type AdminQuoteDetail,
  type AdminQuoteListResponse,
  type AdminQuoteSummary,
  type QuoteStatus,
} from "@furnigrid/contracts";
import { useCallback, useEffect, useId, useState } from "react";

import { apiFetch } from "@/lib/api";
import { formatAdjustment } from "@/lib/price";
import { quoteStatusLabel, quoteStatusTone } from "@/lib/quote";

type ListState =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | {
      phase: "ready";
      quotes: AdminQuoteSummary[];
      nextCursor: string | null;
      loadingMore: boolean;
      moreError: string | null;
    };

type DetailState =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; quote: AdminQuoteDetail };

const ALL_STATUSES: QuoteStatus[] = quoteStatusSchema.options;
const dateFormatter = new Intl.DateTimeFormat("en-PK", { dateStyle: "medium", timeStyle: "short" });

/** Admin quote queue with filtering, pagination, review, and guarded status moves. */
export function AdminQuotes({ onQuoteChanged }: { onQuoteChanged?: () => void }) {
  const uid = useId();
  const [filter, setFilter] = useState<QuoteStatus | "ALL">("ALL");
  const [listState, setListState] = useState<ListState>({ phase: "loading" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailState, setDetailState] = useState<DetailState>({ phase: "idle" });

  const loadFirstPage = useCallback(async () => {
    setListState({ phase: "loading" });
    const query = new URLSearchParams({ limit: "10" });
    if (filter !== "ALL") query.set("status", filter);
    const result = await apiFetch<AdminQuoteListResponse>(
      `/api/v1/admin/quotes?${query.toString()}`,
    );
    if (result.ok) {
      setListState({
        phase: "ready",
        quotes: result.data.data,
        nextCursor: result.data.nextCursor,
        loadingMore: false,
        moreError: null,
      });
      return;
    }
    setListState({ phase: "error", message: result.message });
  }, [filter]);

  useEffect(() => {
    void loadFirstPage();
  }, [loadFirstPage]);

  async function loadMore() {
    if (listState.phase !== "ready" || !listState.nextCursor) return;
    const cursor = listState.nextCursor;
    setListState({ ...listState, loadingMore: true, moreError: null });

    const query = new URLSearchParams({ limit: "10", cursor });
    if (filter !== "ALL") query.set("status", filter);
    const result = await apiFetch<AdminQuoteListResponse>(
      `/api/v1/admin/quotes?${query.toString()}`,
    );

    setListState((previous) => {
      if (previous.phase !== "ready" || previous.nextCursor !== cursor) return previous;
      if (result.ok) {
        return {
          phase: "ready",
          quotes: [...previous.quotes, ...result.data.data],
          nextCursor: result.data.nextCursor,
          loadingMore: false,
          moreError: null,
        };
      }
      return { ...previous, loadingMore: false, moreError: result.message };
    });
  }

  async function openQuote(quoteId: string) {
    setSelectedId(quoteId);
    setDetailState({ phase: "loading" });
    const result = await apiFetch<AdminQuoteDetail>(`/api/v1/admin/quotes/${quoteId}`);
    if (result.ok) {
      setDetailState({ phase: "ready", quote: result.data });
      return;
    }
    setDetailState({ phase: "error", message: result.message });
  }

  return (
    <section aria-labelledby="admin-quotes-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
            Quote requests
          </p>
          <h2
            id="admin-quotes-heading"
            className="mt-2 font-display text-3xl font-medium tracking-tight text-ink"
          >
            Review queue
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Inspect each customer&apos;s frozen configuration and estimate, then move the request
            along the permitted status transitions. Invalid moves are rejected with a conflict.
          </p>
        </div>

        <div className="min-w-48">
          <label
            htmlFor={`${uid}-filter`}
            className="block text-xs font-semibold uppercase tracking-[0.12em] text-muted"
          >
            Filter by status
          </label>
          <select
            id={`${uid}-filter`}
            value={filter}
            onChange={(event) =>
              setFilter(event.target.value === "ALL" ? "ALL" : (event.target.value as QuoteStatus))
            }
            className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-terracotta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            <option value="ALL">All statuses</option>
            {ALL_STATUSES.map((status) => (
              <option key={status} value={status}>
                {quoteStatusLabel(status)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-start">
        <div className="space-y-3">
          {listState.phase === "loading" ? (
            <p
              role="status"
              className="rounded-2xl border border-line bg-surface p-5 text-sm text-muted"
            >
              Loading quote requests...
            </p>
          ) : null}

          {listState.phase === "error" ? (
            <div className="rounded-2xl border border-line bg-surface p-5">
              <p role="alert" className="text-sm text-danger">
                {listState.message}
              </p>
              <button
                type="button"
                onClick={() => void loadFirstPage()}
                className="mt-3 inline-flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-xs font-semibold text-ink transition-colors hover:border-bronze"
              >
                Try again
              </button>
            </div>
          ) : null}

          {listState.phase === "ready" && listState.quotes.length === 0 ? (
            <p className="rounded-2xl border border-line bg-surface p-5 text-sm text-muted">
              No quote requests match this filter.
            </p>
          ) : null}

          {listState.phase === "ready" && listState.quotes.length > 0 ? (
            <ul className="space-y-2">
              {listState.quotes.map((quote) => {
                const selected = selectedId === quote.id;
                return (
                  <li key={quote.id}>
                    <button
                      type="button"
                      onClick={() => void openQuote(quote.id)}
                      aria-pressed={selected}
                      className={`w-full rounded-2xl border p-4 text-left transition-colors ${
                        selected
                          ? "border-terracotta bg-surface shadow-[0_1px_2px_rgba(28,26,23,0.05)]"
                          : "border-line bg-surface hover:border-bronze"
                      }`}
                    >
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold tracking-wide text-ink">
                          {quote.reference}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${quoteStatusTone(quote.status)}`}
                        >
                          {quoteStatusLabel(quote.status)}
                        </span>
                      </span>
                      <span className="mt-1 block text-xs text-muted">
                        {quote.customerName} · {quote.customerEmail}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted">
                        {quote.productName} · submitted{" "}
                        {dateFormatter.format(new Date(quote.createdAt))}
                      </span>
                      <span className="mt-2 flex items-center justify-between gap-3">
                        <span className="text-sm font-semibold tabular-nums text-ink">
                          {formatPkr(quote.totalMinor)}
                        </span>
                        <span className="text-xs font-semibold text-terracotta-dark">
                          {selected ? "Reviewing" : "Review →"}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}

          {listState.phase === "ready" && listState.nextCursor ? (
            <div className="space-y-2">
              <button
                type="button"
                disabled={listState.loadingMore}
                onClick={() => void loadMore()}
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:border-bronze disabled:opacity-60"
              >
                {listState.loadingMore ? "Loading..." : "Load more"}
              </button>
              {listState.moreError ? (
                <p role="alert" className="text-xs text-danger">
                  {listState.moreError}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div>
          {detailState.phase === "idle" ? (
            <p className="rounded-2xl border border-dashed border-line bg-surface p-6 text-sm text-muted">
              Select a quote request to review its contact details, frozen estimate, and status
              history.
            </p>
          ) : null}

          {detailState.phase === "loading" ? (
            <p
              role="status"
              className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted"
            >
              Loading the quote request...
            </p>
          ) : null}

          {detailState.phase === "error" ? (
            <div className="rounded-2xl border border-line bg-surface p-6">
              <p role="alert" className="text-sm text-danger">
                {detailState.message}
              </p>
            </div>
          ) : null}

          {detailState.phase === "ready" ? (
            <QuoteReview
              key={detailState.quote.id}
              quote={detailState.quote}
              onUpdated={(quote) => {
                setDetailState({ phase: "ready", quote });
                onQuoteChanged?.();
                void loadFirstPage();
              }}
            />
          ) : null}
        </div>
      </div>
    </section>
  );
}

function QuoteReview({
  quote,
  onUpdated,
}: {
  quote: AdminQuoteDetail;
  onUpdated: (quote: AdminQuoteDetail) => void;
}) {
  const uid = useId();
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<QuoteStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const allowed = QUOTE_TRANSITIONS[quote.status];

  async function moveStatus(next: QuoteStatus) {
    setError(null);
    setNotice(null);
    setPending(next);
    const result = await apiFetch<AdminQuoteDetail>(`/api/v1/admin/quotes/${quote.id}/status`, {
      method: "PATCH",
      body: JSON.stringify({
        status: next,
        ...(note.trim() ? { note: note.trim() } : {}),
      }),
    });
    setPending(null);

    if (!result.ok) {
      setError(result.message);
      return;
    }
    setNote("");
    setNotice(`Moved ${result.data.reference} to ${quoteStatusLabel(result.data.status)}.`);
    onUpdated(result.data);
  }

  return (
    <article className="space-y-4 rounded-2xl border border-line bg-surface p-5">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-mono text-lg font-semibold tracking-wide text-ink">
            {quote.reference}
          </h3>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${quoteStatusTone(quote.status)}`}
          >
            {quoteStatusLabel(quote.status)}
          </span>
        </div>
        <p className="mt-1 text-xs text-muted">
          {quote.customerName} · {quote.customerEmail}
        </p>
        <p className="mt-0.5 text-xs text-muted">
          {quote.productName} · submitted {dateFormatter.format(new Date(quote.createdAt))}
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-line bg-canvas/60 p-4">
          <h4 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
            Customer contact
          </h4>
          <dl className="mt-2 space-y-1.5 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-muted">Name</dt>
              <dd className="text-right text-ink">{quote.contact.fullName}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-muted">Phone</dt>
              <dd className="text-right tabular-nums text-ink">{quote.contact.phone}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-muted">City</dt>
              <dd className="text-right text-ink">{quote.contact.city}</dd>
            </div>
            {quote.contact.email ? (
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-muted">Email</dt>
                <dd className="break-all text-right text-ink">{quote.contact.email}</dd>
              </div>
            ) : null}
          </dl>
          {quote.notes ? (
            <>
              <h4 className="mt-4 border-t border-line pt-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                Customer notes
              </h4>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-ink">
                {quote.notes}
              </p>
            </>
          ) : null}
        </div>

        <div className="rounded-xl border border-line bg-canvas/60 p-4">
          <h4 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
            Frozen estimate
          </h4>
          <dl className="mt-2 space-y-1.5 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-muted">Base price</dt>
              <dd className="tabular-nums text-ink">{formatPkr(quote.price.basePriceMinor)}</dd>
            </div>
            {quote.price.adjustments.map((adjustment, index) => (
              <div
                key={`${adjustment.label}-${index}`}
                className="flex items-baseline justify-between gap-3"
              >
                <dt className="text-muted">{adjustment.label}</dt>
                <dd className="tabular-nums text-ink">
                  {formatAdjustment(adjustment.amountMinor)}
                </dd>
              </div>
            ))}
            <div className="flex items-baseline justify-between gap-3 border-t border-line pt-2">
              <dt className="font-semibold text-ink">Total</dt>
              <dd className="text-lg font-semibold tabular-nums text-ink">
                {formatPkr(quote.price.totalMinor)}
              </dd>
            </div>
          </dl>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Captured with pricing rule v{quote.price.priceRuleVersion} at submission. Later
            catalogue price changes do not rewrite this quote.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-line bg-canvas/60 p-4">
        <h4 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
          Update status
        </h4>
        {allowed.length > 0 ? (
          <form
            onSubmit={(event) => event.preventDefault()}
            className="mt-3 space-y-3"
            aria-label={`Move quote ${quote.reference}`}
          >
            <div>
              <label htmlFor={`${uid}-note`} className="block text-xs font-medium text-muted">
                Transition note (optional, shown in the customer&apos;s status history)
              </label>
              <textarea
                id={`${uid}-note`}
                rows={2}
                maxLength={500}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="e.g. Checking walnut stock with the workshop."
                className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:border-terracotta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {allowed.map((next) => (
                <button
                  key={next}
                  type="button"
                  disabled={pending !== null}
                  onClick={() => void moveStatus(next)}
                  className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-4 text-xs font-semibold text-white transition-colors hover:bg-terracotta-dark disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {pending === next ? "Moving..." : `Move to ${quoteStatusLabel(next)}`}
                </button>
              ))}
            </div>
          </form>
        ) : (
          <p className="mt-2 text-sm text-muted">
            This quote is closed. No further status changes are allowed.
          </p>
        )}

        {error ? (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger"
          >
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="mt-3 text-sm text-success">
            {notice}
          </p>
        ) : null}
      </div>

      <div className="rounded-xl border border-line bg-canvas/60 p-4">
        <h4 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
          Status history
        </h4>
        {quote.statusHistory.length > 0 ? (
          <ol className="mt-3 space-y-3">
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
          <p className="mt-2 text-sm text-muted">No status changes have been recorded yet.</p>
        )}
      </div>
    </article>
  );
}

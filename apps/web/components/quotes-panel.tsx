"use client";

import { formatPkr, type QuoteListResponse, type QuoteSummary } from "@furnigrid/contracts";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { apiFetch } from "@/lib/api";
import { quoteStatusLabel, quoteStatusTone } from "@/lib/quote";

type State =
  | { phase: "loading" }
  | { phase: "anonymous" }
  | { phase: "ready"; quotes: QuoteSummary[] }
  | { phase: "error"; message: string };

const dateFormatter = new Intl.DateTimeFormat("en-PK", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function QuotesPanel() {
  const [state, setState] = useState<State>({ phase: "loading" });

  const load = useCallback(async () => {
    setState({ phase: "loading" });
    const result = await apiFetch<QuoteListResponse>("/api/v1/me/quotes");
    if (result.ok) {
      setState({ phase: "ready", quotes: result.data.data });
      return;
    }
    if (result.status === 401) {
      setState({ phase: "anonymous" });
      return;
    }
    setState({ phase: "error", message: result.message });
  }, []);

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
        / Quote requests
      </nav>

      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
          Your requests
        </p>
        <h1 className="mt-3 font-display text-4xl font-medium tracking-tight">Quote requests.</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
          Each request keeps a public reference, the contact details you gave, and the frozen
          configuration and PKR estimate it was submitted with.
        </p>
      </div>

      {state.phase === "loading" ? (
        <p
          role="status"
          className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted"
        >
          Loading your quote requests...
        </p>
      ) : null}

      {state.phase === "anonymous" ? (
        <div className="rounded-2xl border border-line bg-surface p-6">
          <p className="text-sm text-ink">Sign in to see your quote requests.</p>
          <Link
            href="/login"
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
          >
            Sign in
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

      {state.phase === "ready" && state.quotes.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-6">
          <p className="text-sm text-ink">No quote requests yet.</p>
          <p className="mt-1 text-sm text-muted">
            Configure a piece in the studio and press “Request a quote”.
          </p>
          <Link
            href="/products/executive-desk#preview"
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
          >
            Open the studio
          </Link>
        </div>
      ) : null}

      {state.phase === "ready" && state.quotes.length > 0 ? (
        <ul className="space-y-3">
          {state.quotes.map((quote, index) => (
            <li
              key={quote.id}
              className="motion-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-5"
              style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
            >
              <div>
                <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
                  <span className="font-mono text-sm tracking-wide">{quote.reference}</span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${quoteStatusTone(quote.status)}`}
                  >
                    {quoteStatusLabel(quote.status)}
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted">
                  {quote.productName} · submitted {dateFormatter.format(new Date(quote.createdAt))}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-sm font-semibold tabular-nums text-ink">
                  {formatPkr(quote.totalMinor)}
                </span>
                <Link
                  href={`/account/quotes/${quote.id}`}
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-xs font-semibold text-ink transition-colors hover:border-bronze"
                >
                  View details
                </Link>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

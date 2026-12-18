"use client";

import type { AdminOverview } from "@furnigrid/contracts";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { AdminProducts } from "@/components/admin-products";
import { AdminQuotes } from "@/components/admin-quotes";
import { apiFetch } from "@/lib/api";

type State =
  | { phase: "loading" }
  | { phase: "anonymous" }
  | { phase: "forbidden" }
  | { phase: "ready"; overview: AdminOverview }
  | { phase: "error"; message: string };

const cards: { key: keyof AdminOverview; label: string }[] = [
  { key: "products", label: "Products" },
  { key: "publishedProducts", label: "Published" },
  { key: "designs", label: "Saved designs" },
  { key: "quoteRequests", label: "Quote requests" },
  { key: "openQuoteRequests", label: "Open quotes" },
  { key: "customers", label: "Customers" },
];

export function AdminPanel() {
  const [state, setState] = useState<State>({ phase: "loading" });

  const loadOverview = useCallback(async () => {
    const result = await apiFetch<AdminOverview>("/api/v1/admin/overview");
    if (result.ok) {
      setState({ phase: "ready", overview: result.data });
      return;
    }
    if (result.status === 401) {
      setState({ phase: "anonymous" });
      return;
    }
    if (result.status === 403) {
      setState({ phase: "forbidden" });
      return;
    }
    setState({ phase: "error", message: result.message });
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  /** Refresh counters after a status change without unmounting the admin screens. */
  async function refreshOverview() {
    const result = await apiFetch<AdminOverview>("/api/v1/admin/overview");
    if (result.ok) setState({ phase: "ready", overview: result.data });
  }

  if (state.phase === "loading") {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted">
        Checking your role…
      </div>
    );
  }

  if (state.phase === "anonymous") {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
          Staff only
        </p>
        <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-ink">
          Admin workspace
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
          This area requires a signed-in session with the ADMIN role. Sign in with the seeded admin
          account to manage pricing and quote requests.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
          >
            Sign in
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-line px-5 text-sm font-semibold text-ink transition-colors hover:border-bronze"
          >
            Back to storefront
          </Link>
        </div>
      </div>
    );
  }

  if (state.phase === "forbidden") {
    return (
      <div className="rounded-2xl border border-danger/30 bg-danger/5 p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-danger">
          403 FORBIDDEN
        </p>
        <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-ink">
          Customers cannot open the admin workspace
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
          You are signed in with role <code className="font-mono">CUSTOMER</code>. The API rejected{" "}
          <code className="font-mono">GET /api/v1/admin/overview</code> in middleware, before any
          query ran. This is the role boundary working as designed, not an application error.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/account"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface px-5 text-sm font-semibold text-ink transition-colors hover:border-bronze"
          >
            Back to account
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
          >
            Sign in as admin
          </Link>
        </div>
      </div>
    );
  }

  if (state.phase === "error") {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6">
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-sm font-semibold text-ink transition-colors hover:border-bronze"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <header>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
              Staff workspace
            </p>
            <h1 className="mt-2 font-display text-4xl font-medium tracking-tight text-ink">
              Admin dashboard
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-success/40 bg-success/10 px-3 py-1 text-xs font-semibold text-success">
              ADMIN
            </span>
            <Link
              href="/account"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:border-bronze"
            >
              Account
            </Link>
          </div>
        </div>

        <dl className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((card, index) => (
            <div
              key={card.key}
              className="motion-card rounded-xl border border-line bg-surface p-4"
              style={{ animationDelay: `${Math.min(index, 5) * 40}ms` }}
            >
              <dt className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
                {card.label}
              </dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums text-ink">
                {state.overview[card.key]}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted">
          Counts come from <code className="font-mono">GET /api/v1/admin/overview</code>, scoped to
          your workspace.
        </p>
      </header>

      <AdminProducts />
      <AdminQuotes onQuoteChanged={() => void refreshOverview()} />
    </div>
  );
}

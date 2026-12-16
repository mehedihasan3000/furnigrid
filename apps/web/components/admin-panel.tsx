"use client";

import type { AdminOverview } from "@furnigrid/contracts";
import Link from "next/link";
import { useEffect, useState } from "react";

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

  useEffect(() => {
    let cancelled = false;

    void apiFetch<AdminOverview>("/api/v1/admin/overview").then((result) => {
      if (cancelled) return;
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
    });

    return () => {
      cancelled = true;
    };
  }, []);

  if (state.phase === "loading") {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-500 shadow-sm">
        Checking your role…
      </div>
    );
  }

  if (state.phase === "anonymous") {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight text-brand-900">Staff only</h1>
        <p className="mt-2 text-sm leading-relaxed text-stone-600">
          The overview requires a session. Sign in as the seeded admin to continue.
        </p>
        <Link
          href="/login"
          className="mt-6 inline-flex rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-900"
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (state.phase === "forbidden") {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight text-rose-800">
          403 FORBIDDEN — customers cannot read this
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-rose-700">
          You are signed in with role <code className="font-mono">CUSTOMER</code>.{" "}
          <code className="font-mono">GET /api/v1/admin/overview</code> rejected the request in
          middleware, before any query ran. This is the role boundary working as designed, not an
          application error.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/account"
            className="rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm font-medium text-rose-800 transition-colors hover:border-rose-400"
          >
            Back to account
          </Link>
          <Link
            href="/login"
            className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-900"
          >
            Sign in as admin
          </Link>
        </div>
      </div>
    );
  }

  if (state.phase === "error") {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        {state.message}
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
            Staff overview
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-brand-900">
            Workspace at a glance
          </h1>
        </div>
        <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
          ADMIN
        </span>
      </div>

      <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <div key={card.key} className="rounded-xl border border-stone-200 bg-stone-50 p-4">
            <dt className="text-xs font-medium uppercase tracking-wide text-stone-500">
              {card.label}
            </dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums text-brand-900">
              {state.overview[card.key]}
            </dd>
          </div>
        ))}
      </dl>

      <p className="mt-6 text-xs leading-relaxed text-stone-500">
        Counts come from <code className="font-mono">GET /api/v1/admin/overview</code>, scoped to
        the caller&apos;s workspace.
      </p>
    </div>
  );
}

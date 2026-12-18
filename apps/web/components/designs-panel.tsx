"use client";

import { formatPkr, type DesignListResponse, type DesignSummary } from "@furnigrid/contracts";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { apiFetch } from "@/lib/api";

type State =
  | { phase: "loading" }
  | { phase: "anonymous" }
  | { phase: "ready"; designs: DesignSummary[] }
  | { phase: "error"; message: string };

const dateFormatter = new Intl.DateTimeFormat("en-PK", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function DesignsPanel() {
  const [state, setState] = useState<State>({ phase: "loading" });

  const load = useCallback(async () => {
    setState({ phase: "loading" });
    const result = await apiFetch<DesignListResponse>("/api/v1/me/designs");
    if (result.ok) {
      setState({ phase: "ready", designs: result.data.data });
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
        / Saved designs
      </nav>

      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
          Your studio
        </p>
        <h1 className="mt-3 font-display text-4xl font-medium tracking-tight">Saved designs.</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
          Each save is an immutable snapshot: the options and the PKR price at that moment. Reopen
          one to continue in the studio.
        </p>
      </div>

      {state.phase === "loading" ? (
        <p
          role="status"
          className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted"
        >
          Loading your designs...
        </p>
      ) : null}

      {state.phase === "anonymous" ? (
        <div className="rounded-2xl border border-line bg-surface p-6">
          <p className="text-sm text-ink">Sign in to see your saved designs.</p>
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

      {state.phase === "ready" && state.designs.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-6">
          <p className="text-sm text-ink">No saved designs yet.</p>
          <p className="mt-1 text-sm text-muted">
            Configure a piece in the studio and press “Save design”.
          </p>
          <Link
            href="/products/executive-desk#preview"
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
          >
            Open the studio
          </Link>
        </div>
      ) : null}

      {state.phase === "ready" && state.designs.length > 0 ? (
        <ul className="space-y-3">
          {state.designs.map((design, index) => (
            <li
              key={design.id}
              className="motion-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-5"
              style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
            >
              <div>
                <p className="font-medium text-ink">{design.name}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {design.productName} · saved {dateFormatter.format(new Date(design.updatedAt))}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <span className="text-sm font-semibold tabular-nums text-ink">
                  {formatPkr(design.totalMinor)}
                </span>
                <Link
                  href={`/account/designs/${design.id}`}
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-xs font-semibold text-ink transition-colors hover:border-bronze"
                >
                  Reopen
                </Link>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

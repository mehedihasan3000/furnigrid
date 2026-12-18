"use client";

import { formatPkr, type DesignDetail } from "@furnigrid/contracts";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { apiFetch } from "@/lib/api";
import { formatAdjustment } from "@/lib/price";

type State =
  | { phase: "loading" }
  | { phase: "anonymous" }
  | { phase: "missing" }
  | { phase: "ready"; design: DesignDetail }
  | { phase: "error"; message: string };

const dateFormatter = new Intl.DateTimeFormat("en-PK", {
  dateStyle: "medium",
  timeStyle: "short",
});

/** Reopen one saved design: its frozen options and the price captured with them. */
export function DesignDetailPanel({ designId }: { designId: string }) {
  const [state, setState] = useState<State>({ phase: "loading" });

  const load = useCallback(async () => {
    setState({ phase: "loading" });
    const result = await apiFetch<DesignDetail>(`/api/v1/me/designs/${designId}`);
    if (result.ok) {
      setState({ phase: "ready", design: result.data });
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
  }, [designId]);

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
          href="/account/designs"
          className="inline-flex min-h-11 items-center transition-colors hover:text-ink"
        >
          Saved designs
        </Link>{" "}
        / Reopen
      </nav>

      {state.phase === "loading" ? (
        <p
          role="status"
          className="rounded-2xl border border-line bg-surface p-6 text-sm text-muted"
        >
          Loading the saved design...
        </p>
      ) : null}

      {state.phase === "anonymous" ? (
        <div className="rounded-2xl border border-line bg-surface p-6">
          <p className="text-sm text-ink">Sign in to reopen this design.</p>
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
            That design does not exist, or it belongs to someone else.
          </p>
          <Link
            href="/account/designs"
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-sm font-semibold text-ink transition-colors hover:border-bronze"
          >
            Back to your designs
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

      {state.phase === "ready" ? <DesignView design={state.design} /> : null}
    </div>
  );
}

function DesignView({ design }: { design: DesignDetail }) {
  const snapshot = design.snapshots[0];
  const selections = Object.entries(snapshot?.configuration.selections ?? {});

  return (
    <>
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
          Saved design
        </p>
        <h1 className="mt-3 font-display text-4xl font-medium tracking-tight">{design.name}</h1>
        <p className="mt-2 text-sm text-muted">
          {design.productName} · last saved {dateFormatter.format(new Date(design.updatedAt))}
          {design.snapshots.length > 1 ? ` · ${design.snapshots.length} snapshots` : ""}
        </p>
      </div>

      <div className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
          Options in this snapshot
        </h2>
        {selections.length > 0 ? (
          <dl className="mt-3 space-y-1.5 text-sm">
            {selections.map(([group, option]) => (
              <div key={group} className="flex items-baseline justify-between gap-4">
                <dt className="capitalize text-muted">{group.replaceAll("_", " ")}</dt>
                <dd className="text-ink">{option.replaceAll("_", " ")}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-3 text-sm text-muted">No options were selected.</p>
        )}

        {snapshot ? (
          <>
            <h2 className="mt-6 border-t border-line pt-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
              Price captured at save time
            </h2>
            <dl className="mt-3 space-y-1.5 text-sm">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-muted">Base price</dt>
                <dd className="tabular-nums text-ink">
                  {formatPkr(snapshot.price.basePriceMinor)}
                </dd>
              </div>
              {snapshot.price.adjustments.map((adjustment, index) => (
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
                  {formatPkr(snapshot.price.totalMinor)}
                </dd>
              </div>
            </dl>
            <p className="mt-3 text-[11px] text-muted">
              Captured with pricing rule v{snapshot.price.priceRuleVersion}; final pricing is
              confirmed through the quote process.
            </p>
          </>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          href={`/products/${design.productSlug}?design=${design.id}#preview`}
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
        >
          Continue in the studio
        </Link>
        <Link
          href="/account/designs"
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface px-5 text-sm font-semibold text-ink transition-colors hover:border-bronze"
        >
          All saved designs
        </Link>
      </div>
    </>
  );
}

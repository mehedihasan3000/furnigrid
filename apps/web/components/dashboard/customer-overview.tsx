"use client";

import {
  formatPkr,
  type DesignListResponse,
  type DesignSummary,
  type QuoteListResponse,
  type QuoteStatus,
  type QuoteSummary,
} from "@furnigrid/contracts";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { apiFetch } from "@/lib/api";
import { quoteStatusLabel, quoteStatusTone } from "@/lib/quote";

import { useDashboardUser } from "./customer-layout";
import { DonutChart, TrendChart, type DonutSegment, type TrendPoint } from "./charts";
import {
  IconArrowUpRight,
  IconClock,
  IconFileText,
  IconLayers,
  IconSparkles,
  IconTrendUp,
} from "./icons";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Panel,
  SectionHeading,
  Skeleton,
  StatCard,
  StatusPill,
} from "./primitives";

type Data = { designs: DesignSummary[]; quotes: QuoteSummary[] };

type State =
  | { phase: "loading" }
  | { phase: "anonymous" }
  | { phase: "error"; message: string }
  | { phase: "ready"; data: Data };

const STATUS_COLORS: Record<QuoteStatus, string> = {
  SUBMITTED: "var(--color-terracotta)",
  UNDER_REVIEW: "var(--color-bronze)",
  QUOTED: "var(--color-bronze-soft)",
  ACCEPTED: "var(--color-success)",
  DECLINED: "var(--color-danger)",
  CLOSED: "var(--color-muted)",
};

const OPEN_STATUSES: QuoteStatus[] = ["SUBMITTED", "UNDER_REVIEW", "QUOTED"];

const dateFormatter = new Intl.DateTimeFormat("en-PK", { dateStyle: "medium" });

function monthSeries(designs: DesignSummary[], quotes: QuoteSummary[]): TrendPoint[] {
  const now = new Date();
  const buckets = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
    return {
      key: `${date.getFullYear()}-${date.getMonth()}`,
      label: date.toLocaleDateString("en-PK", { month: "short" }),
      value: 0,
    };
  });
  const byKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));

  function add(date: string) {
    const parsed = new Date(date);
    const bucket = byKey.get(`${parsed.getFullYear()}-${parsed.getMonth()}`);
    if (bucket) bucket.value += 1;
  }

  for (const design of designs) add(design.updatedAt);
  for (const quote of quotes) add(quote.createdAt);
  return buckets.map(({ label, value }) => ({ label, value }));
}

export function CustomerOverview() {
  const user = useDashboardUser();
  const [state, setState] = useState<State>({ phase: "loading" });

  const load = useCallback(async () => {
    setState({ phase: "loading" });
    const [designs, quotes] = await Promise.all([
      apiFetch<DesignListResponse>("/api/v1/me/designs?limit=100"),
      apiFetch<QuoteListResponse>("/api/v1/me/quotes?limit=100"),
    ]);

    if (!designs.ok && designs.status === 401) {
      setState({ phase: "anonymous" });
      return;
    }
    if (!quotes.ok && quotes.status === 401) {
      setState({ phase: "anonymous" });
      return;
    }
    if (!designs.ok) {
      setState({ phase: "error", message: designs.message });
      return;
    }
    if (!quotes.ok) {
      setState({ phase: "error", message: quotes.message });
      return;
    }

    setState({
      phase: "ready",
      data: { designs: designs.data.data, quotes: quotes.data.data },
    });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const firstName = user?.name.split(/\s+/)[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const greetingTitle = firstName ? `${greeting}, ${firstName}.` : `${greeting}.`;

  const derived = useMemo(() => {
    if (state.phase !== "ready") return null;
    const { designs, quotes } = state.data;
    const open = quotes.filter((quote) => OPEN_STATUSES.includes(quote.status));
    const value = designs.reduce((sum, design) => sum + design.totalMinor, 0);
    const segments: DonutSegment[] = (Object.keys(STATUS_COLORS) as QuoteStatus[])
      .map((status) => ({
        label: quoteStatusLabel(status),
        value: quotes.filter((quote) => quote.status === status).length,
        color: STATUS_COLORS[status],
      }))
      .filter((segment) => segment.value > 0);
    return { designs, quotes, open, value, segments };
  }, [state]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Overview"
        title={greetingTitle}
        description="Your saved configurations, quote requests, and the value of everything in your studio - in one place."
        actions={
          <>
            <Link
              href="/products/executive-desk#preview"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-xs font-semibold text-white transition-colors hover:bg-terracotta-dark"
            >
              Open the studio
            </Link>
            <Link
              href="/account/quotes"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface px-5 text-xs font-semibold text-ink transition-colors hover:border-bronze"
            >
              Quote requests
            </Link>
          </>
        }
      />

      {state.phase === "loading" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="rounded-2xl border border-line bg-surface p-5">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="mt-4 h-8 w-20" />
                <Skeleton className="mt-2 h-3 w-32" />
              </div>
            ))}
          </div>
          <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
            <div className="rounded-2xl border border-line bg-surface p-5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="mt-6 h-36 w-full" />
            </div>
            <div className="rounded-2xl border border-line bg-surface p-5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="mt-6 h-36 w-full" />
            </div>
          </div>
        </>
      ) : null}

      {state.phase === "anonymous" ? (
        <Panel className="sm:p-8">
          <EmptyState
            icon={IconSparkles}
            title="Sign in to open your studio"
            body="Your saved designs, quote requests, and the value of your configurations appear here once you are signed in."
            action={
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
              >
                Sign in
              </Link>
            }
          />
        </Panel>
      ) : null}

      {state.phase === "error" ? (
        <ErrorState message={state.message} onRetry={() => void load()} />
      ) : null}

      {state.phase === "ready" && derived ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              index={0}
              label="Saved designs"
              value={derived.designs.length}
              hint={
                derived.designs.length === 0
                  ? "Configure a piece and press Save design."
                  : "Immutable snapshots ready to reopen in the studio."
              }
              icon={IconLayers}
              accent="terracotta"
            />
            <StatCard
              index={1}
              label="Quote requests"
              value={derived.quotes.length}
              hint="Each keeps the frozen configuration and PKR estimate."
              icon={IconFileText}
              accent="bronze"
            />
            <StatCard
              index={2}
              label="Open quotes"
              value={derived.open.length}
              hint={
                derived.open.length === 0
                  ? "Nothing waiting - your quotes are settled."
                  : "Waiting on review, pricing, or your decision."
              }
              icon={IconClock}
              accent="success"
            />
            <StatCard
              index={3}
              label="Studio value"
              value={formatPkr(derived.value)}
              hint={`Across ${derived.designs.length} saved ${
                derived.designs.length === 1 ? "design" : "designs"
              } at their captured PKR prices.`}
              icon={IconTrendUp}
              accent="forest"
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
            <Panel className="dash-panel">
              <SectionHeading
                title="Studio activity"
                description="Saved designs and quote requests over the last six months."
              />
              {monthSeries(derived.designs, derived.quotes).some((point) => point.value > 0) ? (
                <div className="mt-5">
                  <TrendChart
                    points={monthSeries(derived.designs, derived.quotes)}
                    ariaLabel="Saved designs and quote requests per month for the last six months"
                  />
                </div>
              ) : (
                <EmptyState
                  icon={IconSparkles}
                  title="No activity yet"
                  body="Save a configuration or send a quote request and it will show up here."
                  action={
                    <Link
                      href="/products/executive-desk#preview"
                      className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-xs font-semibold text-white"
                    >
                      Start configuring
                    </Link>
                  }
                />
              )}
            </Panel>

            <Panel className="dash-panel">
              <SectionHeading
                title="Quote pipeline"
                description="Where your requests stand right now."
              />
              {derived.segments.length > 0 ? (
                <div className="mt-5">
                  <DonutChart
                    segments={derived.segments}
                    centerValue={String(derived.quotes.length)}
                    centerLabel="requests"
                    ariaLabel="Quote requests grouped by status"
                  />
                </div>
              ) : (
                <EmptyState
                  icon={IconFileText}
                  title="No quote requests"
                  body="Send a saved configuration to the studio for availability and final pricing."
                />
              )}
            </Panel>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Panel className="dash-panel">
              <SectionHeading
                title="Recent designs"
                action={
                  <Link
                    href="/account/designs"
                    className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-ink hover:text-terracotta-dark"
                  >
                    All designs
                    <IconArrowUpRight className="size-3.5" />
                  </Link>
                }
              />
              {derived.designs.length === 0 ? (
                <EmptyState
                  icon={IconLayers}
                  title="Nothing saved yet"
                  body="Your saved configurations will be listed here with the price captured at save time."
                />
              ) : (
                <ul className="mt-4 space-y-2">
                  {derived.designs.slice(0, 4).map((design) => (
                    <li
                      key={design.id}
                      className="flex flex-wrap items-center gap-3 rounded-xl border border-line/70 bg-canvas/40 p-3"
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface text-terracotta-dark">
                        <IconLayers className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-ink">{design.name}</p>
                        <p className="truncate text-[11px] text-muted">
                          {design.productName} · {dateFormatter.format(new Date(design.updatedAt))}
                        </p>
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-ink">
                        {formatPkr(design.totalMinor)}
                      </span>
                      <Link
                        href={`/account/designs/${design.id}`}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center text-xs font-semibold text-terracotta-dark hover:underline"
                      >
                        Reopen
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel className="dash-panel">
              <SectionHeading
                title="Recent quote requests"
                action={
                  <Link
                    href="/account/quotes"
                    className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-ink hover:text-terracotta-dark"
                  >
                    All quotes
                    <IconArrowUpRight className="size-3.5" />
                  </Link>
                }
              />
              {derived.quotes.length === 0 ? (
                <EmptyState
                  icon={IconFileText}
                  title="No quote requests"
                  body="Request a quote from the studio and track its status here."
                />
              ) : (
                <ul className="mt-4 space-y-2">
                  {derived.quotes.slice(0, 4).map((quote) => (
                    <li
                      key={quote.id}
                      className="flex flex-wrap items-center gap-3 rounded-xl border border-line/70 bg-canvas/40 p-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-mono text-xs font-semibold text-ink">
                          {quote.reference}
                        </p>
                        <p className="truncate text-[11px] text-muted">
                          {quote.productName} · {dateFormatter.format(new Date(quote.createdAt))}
                        </p>
                      </div>
                      <StatusPill className={quoteStatusTone(quote.status)}>
                        {quoteStatusLabel(quote.status)}
                      </StatusPill>
                      <span className="text-xs font-semibold tabular-nums text-ink">
                        {formatPkr(quote.totalMinor)}
                      </span>
                      <Link
                        href={`/account/quotes/${quote.id}`}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center text-xs font-semibold text-terracotta-dark hover:underline"
                      >
                        View
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </>
      ) : null}
    </div>
  );
}

"use client";

import {
  formatPkr,
  type AdminQuoteListResponse,
  type AdminQuoteSummary,
  type QuoteStatus,
} from "@furnigrid/contracts";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { apiFetch } from "@/lib/api";
import { quoteStatusLabel, quoteStatusTone } from "@/lib/quote";

import { useAdminDashboard } from "./admin-layout";
import { BarList, DonutChart, TrendChart, type TrendPoint } from "./charts";
import {
  IconArrowUpRight,
  IconBox,
  IconFileText,
  IconLayers,
  IconPlus,
  IconRefresh,
  IconUsers,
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

const STATUS_COLORS: Record<QuoteStatus, string> = {
  SUBMITTED: "var(--color-terracotta)",
  UNDER_REVIEW: "var(--color-bronze)",
  QUOTED: "var(--color-bronze-soft)",
  ACCEPTED: "var(--color-success)",
  DECLINED: "var(--color-danger)",
  CLOSED: "var(--color-muted)",
};

const dateFormatter = new Intl.DateTimeFormat("en-PK", { dateStyle: "medium" });

function quoteTrend(quotes: AdminQuoteSummary[]): TrendPoint[] {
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
  for (const quote of quotes) {
    const date = new Date(quote.createdAt);
    const bucket = byKey.get(`${date.getFullYear()}-${date.getMonth()}`);
    if (bucket) bucket.value += 1;
  }
  return buckets.map(({ label, value }) => ({ label, value }));
}

export function AdminOverview() {
  const { overview, analytics, refresh } = useAdminDashboard();
  const [quoteState, setQuoteState] = useState<
    | { phase: "loading" }
    | { phase: "error"; message: string }
    | { phase: "ready"; quotes: AdminQuoteSummary[] }
  >({ phase: "loading" });

  const loadQuotes = useCallback(async () => {
    setQuoteState({ phase: "loading" });
    const result = await apiFetch<AdminQuoteListResponse>("/api/v1/admin/quotes?limit=50");
    if (result.ok) setQuoteState({ phase: "ready", quotes: result.data.data });
    else setQuoteState({ phase: "error", message: result.message });
  }, []);

  useEffect(() => {
    void loadQuotes();
  }, [loadQuotes]);

  const quotes = quoteState.phase === "ready" ? quoteState.quotes : [];
  const totalQuotes = Object.values(analytics.quotesByStatus).reduce(
    (sum, value) => sum + value,
    0,
  );

  const segments = useMemo(
    () =>
      (Object.keys(STATUS_COLORS) as QuoteStatus[])
        .map((status) => ({
          label: quoteStatusLabel(status),
          value: analytics.quotesByStatus[status],
          color: STATUS_COLORS[status],
        }))
        .filter((segment) => segment.value > 0),
    [analytics],
  );

  const trend = useMemo(() => quoteTrend(quotes), [quotes]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Operations"
        title="Studio at a glance"
        description="Catalogue health, the quote pipeline, and the latest customer requests in one place."
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                void refresh();
                void loadQuotes();
              }}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:border-bronze"
            >
              <IconRefresh className="size-4" />
              Refresh
            </button>
            <Link
              href="/admin/quotes"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-xs font-semibold text-white transition-colors hover:bg-terracotta-dark"
            >
              Review quotes
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          index={0}
          label="Products"
          value={overview.products}
          hint={`${overview.publishedProducts} published · ${
            overview.products - overview.publishedProducts
          } draft`}
          icon={IconBox}
          accent="bronze"
        />
        <StatCard
          index={1}
          label="Quote requests"
          value={totalQuotes}
          hint={`${analytics.openQuotes} open · ${analytics.quotesLast7Days} in the last 7 days`}
          icon={IconFileText}
          accent="terracotta"
        />
        <StatCard
          index={2}
          label="Customers"
          value={overview.customers}
          hint="Registered members in this workspace."
          icon={IconUsers}
          accent="forest"
        />
        <StatCard
          index={3}
          label="Saved designs"
          value={overview.designs}
          hint="Snapshots customers can reopen and quote."
          icon={IconLayers}
          accent="success"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel className="dash-panel xl:col-span-2">
          <SectionHeading
            title="Quote submissions"
            description="Requests received per month across the last six months."
          />
          {quoteState.phase === "loading" ? (
            <Skeleton className="mt-6 h-36 w-full" />
          ) : quoteState.phase === "error" ? (
            <ErrorState
              className="mt-4"
              message={quoteState.message}
              onRetry={() => void loadQuotes()}
            />
          ) : trend.some((point) => point.value > 0) ? (
            <div className="mt-5">
              <TrendChart points={trend} ariaLabel="Quote requests received per month" />
            </div>
          ) : (
            <EmptyState
              icon={IconFileText}
              title="No quote requests yet"
              body="New requests will appear here as customers send configurations to the studio."
            />
          )}
        </Panel>

        <Panel className="dash-panel">
          <SectionHeading title="Quote pipeline" description="Every request by current status." />
          {segments.length > 0 ? (
            <div className="mt-5">
              <DonutChart
                segments={segments}
                centerValue={String(totalQuotes)}
                centerLabel="requests"
                ariaLabel="Quote requests grouped by status"
              />
            </div>
          ) : (
            <EmptyState
              icon={IconFileText}
              title="Pipeline is empty"
              body="Once a customer requests a quote it will be tracked here."
            />
          )}
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel className="dash-panel xl:col-span-2">
          <SectionHeading
            title="Latest quote requests"
            description="Newest first, across every status."
            action={
              <Link
                href="/admin/quotes"
                className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-ink hover:text-terracotta-dark"
              >
                Open queue
                <IconArrowUpRight className="size-3.5" />
              </Link>
            }
          />

          {quoteState.phase === "loading" ? (
            <div className="mt-4 space-y-2">
              {[0, 1, 2, 3].map((index) => (
                <Skeleton key={index} className="h-14 w-full" />
              ))}
            </div>
          ) : quoteState.phase === "error" ? null : quotes.length === 0 ? (
            <EmptyState
              icon={IconFileText}
              title="No requests to review"
              body="When a customer submits a quote request it lands here first."
            />
          ) : (
            <ul className="mt-4 space-y-2">
              {quotes.slice(0, 6).map((quote) => (
                <li
                  key={quote.id}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-line/70 bg-canvas/40 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-xs font-semibold text-ink">
                      {quote.reference}
                    </p>
                    <p className="truncate text-[11px] text-muted">
                      {quote.customerName} · {quote.productName} ·{" "}
                      {dateFormatter.format(new Date(quote.createdAt))}
                    </p>
                  </div>
                  <StatusPill className={quoteStatusTone(quote.status)}>
                    {quoteStatusLabel(quote.status)}
                  </StatusPill>
                  <span className="hidden text-xs font-semibold tabular-nums text-ink sm:inline">
                    {formatPkr(quote.totalMinor)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="space-y-4">
          <Panel className="dash-panel">
            <SectionHeading
              title="Catalogue health"
              description="Published pieces versus drafts."
            />
            <div className="mt-5">
              <BarList
                ariaLabel="Catalogue pieces by publication status"
                items={[
                  {
                    label: "Published",
                    value: overview.publishedProducts,
                    valueLabel: String(overview.publishedProducts),
                    color: "var(--color-success)",
                  },
                  {
                    label: "Draft",
                    value: Math.max(overview.products - overview.publishedProducts, 0),
                    valueLabel: String(Math.max(overview.products - overview.publishedProducts, 0)),
                    color: "var(--color-bronze)",
                  },
                ]}
              />
            </div>
          </Panel>

          <Panel className="dash-panel">
            <SectionHeading title="Quick actions" />
            <div className="mt-4 grid gap-2">
              <Link
                href="/admin/quotes"
                className="flex min-h-11 items-center gap-3 rounded-xl border border-line bg-canvas/40 px-3 text-xs font-semibold text-ink transition-colors hover:border-bronze"
              >
                <span className="grid size-8 place-items-center rounded-lg bg-terracotta/10 text-terracotta-dark">
                  <IconFileText className="size-4" />
                </span>
                Review quote requests
                <IconArrowUpRight className="ml-auto size-4 text-muted" />
              </Link>
              <Link
                href="/admin/products"
                className="flex min-h-11 items-center gap-3 rounded-xl border border-line bg-canvas/40 px-3 text-xs font-semibold text-ink transition-colors hover:border-bronze"
              >
                <span className="grid size-8 place-items-center rounded-lg bg-bronze/15 text-bronze">
                  <IconBox className="size-4" />
                </span>
                Manage the catalogue
                <IconArrowUpRight className="ml-auto size-4 text-muted" />
              </Link>
              <Link
                href="/products/executive-desk#preview"
                className="flex min-h-11 items-center gap-3 rounded-xl border border-line bg-canvas/40 px-3 text-xs font-semibold text-ink transition-colors hover:border-bronze"
              >
                <span className="grid size-8 place-items-center rounded-lg bg-success/10 text-success">
                  <IconPlus className="size-4" />
                </span>
                Open the customer studio
                <IconArrowUpRight className="ml-auto size-4 text-muted" />
              </Link>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

import type { ComponentType, CSSProperties, ReactNode } from "react";

import { IconAlert, IconRefresh } from "./icons";

/** Shared dashboard building blocks used by both the customer and admin areas. */

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="dash-panel flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-terracotta-dark">
          {eyebrow}
        </p>
        <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-ink sm:text-4xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function Panel({
  children,
  className = "",
  as: Tag = "section",
}: {
  children: ReactNode;
  className?: string;
  as?: "section" | "div" | "article";
}) {
  return (
    <Tag className={`rounded-2xl border border-line bg-surface p-5 shadow-sm ${className}`}>
      {children}
    </Tag>
  );
}

export function SectionHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {description ? (
          <p className="mt-1 text-xs leading-relaxed text-muted">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

type Accent = "terracotta" | "bronze" | "forest" | "success";

const accentStyles: Record<Accent, string> = {
  terracotta: "bg-terracotta/10 text-terracotta-dark",
  bronze: "bg-bronze/15 text-bronze dark:text-bronze-soft",
  forest: "bg-forest/10 text-forest dark:bg-bronze/15 dark:text-bronze-soft",
  success: "bg-success/10 text-success",
};

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  accent = "terracotta",
  footer,
  index = 0,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon: ComponentType<{ className?: string }>;
  accent?: Accent;
  footer?: ReactNode;
  index?: number;
}) {
  return (
    <article
      className="dash-panel motion-hover-lift group relative overflow-hidden rounded-2xl border border-line bg-surface p-5 shadow-sm hover:shadow-md"
      style={{ "--stagger": index } as CSSProperties}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">{label}</p>
        <span
          className={`grid size-9 shrink-0 place-items-center rounded-xl ${accentStyles[accent]}`}
        >
          <Icon className="size-[18px]" />
        </span>
      </div>
      <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight text-ink">{value}</p>
      {hint ? <p className="mt-1 text-xs leading-relaxed text-muted">{hint}</p> : null}
      {footer ? <div className="mt-3">{footer}</div> : null}
    </article>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-canvas/50 px-6 py-10 text-center">
      <span className="grid size-11 place-items-center rounded-full bg-surface text-bronze shadow-sm">
        <Icon className="size-5" />
      </span>
      <p className="mt-3 text-sm font-semibold text-ink">{title}</p>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">{body}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
  className = "",
}: {
  message: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={`rounded-2xl border border-danger/30 bg-danger/5 p-5 ${className}`}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-danger/10 text-danger">
          <IconAlert className="size-[18px]" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">Something went wrong</p>
          <p className="mt-1 break-words text-xs leading-relaxed text-muted">{message}</p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:border-bronze"
            >
              <IconRefresh className="size-4" />
              Try again
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block animate-pulse rounded-lg bg-line/70 ${className}`} />;
}

export function StatusPill({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ${className}`}
    >
      {children}
    </span>
  );
}

import { useId, type CSSProperties } from "react";

/**
 * Dependency-free SVG charts for the dashboards. They render from plain data,
 * keep the warm palette through CSS variables, and animate once with the shared
 * `chart-line` / `chart-bar` keyframes (disabled by reduced motion).
 */

export type DonutSegment = { label: string; value: number; color: string };

export function DonutChart({
  segments,
  centerValue,
  centerLabel,
  ariaLabel,
}: {
  segments: DonutSegment[];
  centerValue: string;
  centerLabel: string;
  ariaLabel: string;
}) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, segment) => sum + segment.value, 0) || 1;
  let offset = 0;

  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative grid size-36 shrink-0 place-items-center">
        <svg viewBox="0 0 120 120" role="img" aria-label={ariaLabel} className="size-36">
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="var(--color-line)"
            strokeWidth="12"
          />
          <g transform="rotate(-90 60 60)">
            {segments
              .filter((segment) => segment.value > 0)
              .map((segment) => {
                const length = (segment.value / total) * circumference;
                const dashOffset = -offset;
                offset += length;
                return (
                  <circle
                    key={segment.label}
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke={segment.color}
                    strokeWidth="12"
                    strokeDasharray={`${Math.max(length - 2, 0)} ${circumference}`}
                    strokeDashoffset={dashOffset}
                    className="transition-[stroke-dasharray] duration-700"
                  />
                );
              })}
          </g>
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-2xl font-semibold tabular-nums text-ink">{centerValue}</p>
            <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">
              {centerLabel}
            </p>
          </div>
        </div>
      </div>

      <ul className="min-w-0 flex-1 space-y-2">
        {segments.map((segment) => (
          <li key={segment.label} className="flex items-center gap-2 text-xs">
            <span
              aria-hidden
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: segment.color }}
            />
            <span className="truncate text-muted">{segment.label}</span>
            <span className="ml-auto font-semibold tabular-nums text-ink">{segment.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type TrendPoint = { label: string; value: number };

export function TrendChart({ points, ariaLabel }: { points: TrendPoint[]; ariaLabel: string }) {
  const rawId = useId();
  const gradientId = `fg-trend-${rawId.replace(/[^a-zA-Z0-9-]/g, "")}`;
  const width = 360;
  const height = 150;
  const pad = 18;
  const max = Math.max(1, ...points.map((point) => point.value));
  const step = points.length > 1 ? (width - pad * 2) / (points.length - 1) : 0;
  const coords = points.map((point, index) => ({
    x: pad + index * step,
    y: height - pad - (point.value / max) * (height - pad * 2),
    ...point,
  }));
  const line = coords
    .map((coord, index) => `${index === 0 ? "M" : "L"} ${coord.x} ${coord.y}`)
    .join(" ");
  const area =
    coords.length > 0
      ? `${line} L ${coords.at(-1)!.x} ${height - pad} L ${coords[0]!.x} ${height - pad} Z`
      : "";
  const labelEvery = points.length > 7 ? 2 : 1;

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel} className="w-full">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-terracotta)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--color-terracotta)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75].map((ratio) => (
          <line
            key={ratio}
            x1={pad}
            x2={width - pad}
            y1={pad + (height - pad * 2) * ratio}
            y2={pad + (height - pad * 2) * ratio}
            stroke="var(--color-line)"
            strokeDasharray="3 5"
            strokeWidth="1"
          />
        ))}

        {area ? <path d={area} fill={`url(#${gradientId})`} /> : null}
        {line ? (
          <path
            d={line}
            fill="none"
            stroke="var(--color-terracotta)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="chart-line"
            style={{ "--draw-length": 900 } as CSSProperties}
          />
        ) : null}
        {coords.map((coord) => (
          <circle
            key={coord.label}
            cx={coord.x}
            cy={coord.y}
            r="3"
            fill="var(--color-surface)"
            stroke="var(--color-terracotta)"
            strokeWidth="2"
          />
        ))}
      </svg>

      <div className="mt-1 flex justify-between gap-1 text-[9px] uppercase tracking-[0.08em] text-muted">
        {points.map((point, index) => (
          <span key={point.label} className={index % labelEvery === 0 ? "" : "invisible"}>
            {point.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export type BarItem = {
  label: string;
  value: number;
  valueLabel: string;
  color?: string;
};

export function BarList({ items, ariaLabel }: { items: BarItem[]; ariaLabel: string }) {
  const max = Math.max(1, ...items.map((item) => item.value));

  return (
    <ul aria-label={ariaLabel} className="space-y-3">
      {items.map((item, index) => (
        <li key={item.label}>
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="truncate font-medium text-ink">{item.label}</span>
            <span className="shrink-0 tabular-nums text-muted">{item.valueLabel}</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line/60">
            <div
              className="chart-bar h-full rounded-full"
              style={{
                width: item.value === 0 ? "0%" : `${Math.max(4, (item.value / max) * 100)}%`,
                backgroundColor: item.color ?? "var(--color-terracotta)",
                animationDelay: `${index * 60}ms`,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Sparkline({ values, className = "" }: { values: number[]; className?: string }) {
  const width = 100;
  const height = 28;
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  const points = values
    .map((value, index) => `${index * step},${height - (value / max) * (height - 4) - 2}`)
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
      className={`h-7 w-full overflow-visible ${className}`}
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="chart-line"
        style={{ "--draw-length": 160 } as CSSProperties}
      />
    </svg>
  );
}

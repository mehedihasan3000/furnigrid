"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Component, useCallback, useState, type ReactNode } from "react";

import { FINISH_STYLES } from "@/lib/desk-materials";

/**
 * Hero showcase for the Executive Desk: a static 3D-looking render by default,
 * with an interactive 3D view that loads only when the visitor asks for it.
 * Keeping the GLB and the three.js chunk off the initial homepage protects LCP
 * and the documented "no 3D preload on the homepage" performance decision
 * (SRS NFR-PERF-02/06) while still giving the hero a real 360-degree model.
 *
 * The static state is intentionally not a card: the furniture sits directly on
 * the hero canvas with floating controls, like the UI reference. Only the
 * interactive 3D state gets a bordered container, where the frame helps the
 * canvas read as an interactive surface.
 */

const HeroCanvas = dynamic(() => import("./hero-canvas"), {
  ssr: false,
  loading: () => <StageSpinner label="Loading the 3D preview..." />,
});

const FINISHES = [
  { key: "sheesham", label: "Sheesham" },
  { key: "walnut", label: "Walnut" },
  { key: "oak", label: "Oak" },
  { key: "black", label: "Matte black" },
] as const;

type HeroShowcaseProps = {
  imageUrl: string;
  imageAlt: string;
  modelUrl: string;
  priceLabel: string | null;
  productSlug: string;
};

class CanvasErrorBoundary extends Component<
  { children: ReactNode; onError: () => void },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch() {
    this.props.onError();
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

function StageSpinner({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-canvas/60"
    >
      <div className="size-9 animate-pulse rounded-full border-4 border-line border-t-bronze" />
      <p className="text-[10px] uppercase tracking-[0.18em] text-muted">{label}</p>
    </div>
  );
}

/** Same probe as the studio viewer; the probe context is released immediately. */
function detectWebgl(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function HeroShowcase({
  imageUrl,
  imageAlt,
  modelUrl,
  priceLabel,
  productSlug,
}: HeroShowcaseProps) {
  const [mode, setMode] = useState<"image" | "3d">("image");
  const [finish, setFinish] = useState<string>("sheesham");
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const handleReady = useCallback(() => setReady(true), []);

  const open3d = useCallback(async () => {
    setNote(null);
    if (!detectWebgl()) {
      setNote("This browser does not support WebGL, so the 3D view is unavailable.");
      return;
    }
    const model = await fetch(modelUrl, { method: "HEAD" }).catch(() => null);
    if (!model?.ok) {
      setNote("The 3D model could not load. The product photo is shown instead.");
      return;
    }
    setReady(false);
    setAttempt((value) => value + 1);
    setMode("3d");
  }, [modelUrl]);

  function chooseFinish(key: string) {
    setFinish(key);
    if (mode === "image") void open3d();
  }

  function showImage() {
    setMode("image");
    setReady(false);
    setNote(null);
  }

  const is3d = mode === "3d";
  // Local fallback renders are opaque white-background PNGs; multiply blends
  // the white into the warm hero canvas without touching real product photos.
  const blendsIntoCanvas = imageUrl.startsWith("/fallback/");
  const finishLabel = FINISHES.find((item) => item.key === finish)?.label ?? finish;

  return (
    <div data-hero-showcase={mode} className="motion-card" style={{ animationDelay: "80ms" }}>
      <div
        className={
          is3d
            ? "relative overflow-hidden rounded-[28px] border border-line bg-surface shadow-[0_1px_2px_rgba(28,26,23,0.05),0_24px_60px_rgba(28,26,23,0.08)]"
            : "relative"
        }
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-3 p-1 sm:p-2">
          <span className="rounded-full border border-line/70 bg-canvas/90 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink backdrop-blur">
            {is3d ? "3D view · drag to rotate" : "3D view · rotate 360°"}
          </span>
          <ul
            aria-label="Choose a finish"
            className="pointer-events-auto flex items-center gap-1 rounded-full border border-line/70 bg-canvas/90 p-1.5 backdrop-blur"
          >
            {FINISHES.map((item) => {
              const active = item.key === finish;
              return (
                <li key={item.key}>
                  <button
                    type="button"
                    onClick={() => chooseFinish(item.key)}
                    aria-label={`${item.label} finish`}
                    aria-pressed={active}
                    title={item.label}
                    className={`flex size-11 items-center justify-center rounded-full border transition-colors ${
                      active ? "border-ink" : "border-transparent hover:border-line"
                    }`}
                  >
                    <span
                      aria-hidden
                      className="size-4 rounded-full border border-black/10"
                      style={{ backgroundColor: FINISH_STYLES[item.key].color }}
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="relative aspect-[3/2] overflow-hidden">
          <div
            aria-hidden
            className="absolute inset-x-10 bottom-2 h-24 rounded-[50%] bg-bronze/10 blur-2xl"
          />

          {is3d ? (
            <div className="absolute inset-0 z-10 cursor-grab active:cursor-grabbing">
              <CanvasErrorBoundary
                key={attempt}
                onError={() => {
                  setMode("image");
                  setNote("The 3D view could not load. The product photo is shown instead.");
                }}
              >
                <HeroCanvas modelUrl={modelUrl} finish={finish} onReady={handleReady} />
              </CanvasErrorBoundary>
              {!ready ? <StageSpinner label="Preparing the 3D model..." /> : null}
            </div>
          ) : (
            <img
              src={imageUrl}
              alt={imageAlt}
              width={1200}
              height={800}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className={`relative z-10 size-full scale-[1.06] object-contain ${
                blendsIntoCanvas ? "mix-blend-multiply" : ""
              }`}
            />
          )}

          {priceLabel ? (
            <div className="absolute bottom-2 right-2 z-20 rounded-2xl border border-line/70 bg-canvas/95 px-3.5 py-2 text-right shadow-sm backdrop-blur sm:bottom-4 sm:right-4">
              <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-muted">
                Executive Desk
              </p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink">{priceLabel}</p>
              <p className="text-[9px] uppercase tracking-[0.12em] text-muted">from · estimate</p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1">
        <div>
          <p className="text-sm font-semibold text-ink">Executive Desk</p>
          <p className="mt-0.5 text-xs text-muted">
            {is3d
              ? `${finishLabel} finish. Drag to rotate, then open the studio for drawers and hardware.`
              : "Choose a finish or rotate the seeded model before you configure it."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={is3d ? showImage : () => void open3d()}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-ink px-4 text-xs font-semibold text-ink transition-colors hover:bg-ink hover:text-canvas"
          >
            {is3d ? "Back to photo" : "View in 3D"}
          </button>
          <Link
            href={`/products/${productSlug}`}
            className="inline-flex min-h-11 items-center text-xs font-semibold text-ink underline decoration-line decoration-2 underline-offset-4 transition-colors hover:decoration-terracotta"
          >
            Open the piece
          </Link>
        </div>
      </div>

      {note ? (
        <p role="status" className="mt-2 px-1 text-xs leading-relaxed text-muted">
          {note}
        </p>
      ) : null}
    </div>
  );
}

"use client";

import dynamic from "next/dynamic";
import { Component, useCallback, useState, type ReactNode } from "react";

/**
 * Hero showcase: a static 3D-looking render by default, with an interactive 3D
 * view that loads only when the visitor clicks the furniture. Keeping the model
 * and the three.js chunk off the initial homepage protects LCP and the
 * documented "no 3D preload on the homepage" performance decision
 * (SRS NFR-PERF-02/06).
 *
 * The showcase is just the image stage: no title, caption, or CTA below it.
 * The image itself is the 3D affordance, the badge sits top-centre, and the AR
 * control floats at the right edge.
 */

const HeroCanvas = dynamic(() => import("./hero-canvas"), {
  ssr: false,
  loading: () => <StageSpinner label="Loading the 3D preview..." />,
});

type HeroShowcaseProps = {
  imageUrl: string;
  imageAlt: string;
  imageWidth?: number;
  imageHeight?: number;
  modelUrl: string;
  aspectClassName?: string;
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
      className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-canvas/50"
    >
      <div className="size-9 animate-pulse rounded-full border-4 border-line border-t-bronze" />
      <p className="text-[10px] uppercase tracking-[0.18em] text-muted">{label}</p>
    </div>
  );
}

/** Solid AR glyph - filled cube inside viewfinder corners. */
function ArIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M3 8V5.5A2.5 2.5 0 0 1 5.5 3H8v2H5.5a.5.5 0 0 0-.5.5V8H3Zm13-5h2.5A2.5 2.5 0 0 1 21 5.5V8h-2V5.5a.5.5 0 0 0-.5-.5H16V3ZM3 16h2v2.5a.5.5 0 0 0 .5.5H8v2H5.5A2.5 2.5 0 0 1 3 18.5V16Zm18 0v2.5a2.5 2.5 0 0 1-2.5 2.5H16v-2h2.5a.5.5 0 0 0 .5-.5V16h2Z" />
      <path d="M12 6.5 17 9v6l-5 2.5L7 15V9l5-2.5Zm0 2.2L8.8 10l3.2 1.6 3.2-1.6L12 8.7Zm-3.2 3v3.5l2.2 1.1v-3.5l-2.2-1.1Zm4.4 4.6 2.2-1.1v-3.5l-2.2 1.1v3.5Z" />
    </svg>
  );
}

function PhotoIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
      <circle cx="8.5" cy="9.5" r="1.6" />
      <path d="m4 17 5-5 4 4 2.5-2.5L20 18" />
    </svg>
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
  imageWidth = 1200,
  imageHeight = 800,
  modelUrl,
  aspectClassName = "aspect-[3/2]",
}: HeroShowcaseProps) {
  const [mode, setMode] = useState<"image" | "3d">("image");
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [arOpen, setArOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const handleReady = useCallback(() => setReady(true), []);

  const open3d = useCallback(async () => {
    setNote(null);
    setArOpen(false);
    if (!detectWebgl()) {
      setNote("This browser does not support WebGL, so the 3D view is unavailable.");
      return;
    }
    const model = await fetch(modelUrl, { method: "HEAD" }).catch(() => null);
    if (!model?.ok) {
      setNote("The 3D model could not load. The furniture render is shown instead.");
      return;
    }
    setReady(false);
    setAttempt((value) => value + 1);
    setMode("3d");
  }, [modelUrl]);

  function showImage() {
    setMode("image");
    setReady(false);
    setNote(null);
    setArOpen(false);
  }

  const is3d = mode === "3d";
  // Local renders are white-background PNGs; multiply blends the white into the
  // warm hero canvas without touching hosted product photos.
  const blendsIntoCanvas = imageUrl.startsWith("/fallback/");

  return (
    <div data-hero-showcase={mode} className="motion-card" style={{ animationDelay: "80ms" }}>
      <div
        className={
          is3d
            ? "relative overflow-hidden rounded-[28px] border border-line bg-surface shadow-[0_1px_2px_rgba(28,26,23,0.05),0_24px_60px_rgba(28,26,23,0.08)]"
            : "relative"
        }
      >
        {/* Top-centre badge */}
        <span className="pointer-events-none absolute left-1/2 top-2 z-40 -translate-x-1/2 rounded-full border border-line/70 bg-canvas/90 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink backdrop-blur sm:top-3">
          3D VIEW · ROTATE 360°
        </span>

        {/* Right-middle AR control */}
        <div className="absolute right-2 top-1/2 z-50 -translate-y-1/2 sm:right-4">
          <button
            type="button"
            onClick={() => setArOpen((value) => !value)}
            aria-expanded={arOpen}
            aria-label="AR view"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-canvas/95 px-3 text-[11px] font-semibold text-ink shadow-sm backdrop-blur transition-colors hover:border-bronze"
          >
            <ArIcon className="size-4 text-terracotta-dark" />
            AR View
          </button>

          {arOpen ? (
            <div
              role="status"
              data-ar-popover
              className="motion-panel absolute right-0 top-[calc(100%+0.5rem)] w-60 rounded-2xl border border-line bg-canvas p-3 text-left shadow-xl"
            >
              <p className="text-[11px] leading-relaxed text-muted">
                AR preview is not available in this browser yet. Open the 3D view to rotate the sofa
                instead.
              </p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void open3d()}
                  className="inline-flex min-h-11 items-center rounded-full bg-ink px-3 text-[11px] font-semibold text-canvas"
                >
                  Open 3D view
                </button>
                <button
                  type="button"
                  onClick={() => setArOpen(false)}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-line text-[11px] font-semibold text-ink"
                >
                  Close
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <div className={`relative ${aspectClassName} overflow-hidden`}>
          <div
            aria-hidden
            className="absolute inset-x-10 bottom-2 h-24 rounded-[50%] bg-bronze/10 blur-2xl"
          />

          {/* Static image layer - stays visible until the 3D canvas is ready. */}
          <div
            className={`absolute inset-0 z-10 transition-opacity duration-500 ease-out ${
              is3d && ready ? "pointer-events-none opacity-0" : "opacity-100"
            }`}
          >
            {is3d ? (
              <img
                src={imageUrl}
                alt=""
                width={imageWidth}
                height={imageHeight}
                decoding="async"
                className="size-full object-contain"
              />
            ) : (
              <button
                type="button"
                onClick={() => void open3d()}
                aria-label={`View the furniture in 3D: ${imageAlt}`}
                className="group block size-full cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                <img
                  src={imageUrl}
                  alt=""
                  width={imageWidth}
                  height={imageHeight}
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                  className={`size-full object-contain transition-transform duration-700 ease-out group-hover:scale-[1.015] motion-reduce:transform-none ${
                    blendsIntoCanvas ? "mix-blend-multiply" : ""
                  }`}
                />
              </button>
            )}
          </div>

          {/* Interactive layer */}
          {is3d ? (
            <div
              className={`absolute inset-0 z-20 cursor-grab transition-opacity duration-500 ease-out active:cursor-grabbing ${
                ready ? "opacity-100" : "opacity-0"
              }`}
            >
              <CanvasErrorBoundary
                key={attempt}
                onError={() => {
                  setMode("image");
                  setNote("The 3D view could not load. The furniture render is shown instead.");
                }}
              >
                <HeroCanvas modelUrl={modelUrl} onReady={handleReady} />
              </CanvasErrorBoundary>
              {!ready ? <StageSpinner label="Preparing the 3D model..." /> : null}
            </div>
          ) : null}

          {is3d ? (
            <button
              type="button"
              onClick={showImage}
              aria-label="Back to photo"
              className="absolute bottom-2 right-2 z-40 inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-canvas/95 px-3 text-[11px] font-semibold text-ink shadow-sm backdrop-blur transition-colors hover:border-bronze sm:bottom-4 sm:right-4"
            >
              <PhotoIcon className="size-4" />
              Photo
            </button>
          ) : null}

          {note ? (
            <p
              role="status"
              className="absolute inset-x-3 bottom-3 z-40 rounded-xl border border-line bg-canvas/95 px-3 py-2 text-[11px] leading-relaxed text-muted shadow-sm backdrop-blur"
            >
              {note}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

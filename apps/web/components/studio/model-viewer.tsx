"use client";

import { type DesignDetail, type OptionGroup } from "@furnigrid/contracts";
import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { apiFetch } from "@/lib/api";
import { swatchColor } from "@/lib/desk-materials";
import { formatAdjustment } from "@/lib/price";
import { useStudioStore } from "@/lib/studio-store";

import { AgentPanel } from "./agent-panel";
import type { ViewerApi } from "./desk-canvas";
import { PriceSummary } from "./price-summary";

/**
 * The three.js bundle is large, so the canvas is a separate chunk that is only
 * requested once the preview is actually needed (scrolled into view, or the
 * visitor presses the button). `ssr: false` keeps WebGL out of the server render.
 */
const DeskCanvas = dynamic(() => import("./desk-canvas"), {
  ssr: false,
  loading: () => <ViewerSkeleton label="Loading the 3D engine" />,
});

type Phase = "idle" | "loading" | "ready" | "error";

type ModelViewerProps = {
  productId: string;
  schemaVersion: number;
  modelUrl: string;
  name: string;
  fallbackImageUrl: string;
  optionGroups: OptionGroup[];
  /** When the page was opened from the account area, reopen this design. */
  designId?: string;
};

function detectWebgl(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return false;
    // Browsers cap live contexts; release the probe one immediately.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function ViewerSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-canvas"
    >
      <div className="size-10 animate-pulse rounded-full border-4 border-line border-t-bronze" />
      <p className="text-xs uppercase tracking-[0.18em] text-muted">{label}</p>
    </div>
  );
}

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

function ControlButton({
  onClick,
  children,
  pressed,
}: {
  onClick: () => void;
  children: ReactNode;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-bronze hover:text-ink"
    >
      {children}
    </button>
  );
}

function SelectionChip({ label }: { label: string }) {
  return (
    <span className="rounded-full bg-canvas/90 px-2.5 py-1 text-[11px] font-medium text-ink">
      {label}
    </span>
  );
}

export function ModelViewer({
  productId,
  schemaVersion,
  modelUrl,
  name,
  fallbackImageUrl,
  optionGroups,
  designId,
}: ModelViewerProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [attempt, setAttempt] = useState(0);
  const [showImage, setShowImage] = useState(false);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [designNote, setDesignNote] = useState<string | null>(null);
  const selections = useStudioStore((state) => state.selections);
  const status = useStudioStore((state) => state.status);
  const violations = useStudioStore((state) => state.violations);
  const lastValid = useStudioStore((state) => state.lastValid);
  const init = useStudioStore((state) => state.init);
  const select = useStudioStore((state) => state.select);
  const revert = useStudioStore((state) => state.revert);
  const applyDesign = useStudioStore((state) => state.applyDesign);
  const placeholderRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<ViewerApi | null>(null);

  useEffect(() => {
    init({ productId, schemaVersion, groups: optionGroups });
  }, [init, optionGroups, productId, schemaVersion]);

  // Reopen a saved design once the studio is initialized with this product.
  useEffect(() => {
    if (!designId) return;
    let cancelled = false;

    void (async () => {
      const result = await apiFetch<DesignDetail>(`/api/v1/me/designs/${designId}`);
      if (cancelled) return;

      if (!result.ok) {
        setDesignNote(
          result.status === 401
            ? "Sign in to reopen this saved design."
            : "That saved design could not be opened.",
        );
        return;
      }
      if (result.data.productId !== productId) {
        setDesignNote(`"${result.data.name}" was saved for another piece.`);
        return;
      }
      const latest = result.data.snapshots[0];
      if (!latest) {
        setDesignNote("That design has no saved snapshot yet.");
        return;
      }
      applyDesign(latest.configuration.selections);
      setDesignNote(`Reopened "${result.data.name}". Checking the saved options with the server.`);
    })();

    return () => {
      cancelled = true;
    };
  }, [applyDesign, designId, productId]);

  useEffect(() => {
    setWebgl(detectWebgl());

    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  // Load when the preview scrolls near the viewport, not on page load.
  useEffect(() => {
    if (phase !== "idle" || webgl === false) return;
    const node = placeholderRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setPhase("loading");
      },
      { rootMargin: "240px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [phase, webgl]);

  const onReady = useCallback(() => setPhase("ready"), []);

  const retry = useCallback(() => {
    setAttempt((value) => value + 1);
    setPhase("loading");
  }, []);

  const selectedLabels = optionGroups
    .map((group) => group.options.find((option) => option.key === selections[group.key])?.label)
    .filter((label): label is string => Boolean(label));

  const unavailableReason =
    webgl === false
      ? "This browser does not support WebGL, so the 3D view is switched off."
      : phase === "error"
        ? "The 3D view could not load. The product image is shown instead."
        : null;

  const showCanvas = phase !== "idle" && webgl !== false && !showImage;

  return (
    <figure className="overflow-hidden rounded-[28px] border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
          Interactive 3D preview
        </p>
        <div className="flex flex-wrap gap-2">
          {phase === "ready" ? (
            <>
              <ControlButton onClick={() => apiRef.current?.zoomOut()}>Zoom out</ControlButton>
              <ControlButton onClick={() => apiRef.current?.zoomIn()}>Zoom in</ControlButton>
              <ControlButton onClick={() => apiRef.current?.reset()}>Reset view</ControlButton>
              <ControlButton pressed={showImage} onClick={() => setShowImage((value) => !value)}>
                {showImage ? "Show 3D" : "Show image"}
              </ControlButton>
            </>
          ) : null}
        </div>
      </div>

      <div
        ref={placeholderRef}
        className="relative aspect-[4/3] w-full overflow-hidden bg-canvas sm:aspect-[16/10]"
      >
        {showCanvas ? (
          <CanvasErrorBoundary key={attempt} onError={() => setPhase("error")}>
            <DeskCanvas
              modelUrl={modelUrl}
              selections={selections}
              reducedMotion={reducedMotion}
              apiRef={apiRef}
              onReady={onReady}
            />
          </CanvasErrorBoundary>
        ) : null}

        {phase === "loading" && !showImage ? <ViewerSkeleton label="Loading the 3D model" /> : null}

        {phase === "idle" && webgl !== false ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
            <p className="max-w-sm text-sm leading-relaxed text-muted">
              The 3D viewer loads on demand, so it never weighs down the first paint of this page.
            </p>
            <button
              type="button"
              onClick={() => setPhase("loading")}
              className="rounded-full bg-terracotta px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
            >
              Load the 3D view
            </button>
          </div>
        ) : null}

        {showImage || unavailableReason ? (
          <div className="absolute inset-0">
            <img src={fallbackImageUrl} alt={name} className="size-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-3 bg-ink/75 px-4 py-3 text-xs text-canvas">
              <div>
                <p>{unavailableReason ?? "Static image. The 3D view stays one click away."}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {selectedLabels.map((label) => (
                    <SelectionChip key={label} label={label} />
                  ))}
                </div>
              </div>
              {phase === "error" && webgl !== false ? (
                <button
                  type="button"
                  onClick={retry}
                  className="rounded-full bg-canvas px-3 py-1.5 text-xs font-semibold text-ink"
                >
                  Try again
                </button>
              ) : null}
              {showImage && phase === "ready" ? (
                <button
                  type="button"
                  onClick={() => setShowImage(false)}
                  className="rounded-full bg-canvas px-3 py-1.5 text-xs font-semibold text-ink"
                >
                  Back to 3D
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {optionGroups.length > 0 ? (
        <div className="border-t border-line px-5 py-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
              Try the options
            </p>
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              <span
                role="status"
                className={
                  status === "invalid"
                    ? "text-danger"
                    : status === "valid"
                      ? "text-success"
                      : "text-muted"
                }
              >
                {status === "checking"
                  ? "Checking with the server..."
                  : status === "valid"
                    ? "Checked by the server"
                    : status === "invalid"
                      ? "This combination is not available"
                      : status === "unavailable"
                        ? "Server check unavailable - previewing locally"
                        : ""}
              </span>
              {status === "invalid" && lastValid ? (
                <button
                  type="button"
                  onClick={revert}
                  className="rounded-full border border-line px-2.5 py-1 font-medium text-ink transition-colors hover:border-bronze"
                >
                  Back to the last valid setup
                </button>
              ) : null}
            </div>
          </div>

          {designNote ? (
            <p className="mt-3 text-xs leading-relaxed text-muted">{designNote}</p>
          ) : null}

          {violations
            .filter((violation) => !violation.group)
            .map((violation) => (
              <p
                key={`${violation.code}-${violation.message ?? ""}`}
                role="alert"
                className="mt-3 text-xs text-danger"
              >
                {violation.message ?? violation.code}
              </p>
            ))}

          <div className="mt-4 grid gap-5 md:grid-cols-3">
            {optionGroups.map((group) => {
              const groupViolations = violations.filter(
                (violation) => violation.group === group.key,
              );
              const errorId = `options-${group.key}-error`;

              return (
                <fieldset key={group.key}>
                  <legend className="text-xs font-semibold text-ink">{group.label}</legend>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {group.options.map((option) => {
                      const checked = selections[group.key] === option.key;
                      const swatch = swatchColor(option.key);
                      const adjustment = formatAdjustment(option.priceAdjustment.amountMinor);
                      const blocked = groupViolations.some(
                        (violation) => violation.option === option.key,
                      );

                      return (
                        <label key={option.id} className="cursor-pointer">
                          <input
                            type="radio"
                            name={`preview-${group.key}`}
                            value={option.key}
                            checked={checked}
                            aria-invalid={blocked || undefined}
                            aria-describedby={blocked ? errorId : undefined}
                            onChange={() => select(group.key, option.key)}
                            className="peer sr-only"
                          />
                          <span
                            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus ${
                              checked
                                ? blocked
                                  ? "border-danger bg-danger text-canvas"
                                  : "border-ink bg-ink text-canvas"
                                : "border-line bg-surface text-muted hover:border-bronze hover:text-ink"
                            }`}
                          >
                            {swatch ? (
                              <span
                                className={`size-3 rounded-full border ${checked ? "border-white/30" : "border-black/10"}`}
                                style={{ backgroundColor: swatch }}
                                aria-hidden
                              />
                            ) : null}
                            {option.label}
                            {adjustment ? (
                              <span className={checked ? "text-canvas/70" : "text-muted"}>
                                {adjustment}
                              </span>
                            ) : null}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  {groupViolations.length > 0 ? (
                    <p
                      id={errorId}
                      role="alert"
                      className="mt-2 text-xs leading-relaxed text-danger"
                    >
                      {groupViolations
                        .map((violation) => violation.message ?? violation.code)
                        .join(" ")}
                    </p>
                  ) : null}
                </fieldset>
              );
            })}
          </div>

          <p className="mt-4 text-[11px] leading-relaxed text-muted">
            Adjustments are the real PKR option prices. The total is calculated by the server from
            the catalogue price rule, never in the browser - nothing is charged here.
          </p>

          <PriceSummary />
          <AgentPanel productId={productId} schemaVersion={schemaVersion} />
        </div>
      ) : null}

      <figcaption className="border-t border-line px-5 py-3 text-xs leading-relaxed text-muted">
        Drag to orbit, scroll to zoom. Keyboard users can use the zoom and reset buttons. The model
        is the real seeded GLB (70 KB), loaded lazily.
      </figcaption>
    </figure>
  );
}

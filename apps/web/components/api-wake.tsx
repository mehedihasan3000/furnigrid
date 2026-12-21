"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Render Free sleeps after ~15 minutes without traffic, and the first request
 * of a visit then waits 30-60 s for the instance to boot. This probe is
 * mounted in the root layout so *any* entry route starts the wake-up as soon as
 * the app loads: it never blocks rendering, keeps retrying with backoff while
 * the API starts, and refreshes the server components once the API answers so a
 * page rendered during the cold start swaps its "not reachable" state for real
 * data instead of asking the visitor to reload.
 */

const HEALTH_PATH = "/api/v1/health";
/** A warm API answers in a few hundred ms, so a short first probe is enough. */
const FIRST_PROBE_TIMEOUT_MS = 4_000;
/** While waking, wait longer per attempt instead of hammering the service. */
const RETRY_PROBE_TIMEOUT_MS = 15_000;
const RETRY_DELAYS_MS = [1_500, 2_000, 3_000, 4_000, 5_000, 6_000, 8_000, 10_000] as const;

type WakeState = "probing" | "awake" | "waking" | "unreachable";

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

/** Any JSON body from the API means the instance is up, even if the DB is down. */
async function probe(timeoutMs: number, signal: AbortSignal): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });

  try {
    const response = await fetch(HEALTH_PATH, {
      cache: "no-store",
      headers: { accept: "application/json" },
      signal: controller.signal,
    });
    // /health answers 200 (ok) or 503 (degraded); both prove the API is awake.
    const body = (await response.json()) as { status?: string } | null;
    return body?.status === "ok" || body?.status === "degraded";
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}

export function ApiWake() {
  const router = useRouter();
  const [state, setState] = useState<WakeState>("probing");
  const [attempt, setAttempt] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);

  const run = useCallback(
    async (signal: AbortSignal, wasCold: boolean) => {
      // Once the banner has shown, the server components may hold their
      // "not reachable" state; the first successful probe must re-render them.
      let needsRefresh = wasCold;

      for (let index = 0; index <= RETRY_DELAYS_MS.length; index += 1) {
        if (signal.aborted) return;
        const awake = await probe(
          index === 0 ? FIRST_PROBE_TIMEOUT_MS : RETRY_PROBE_TIMEOUT_MS,
          signal,
        );
        if (signal.aborted) return;

        if (awake) {
          setState("awake");
          if (needsRefresh) router.refresh();
          return;
        }

        needsRefresh = true;
        setState("waking");
        setAttempt(index + 1);
        if (index < RETRY_DELAYS_MS.length) {
          await sleep(RETRY_DELAYS_MS[index], signal);
        }
      }
      if (!signal.aborted) setState("unreachable");
    },
    [router],
  );

  const start = useCallback(
    (initial: WakeState) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      setState(initial);
      setAttempt(0);
      // A manual Retry always follows a failed probe, so it must refresh too.
      void run(controller.signal, initial === "waking");
    },
    [run],
  );

  useEffect(() => {
    start("probing");
    return () => controllerRef.current?.abort();
  }, [start]);

  // Warm loads never show anything: the first probe succeeds and the banner
  // stays unmounted, so it cannot shift layout or steal focus.
  if (state === "probing" || state === "awake") return null;

  const failed = state === "unreachable";

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
      <div
        role="status"
        aria-live="polite"
        data-api-wake={state}
        className="motion-panel pointer-events-auto flex max-w-md flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-line bg-surface px-4 py-3 shadow-lg"
      >
        <span
          className={`size-2.5 shrink-0 rounded-full ${
            failed ? "bg-danger" : "animate-pulse bg-bronze motion-reduce:animate-none"
          }`}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">
            {failed ? "The studio is not responding." : "Waking the studio…"}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            {failed
              ? "Check your connection and try again - nothing you entered was lost."
              : "The free API is starting up. This can take up to a minute, and this page updates itself when it is ready."}
          </p>
        </div>
        {failed ? (
          <button
            type="button"
            onClick={() => start("waking")}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-ink px-4 text-sm font-semibold text-canvas transition-colors hover:bg-forest"
          >
            Retry
          </button>
        ) : (
          <p className="text-xs tabular-nums text-muted" aria-hidden>
            attempt {attempt}
          </p>
        )}
      </div>
    </div>
  );
}

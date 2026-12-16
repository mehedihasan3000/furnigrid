"use client";

import { useEffect, useState } from "react";

type Health = {
  status: "ok" | "degraded";
  db: "up" | "down" | "unconfigured";
  version: string;
  uptimeSeconds: number;
  checkedInMs: number;
};

const DB_LABEL: Record<Health["db"], string> = {
  up: "Database connected",
  down: "Database unreachable",
  unconfigured: "Database not configured yet",
};

const DB_DOT: Record<Health["db"], string> = {
  up: "bg-emerald-500",
  down: "bg-rose-500",
  unconfigured: "bg-amber-500",
};

export function ApiStatus() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/v1/health", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = (await response.json()) as Health;
        setHealth(body);
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setError("The API is not responding. Start it with `pnpm dev`.");
      });

    return () => controller.abort();
  }, []);

  return (
    <aside className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">System check</h2>

      <div className="mt-4 flex items-center gap-3">
        <span
          className={`size-2.5 rounded-full ${
            error ? "bg-rose-500" : health ? DB_DOT[health.db] : "bg-stone-300"
          }`}
          aria-hidden
        />
        <div>
          <p className="text-sm font-medium">
            {error ?? (health ? DB_LABEL[health.db] : "Checking the API…")}
          </p>
          <p className="text-xs text-stone-500">
            {health
              ? `API v${health.version} · ${health.uptimeSeconds}s uptime · ${health.checkedInMs}ms check`
              : "Through the same-origin proxy at /api/v1"}
          </p>
        </div>
      </div>

      <dl className="mt-6 space-y-3 border-t border-stone-100 pt-5 text-sm">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-stone-500">Web</dt>
          <dd className="font-medium">Next.js 16 · App Router</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-stone-500">API</dt>
          <dd className="font-medium">Express 5 · Render Free</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-stone-500">Database</dt>
          <dd className="font-medium">Neon Free · PostgreSQL</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-stone-500">Assistant</dt>
          <dd className="font-medium">Groq · gpt-oss-120b</dd>
        </div>
      </dl>

      <p className="mt-6 rounded-lg bg-stone-50 p-3 text-xs leading-relaxed text-stone-600">
        The seeded catalogue is live on Neon Free. Sign in with a seeded account to check the
        session cookie and the customer/admin boundary;{" "}
        <code className="font-mono">pnpm catalogue:verify</code> re-checks the public catalogue.
      </p>
    </aside>
  );
}

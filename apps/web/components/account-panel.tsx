"use client";

import type { MeResponse } from "@furnigrid/contracts";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { apiFetch } from "@/lib/api";

type State =
  | { phase: "loading" }
  | { phase: "anonymous" }
  | { phase: "ready"; me: MeResponse }
  | { phase: "error"; message: string };

const dateFormatter = new Intl.DateTimeFormat("en-PK", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function AccountPanel() {
  const [state, setState] = useState<State>({ phase: "loading" });
  const [signingOut, setSigningOut] = useState(false);

  const load = useCallback(async () => {
    const result = await apiFetch<MeResponse>("/api/v1/me");
    if (result.ok) {
      setState({ phase: "ready", me: result.data });
      return;
    }
    if (result.status === 401) {
      setState({ phase: "anonymous" });
      return;
    }
    setState({ phase: "error", message: result.message });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSignOut() {
    setSigningOut(true);
    await apiFetch("/api/v1/auth/sign-out", { method: "POST" });
    setSigningOut(false);
    setState({ phase: "anonymous" });
  }

  if (state.phase === "loading") {
    return (
      <div
        role="status"
        className="motion-card rounded-2xl border border-line bg-surface p-6 text-sm text-muted shadow-sm"
      >
        Checking your session...
      </div>
    );
  }

  if (state.phase === "anonymous") {
    return (
      <div className="motion-card rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
        <h1 className="font-display text-3xl font-medium tracking-tight text-ink">
          You are signed out
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          <code className="font-mono">GET /api/v1/me</code> returned{" "}
          <code className="font-mono">401 UNAUTHENTICATED</code>, which is the expected response
          without a session cookie.
        </p>
        <Link
          href="/login"
          className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-terracotta px-4 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (state.phase === "error") {
    return (
      <div
        role="alert"
        className="motion-card rounded-2xl border border-danger/30 bg-danger/5 p-6 text-sm text-danger"
      >
        {state.message}
      </div>
    );
  }

  const { me } = state;
  const isAdmin = me.user.role === "ADMIN";

  return (
    <div className="space-y-6">
      <div
        className="motion-card rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8"
        style={{ animationDelay: "0ms" }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-terracotta-dark">
              Signed in
            </p>
            <h1 className="mt-2 break-words font-display text-3xl font-medium tracking-tight text-ink">
              {me.user.name}
            </h1>
            <p className="mt-1 break-all text-sm text-muted">{me.user.email}</p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              isAdmin ? "bg-terracotta/10 text-terracotta-dark" : "bg-canvas text-muted"
            }`}
          >
            {me.user.role}
          </span>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-line pt-5 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Workspace</dt>
            <dd className="font-medium">
              {me.workspace.name} <span className="text-muted">({me.workspace.currency})</span>
            </dd>
          </div>
          <div>
            <dt className="text-muted">Session expires</dt>
            <dd className="font-medium">{dateFormatter.format(new Date(me.session.expiresAt))}</dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-danger/50 hover:text-danger disabled:opacity-60"
          >
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
          <Link
            href="/account/designs"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-terracotta px-4 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
          >
            Your saved designs
          </Link>
          <Link
            href="/account/quotes"
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-bronze hover:text-ink"
          >
            Your quote requests
          </Link>
          <Link
            href="/admin"
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-bronze hover:text-ink"
          >
            Open admin area
          </Link>
        </div>
      </div>

      <div
        className="motion-card rounded-2xl border border-line bg-surface p-6 text-sm leading-relaxed text-muted shadow-sm"
        style={{ animationDelay: "40ms" }}
      >
        <p className="font-medium text-ink">Try the role boundary</p>
        <p className="mt-1.5">
          {isAdmin
            ? "As an admin you can read the overview. Sign in as the demo customer to see the same URL return 403 FORBIDDEN."
            : "The admin area calls /api/v1/admin/overview. As a customer the API rejects it with 403 FORBIDDEN before any data is read."}
        </p>
      </div>
    </div>
  );
}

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
      <div className="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-500 shadow-sm">
        Checking your session…
      </div>
    );
  }

  if (state.phase === "anonymous") {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight text-brand-900">You are signed out</h1>
        <p className="mt-2 text-sm leading-relaxed text-stone-600">
          <code className="font-mono">GET /api/v1/me</code> returned{" "}
          <code className="font-mono">401 UNAUTHENTICATED</code>, which is the expected response
          without a session cookie.
        </p>
        <Link
          href="/login"
          className="mt-6 inline-flex rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-900"
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (state.phase === "error") {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
        {state.message}
      </div>
    );
  }

  const { me } = state;
  const isAdmin = me.user.role === "ADMIN";

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
              Signed in
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-brand-900">
              {me.user.name}
            </h1>
            <p className="mt-1 text-sm text-stone-600">{me.user.email}</p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              isAdmin ? "bg-brand-100 text-brand-700" : "bg-stone-100 text-stone-600"
            }`}
          >
            {me.user.role}
          </span>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-stone-100 pt-5 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-stone-500">Workspace</dt>
            <dd className="font-medium">
              {me.workspace.name} <span className="text-stone-500">({me.workspace.currency})</span>
            </dd>
          </div>
          <div>
            <dt className="text-stone-500">Session expires</dt>
            <dd className="font-medium">{dateFormatter.format(new Date(me.session.expiresAt))}</dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:border-rose-300 hover:text-rose-700 disabled:opacity-60"
          >
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
          <Link
            href="/account/designs"
            className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-900"
          >
            Your saved designs
          </Link>
          <Link
            href="/account/quotes"
            className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:border-brand-300 hover:text-brand-700"
          >
            Your quote requests
          </Link>
          <Link
            href="/admin"
            className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:border-brand-300 hover:text-brand-700"
          >
            Open admin area
          </Link>
        </div>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 text-sm leading-relaxed text-stone-600 shadow-sm">
        <p className="font-medium text-stone-900">Try the role boundary</p>
        <p className="mt-1.5">
          {isAdmin
            ? "As an admin you can read the overview. Sign in as the demo customer to see the same URL return 403 FORBIDDEN."
            : "The admin area calls /api/v1/admin/overview. As a customer the API rejects it with 403 FORBIDDEN before any data is read."}
        </p>
      </div>
    </div>
  );
}

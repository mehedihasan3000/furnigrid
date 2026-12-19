"use client";

import type { AdminAnalyticsSummary, AdminOverview, MeResponse } from "@furnigrid/contracts";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { apiFetch } from "@/lib/api";

import { DashboardShell, type DashboardNavItem, type DashboardUser } from "./dashboard-shell";
import { IconBox, IconChart, IconFileText } from "./icons";

const nav: DashboardNavItem[] = [
  { href: "/admin", label: "Overview", icon: IconChart, exact: true },
  { href: "/admin/quotes", label: "Quote requests", icon: IconFileText },
  { href: "/admin/products", label: "Catalogue", icon: IconBox },
];

export type AdminDashboardData = {
  overview: AdminOverview;
  analytics: AdminAnalyticsSummary;
  user: DashboardUser | null;
  refresh: () => Promise<void>;
};

const AdminDashboardContext = createContext<AdminDashboardData | null>(null);

export function useAdminDashboard() {
  const value = useContext(AdminDashboardContext);
  if (!value) throw new Error("useAdminDashboard must be used inside AdminDashboardLayout");
  return value;
}

type State =
  | { phase: "loading" }
  | { phase: "anonymous" }
  | { phase: "forbidden" }
  | { phase: "error"; message: string }
  | { phase: "ready"; overview: AdminOverview; analytics: AdminAnalyticsSummary };

/**
 * Authorization gate and shared shell for every /admin route. The role check
 * is the real API call (`GET /admin/overview`), so the UI never decides access
 * from a cookie it parsed itself.
 */
export function AdminDashboardLayout({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ phase: "loading" });
  const [user, setUser] = useState<DashboardUser | null>(null);

  const load = useCallback(async () => {
    setState({ phase: "loading" });
    const [overview, analytics, me] = await Promise.all([
      apiFetch<AdminOverview>("/api/v1/admin/overview"),
      apiFetch<AdminAnalyticsSummary>("/api/v1/admin/analytics/summary"),
      apiFetch<MeResponse>("/api/v1/me"),
    ]);

    if (me.ok) {
      setUser({
        name: me.data.user.name,
        email: me.data.user.email,
        role: me.data.user.role,
      });
    }

    if (!overview.ok) {
      if (overview.status === 401) {
        setState({ phase: "anonymous" });
        return;
      }
      if (overview.status === 403) {
        setState({ phase: "forbidden" });
        return;
      }
      setState({ phase: "error", message: overview.message });
      return;
    }
    if (!analytics.ok) {
      setState({ phase: "error", message: analytics.message });
      return;
    }
    setState({ phase: "ready", overview: overview.data, analytics: analytics.data });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = useCallback(async () => {
    const [overview, analytics] = await Promise.all([
      apiFetch<AdminOverview>("/api/v1/admin/overview"),
      apiFetch<AdminAnalyticsSummary>("/api/v1/admin/analytics/summary"),
    ]);
    if (overview.ok && analytics.ok) {
      setState({ phase: "ready", overview: overview.data, analytics: analytics.data });
    }
  }, []);

  if (state.phase === "loading") {
    return (
      <main id="main" className="grid min-h-dvh place-items-center bg-canvas px-4">
        <div role="status" className="flex flex-col items-center gap-4 text-center">
          <span className="grid size-11 place-items-center rounded-2xl bg-forest text-sm font-bold text-white">
            FG
          </span>
          <div className="size-8 animate-pulse rounded-full border-4 border-line border-t-bronze" />
          <h1 className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
            Admin workspace
          </h1>
        </div>
      </main>
    );
  }

  if (state.phase === "anonymous") {
    return (
      <Gate>
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-terracotta-dark">
          Staff only
        </p>
        <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-ink">
          Admin workspace
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
          This area requires a signed-in session with the ADMIN role. Sign in with the seeded admin
          account to manage pricing and quote requests.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
          >
            Sign in
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-line px-5 text-sm font-semibold text-ink transition-colors hover:border-bronze"
          >
            Back to storefront
          </Link>
        </div>
      </Gate>
    );
  }

  if (state.phase === "forbidden") {
    return (
      <Gate>
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-danger">
          403 Forbidden
        </p>
        <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-ink">
          Customers cannot open the admin workspace
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
          You are signed in with the CUSTOMER role. The API rejected the admin overview in
          middleware, before any query ran - the role boundary working as designed.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/account"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-line px-5 text-sm font-semibold text-ink transition-colors hover:border-bronze"
          >
            Back to account
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark"
          >
            Sign in as admin
          </Link>
        </div>
      </Gate>
    );
  }

  if (state.phase === "error") {
    return (
      <Gate>
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
        <button
          type="button"
          onClick={() => void load()}
          className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full border border-line px-4 text-sm font-semibold text-ink transition-colors hover:border-bronze"
        >
          Try again
        </button>
      </Gate>
    );
  }

  return (
    <AdminDashboardContext.Provider
      value={{ overview: state.overview, analytics: state.analytics, user, refresh }}
    >
      <DashboardShell variant="admin" nav={nav} user={user}>
        {children}
      </DashboardShell>
    </AdminDashboardContext.Provider>
  );
}

function Gate({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-xl rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-8">
        {children}
      </div>
    </main>
  );
}

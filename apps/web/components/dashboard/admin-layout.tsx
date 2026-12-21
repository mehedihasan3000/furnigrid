"use client";

import type { AdminAnalyticsSummary, AdminOverview } from "@furnigrid/contracts";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { AuthLoading } from "@/components/auth-loading";
import { apiFetch } from "@/lib/api";
import { loginHref } from "@/lib/auth-routes";
import { useAuth } from "@/lib/auth-context";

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
 * Authorization gate and shared shell for every /admin route. Anonymous
 * visitors are redirected to /login (keeping their destination); the role
 * check is still the real API call (`GET /admin/overview`), so the UI never
 * decides access from a cookie it parsed itself.
 */
export function AdminDashboardLayout({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [state, setState] = useState<State>({ phase: "loading" });
  const [switching, setSwitching] = useState(false);

  // The gate is shown to a signed-in customer, and /login sends authenticated
  // visitors straight to the dashboard - so switching to an admin account has
  // to end the current session before opening the sign-in form.
  async function signInAsAdmin() {
    setSwitching(true);
    await apiFetch("/api/v1/auth/sign-out", { method: "POST" });
    window.location.assign(loginHref(pathname));
  }

  const load = useCallback(async () => {
    setState({ phase: "loading" });
    const [overview, analytics] = await Promise.all([
      apiFetch<AdminOverview>("/api/v1/admin/overview"),
      apiFetch<AdminAnalyticsSummary>("/api/v1/admin/analytics/summary"),
    ]);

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
    if (status === "authenticated") void load();
  }, [status, load]);

  useEffect(() => {
    if (status === "anonymous" || state.phase === "anonymous") {
      router.replace(loginHref(pathname));
    }
  }, [status, state.phase, pathname, router]);

  const refresh = useCallback(async () => {
    const [overview, analytics] = await Promise.all([
      apiFetch<AdminOverview>("/api/v1/admin/overview"),
      apiFetch<AdminAnalyticsSummary>("/api/v1/admin/analytics/summary"),
    ]);
    if (overview.ok && analytics.ok) {
      setState({ phase: "ready", overview: overview.data, analytics: analytics.data });
    }
  }, []);

  const redirecting = status === "anonymous" || state.phase === "anonymous";
  if (status === "loading" || redirecting || state.phase === "loading") {
    return (
      <AuthLoading
        fullScreen
        label={
          redirecting
            ? "Taking you to sign in..."
            : status === "loading"
              ? "Checking your session..."
              : "Loading the admin workspace..."
        }
      />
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
          <button
            type="button"
            disabled={switching}
            onClick={() => void signInAsAdmin()}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark disabled:opacity-60"
          >
            {switching ? "Signing out..." : "Sign in as admin"}
          </button>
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

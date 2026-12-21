"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, type ReactNode } from "react";

import { AuthLoading } from "@/components/auth-loading";
import { loginHref } from "@/lib/auth-routes";
import { useAuth } from "@/lib/auth-context";

import { DashboardShell, type DashboardNavItem, type DashboardUser } from "./dashboard-shell";
import { IconFileText, IconHome, IconLayers } from "./icons";

const nav: DashboardNavItem[] = [
  { href: "/account", label: "Overview", icon: IconHome, exact: true },
  { href: "/account/designs", label: "Saved designs", icon: IconLayers },
  { href: "/account/quotes", label: "Quote requests", icon: IconFileText },
];

const DashboardUserContext = createContext<DashboardUser | null>(null);

export function useDashboardUser() {
  return useContext(DashboardUserContext);
}

/**
 * Shell for every /account route. The session is verified through the shared
 * AuthProvider (`GET /api/v1/me`); anonymous visitors are sent to /login with
 * the route they wanted so they land back here after signing in.
 */
export function CustomerDashboardLayout({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (status === "anonymous") {
      router.replace(loginHref(pathname));
    }
  }, [status, pathname, router]);

  if (status !== "authenticated" || !user) {
    return (
      <AuthLoading
        fullScreen
        label={status === "anonymous" ? "Taking you to sign in..." : "Checking your account..."}
      />
    );
  }

  return (
    <DashboardUserContext.Provider value={user}>
      <DashboardShell variant="customer" nav={nav} user={user}>
        {children}
      </DashboardShell>
    </DashboardUserContext.Provider>
  );
}

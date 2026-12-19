"use client";

import type { MeResponse } from "@furnigrid/contracts";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { apiFetch } from "@/lib/api";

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

/** Shell for every /account route; the pages themselves handle 401 states. */
export function CustomerDashboardLayout({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<DashboardUser | null>(null);

  useEffect(() => {
    let cancelled = false;
    void apiFetch<MeResponse>("/api/v1/me").then((result) => {
      if (cancelled || !result.ok) return;
      setUser({
        name: result.data.user.name,
        email: result.data.user.email,
        role: result.data.user.role,
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <DashboardUserContext.Provider value={user}>
      <DashboardShell variant="customer" nav={nav} user={user}>
        {children}
      </DashboardShell>
    </DashboardUserContext.Provider>
  );
}

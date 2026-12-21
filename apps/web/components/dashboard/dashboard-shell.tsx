"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";

import { apiFetch } from "@/lib/api";

import {
  IconArrowUpRight,
  IconChart,
  IconClose,
  IconLogOut,
  IconMenu,
  IconSparkles,
  IconStore,
} from "./icons";
import { ThemeToggle } from "./theme-toggle";

export type DashboardVariant = "customer" | "admin";

export type DashboardUser = { name: string; email: string; role: string };

export type DashboardNavItem = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  /** Only highlight on the exact route (used for the overview entry). */
  exact?: boolean;
};

type DashboardShellProps = {
  variant: DashboardVariant;
  nav: DashboardNavItem[];
  user: DashboardUser | null;
  children: ReactNode;
};

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

/**
 * Shared chrome for the customer and admin areas.
 *
 * Both variants use the same spacing, type scale, and component language, but
 * the customer sidebar leads with studio actions while the admin sidebar reads
 * as an operations console. The public site header/footer are hidden on these
 * routes by SiteChrome, so the dashboard owns the full viewport.
 */
export function DashboardShell({ variant, nav, user, children }: DashboardShellProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem("furnigrid-theme") === "dark") setTheme("dark");
    } catch {
      // Storage can be unavailable; light remains the safe default.
    }
  }, []);

  // The palette tokens resolve on <html>, so the dashboard scopes dark mode by
  // owning the attribute for its lifetime and removing it on unmount.
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.dataset.theme = "dark";
    else delete root.dataset.theme;
    return () => {
      delete root.dataset.theme;
    };
  }, [theme]);

  function toggleTheme() {
    setTheme((previous) => {
      const next = previous === "dark" ? "light" : "dark";
      try {
        localStorage.setItem("furnigrid-theme", next);
      } catch {
        // The toggle still applies for this page.
      }
      return next;
    });
  }

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        menuButtonRef.current?.focus();
      }
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function signOut() {
    setSigningOut(true);
    await apiFetch("/api/v1/auth/sign-out", { method: "POST" });
    // A full load resets the shared session state and every client cache, so
    // signing out cannot race the protected-route guard into `?next=`.
    window.location.assign("/login");
  }

  function isActive(item: DashboardNavItem) {
    if (item.exact) return pathname === item.href;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }

  const active = nav.find(isActive);
  const isAdmin = variant === "admin";
  const accentText = isAdmin ? "text-bronze" : "text-terracotta-dark";
  const accentBar = isAdmin ? "bg-bronze" : "bg-terracotta";

  function sidebarContent() {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex items-center justify-between px-5 pb-5 pt-6">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2.5"
            aria-label="FurniGrid home"
          >
            <span
              aria-hidden
              className={`grid size-8 place-items-center rounded-xl text-white ${
                isAdmin ? "bg-forest" : "bg-terracotta"
              }`}
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="size-4">
                <rect x="3" y="3" width="8" height="8" rx="2" />
                <rect x="13" y="3" width="8" height="8" rx="2" opacity="0.65" />
                <rect x="3" y="13" width="8" height="8" rx="2" opacity="0.65" />
                <rect x="13" y="13" width="8" height="8" rx="2" />
              </svg>
            </span>
            <span className="font-display text-xl font-semibold tracking-tight text-ink">
              FurniGrid
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="inline-flex size-11 items-center justify-center rounded-full border border-line text-ink lg:hidden"
            aria-label="Close menu"
          >
            <IconClose className="size-5" />
          </button>
        </div>

        <div className="px-5 pb-4">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border border-line bg-canvas px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink`}
          >
            <span aria-hidden className={`size-1.5 rounded-full ${accentBar}`} />
            {isAdmin ? "Staff workspace" : "Studio account"}
          </span>
        </div>

        <nav
          aria-label={isAdmin ? "Admin dashboard" : "Account dashboard"}
          className="min-h-0 flex-1 overflow-y-auto px-3"
        >
          <p className="px-3 pb-2 pt-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
            {isAdmin ? "Management" : "Your studio"}
          </p>
          <ul className="space-y-1">
            {nav.map((item) => {
              const itemActive = isActive(item);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={itemActive ? "page" : undefined}
                    className={`relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm transition-colors ${
                      itemActive
                        ? "bg-canvas font-semibold text-ink"
                        : "text-muted hover:bg-canvas/70 hover:text-ink"
                    }`}
                  >
                    {itemActive ? (
                      <span
                        aria-hidden
                        className={`absolute inset-y-2 left-0 w-0.5 rounded-full ${accentBar}`}
                      />
                    ) : null}
                    <Icon className={`size-[18px] ${itemActive ? accentText : ""}`} />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="px-3 pb-3">
          <div className="rounded-2xl border border-line bg-linear-to-br from-terracotta/10 via-transparent to-bronze/10 p-4">
            {isAdmin ? (
              <IconChart className="size-5 text-bronze" />
            ) : (
              <IconSparkles className="size-5 text-terracotta-dark" />
            )}
            <p className="mt-2 text-xs font-semibold text-ink">
              {isAdmin ? "Role-checked by the API" : "Priced by the server"}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              {isAdmin
                ? "Admin routes are authorized server-side before any query runs."
                : "Every estimate is calculated in integer paisa and frozen when you save or request a quote."}
            </p>
          </div>
        </div>

        <div className="space-y-2 border-t border-line p-3">
          <Link
            href="/"
            className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-muted transition-colors hover:bg-canvas/70 hover:text-ink"
          >
            <IconStore className="size-[18px]" />
            Storefront
            <IconArrowUpRight className="ml-auto size-4" />
          </Link>
          <button
            type="button"
            onClick={() => void signOut()}
            disabled={signingOut}
            className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm text-muted transition-colors hover:bg-danger/5 hover:text-danger disabled:opacity-60"
          >
            <IconLogOut className="size-[18px]" />
            {signingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <div className="lg:grid lg:min-h-dvh lg:grid-cols-[17.5rem_minmax(0,1fr)]">
        <aside className="sticky top-0 hidden h-dvh border-r border-line bg-surface/80 lg:block">
          {sidebarContent()}
        </aside>

        <div className="flex min-h-dvh min-w-0 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur sm:px-6">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setOpen(true)}
              aria-expanded={open}
              aria-controls="dashboard-mobile-nav"
              aria-label="Open dashboard menu"
              className="inline-flex size-11 items-center justify-center rounded-full border border-line bg-surface text-ink lg:hidden"
            >
              <IconMenu className="size-5" />
            </button>

            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                {isAdmin ? "Admin" : "Account"}
              </p>
              <p className="truncate text-sm font-semibold text-ink">
                {active?.label ?? (isAdmin ? "Workspace" : "Your studio")}
              </p>
            </div>

            <div className="ml-auto flex items-center gap-2">
              <ThemeToggle theme={theme} onToggle={toggleTheme} />
              {user ? (
                <div className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-3">
                  <span
                    aria-hidden
                    className={`grid size-9 place-items-center rounded-full text-xs font-bold ${
                      isAdmin ? "bg-forest text-white" : "bg-terracotta/10 text-terracotta-dark"
                    }`}
                  >
                    {initialsOf(user.name)}
                  </span>
                  <span className="hidden min-w-0 sm:block">
                    <span className="block max-w-36 truncate text-xs font-semibold text-ink">
                      {user.name}
                    </span>
                    <span className="block text-[10px] uppercase tracking-[0.12em] text-muted">
                      {user.role}
                    </span>
                  </span>
                </div>
              ) : null}
            </div>
          </header>

          <main
            id="main"
            className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
          >
            {children}
          </main>
        </div>
      </div>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-ink/40 backdrop-blur-sm"
          />
          <div
            id="dashboard-mobile-nav"
            className="motion-panel absolute inset-y-0 left-0 w-[min(19rem,88vw)] border-r border-line bg-surface shadow-2xl"
          >
            {sidebarContent()}
          </div>
        </div>
      ) : null}
    </div>
  );
}

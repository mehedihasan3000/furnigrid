"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { dashboardFor } from "@/lib/auth-routes";
import { useAuth } from "@/lib/auth-context";

const links = [
  { href: "/collections", label: "Collections" },
  { href: "/#how-it-works", label: "How it works" },
] as const;

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const { status, user } = useAuth();
  const dashboardHref = dashboardFor(user);

  // A route change (including back/forward) should never leave the drawer open.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        // Return focus to the control that opened the drawer.
        menuButtonRef.current?.focus();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-canvas/90 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6 sm:py-4">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center font-display text-xl font-semibold tracking-tight text-ink"
          aria-label="FurniGrid home"
        >
          FurniGrid
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-6 text-sm md:flex lg:gap-8">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="inline-flex min-h-11 items-center text-muted transition-colors hover:text-ink"
            >
              {link.label}
            </Link>
          ))}
          {status === "loading" ? (
            <span aria-hidden className="inline-flex min-h-11 items-center">
              <span className="h-3 w-14 animate-pulse rounded-full bg-line" />
            </span>
          ) : status === "authenticated" ? (
            <Link
              href={dashboardHref}
              className="inline-flex min-h-11 items-center text-muted transition-colors hover:text-ink"
            >
              Dashboard
            </Link>
          ) : (
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center text-muted transition-colors hover:text-ink"
            >
              Sign in
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/collections"
            className="hidden min-h-11 items-center justify-center rounded-full bg-terracotta px-4 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark sm:inline-flex"
          >
            Explore collection
          </Link>
          <button
            ref={menuButtonRef}
            type="button"
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((value) => !value)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-line px-4 text-sm font-medium text-ink md:hidden"
          >
            {open ? "Close" : "Menu"}
          </button>
        </div>
      </div>

      {open ? (
        <nav
          id="mobile-nav"
          aria-label="Main"
          className="motion-panel border-t border-line bg-surface md:hidden"
        >
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-4 py-4 text-sm sm:px-6">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-2 py-3 text-ink transition-colors hover:bg-canvas"
              >
                {link.label}
              </Link>
            ))}
            {status === "loading" ? (
              <span aria-hidden className="flex min-h-11 items-center px-2 py-3">
                <span className="h-3 w-14 animate-pulse rounded-full bg-line" />
              </span>
            ) : status === "authenticated" ? (
              <Link
                href={dashboardHref}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-2 py-3 text-ink transition-colors hover:bg-canvas"
              >
                Dashboard
              </Link>
            ) : (
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center rounded-lg px-2 py-3 text-ink transition-colors hover:bg-canvas"
              >
                Sign in
              </Link>
            )}
            <Link
              href="/collections"
              onClick={() => setOpen(false)}
              className="mt-2 inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-4 py-2.5 text-center font-semibold text-white transition-colors hover:bg-terracotta-dark"
            >
              Explore collection
            </Link>
          </div>
        </nav>
      ) : null}
    </header>
  );
}

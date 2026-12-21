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

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function ArrowIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

function ChevronIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="m9 5 7 7-7 7" />
    </svg>
  );
}

/** Desktop nav link with a hover/active underline that grows from the left. */
function NavLink({
  href,
  label,
  active,
  onClick,
}: {
  href: string;
  label: string;
  active: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`group inline-flex min-h-11 items-center text-sm transition-colors duration-200 ${
        active ? "text-ink" : "text-muted hover:text-ink"
      }`}
    >
      <span className="relative">
        {label}
        <span
          aria-hidden
          className={`absolute -bottom-1 left-0 h-px w-full origin-left bg-terracotta transition-transform duration-300 ease-out motion-reduce:transition-none ${
            active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"
          }`}
        />
      </span>
    </Link>
  );
}

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const { status, user } = useAuth();
  const dashboardHref = dashboardFor(user);
  const collectionsActive = pathname === "/collections" || pathname.startsWith("/collections/");

  // The header keeps its height; only the surface, border, and shadow respond
  // to scroll so nothing below it shifts.
  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 8);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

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

  const authLink =
    status === "loading" ? (
      <span aria-hidden className="inline-flex min-h-11 items-center">
        <span className="h-3 w-14 animate-pulse rounded-full bg-line" />
      </span>
    ) : status === "authenticated" && user ? (
      <Link
        href={dashboardHref}
        className="group inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface/80 py-1 pl-1 pr-3 text-xs font-semibold text-ink transition-colors hover:border-bronze"
      >
        <span
          aria-hidden
          className="grid size-8 place-items-center rounded-full bg-terracotta/10 text-[10px] font-bold uppercase text-terracotta-dark"
        >
          {initialsOf(user.name)}
        </span>
        Dashboard
      </Link>
    ) : (
      <Link
        href="/login"
        className="group inline-flex min-h-11 items-center text-sm text-muted transition-colors duration-200 hover:text-ink"
      >
        <span className="relative">
          Sign in
          <span
            aria-hidden
            className="absolute -bottom-1 left-0 h-px w-full origin-left scale-x-0 bg-terracotta transition-transform duration-300 ease-out group-hover:scale-x-100 motion-reduce:transition-none"
          />
        </span>
      </Link>
    );

  return (
    <header
      data-header-scrolled={scrolled}
      className={`sticky top-0 z-40 border-b transition-[background-color,border-color,box-shadow,backdrop-filter] duration-300 motion-reduce:transition-none ${
        scrolled
          ? "border-line/90 bg-canvas/95 shadow-[0_12px_32px_-22px_rgba(28,26,23,0.45)] backdrop-blur-md"
          : "border-line/60 bg-canvas/80 backdrop-blur-sm"
      }`}
    >
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center font-display text-xl font-semibold tracking-tight text-ink transition-opacity hover:opacity-80"
          aria-label="FurniGrid home"
        >
          FurniGrid
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-7 text-sm md:flex lg:gap-9">
          {links.map((link) => (
            <NavLink
              key={link.href}
              href={link.href}
              label={link.label}
              active={link.href === "/collections" && collectionsActive}
            />
          ))}
          {authLink}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/collections"
            className="group hidden min-h-11 items-center justify-center gap-1.5 rounded-full bg-terracotta px-5 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark sm:inline-flex"
          >
            Explore collection
            <ArrowIcon className="size-4 transition-transform duration-300 group-hover:translate-x-0.5 motion-reduce:transition-none" />
          </Link>

          <button
            ref={menuButtonRef}
            type="button"
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((value) => !value)}
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-line bg-surface/80 px-4 text-sm font-medium text-ink transition-colors hover:border-bronze md:hidden"
          >
            <span aria-hidden className="relative flex h-3 w-4 flex-col justify-between">
              <span
                className={`h-px w-full bg-current transition-transform duration-300 motion-reduce:transition-none ${
                  open ? "translate-y-[5.5px] rotate-45" : ""
                }`}
              />
              <span
                className={`h-px w-full bg-current transition-opacity duration-200 ${
                  open ? "opacity-0" : "opacity-100"
                }`}
              />
              <span
                className={`h-px w-full bg-current transition-transform duration-300 motion-reduce:transition-none ${
                  open ? "-translate-y-[5.5px] -rotate-45" : ""
                }`}
              />
            </span>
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
            {links.map((link, index) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                aria-current={
                  link.href === "/collections" && collectionsActive ? "page" : undefined
                }
                style={{ animationDelay: `${index * 30}ms` }}
                className="motion-card flex min-h-11 items-center justify-between rounded-xl px-3 py-3 text-ink transition-colors hover:bg-canvas"
              >
                {link.label}
                <ChevronIcon className="size-4 text-muted" />
              </Link>
            ))}

            <div className="my-2 h-px bg-line" />

            {status === "loading" ? (
              <span aria-hidden className="flex min-h-11 items-center px-3 py-3">
                <span className="h-3 w-14 animate-pulse rounded-full bg-line" />
              </span>
            ) : status === "authenticated" && user ? (
              <Link
                href={dashboardHref}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-3 text-ink transition-colors hover:bg-canvas"
              >
                <span
                  aria-hidden
                  className="grid size-8 place-items-center rounded-full bg-terracotta/10 text-[10px] font-bold uppercase text-terracotta-dark"
                >
                  {initialsOf(user.name)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">Dashboard</span>
                  <span className="block truncate text-[11px] text-muted">{user.email}</span>
                </span>
              </Link>
            ) : (
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center rounded-xl px-3 py-3 text-ink transition-colors hover:bg-canvas"
              >
                Sign in
              </Link>
            )}

            <Link
              href="/collections"
              onClick={() => setOpen(false)}
              className="mt-2 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-terracotta px-4 py-2.5 text-center font-semibold text-white transition-colors hover:bg-terracotta-dark"
            >
              Explore collection
              <ArrowIcon className="size-4" />
            </Link>
          </div>
        </nav>
      ) : null}
    </header>
  );
}

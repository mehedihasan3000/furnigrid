"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const links = [
  { href: "/collections", label: "Collections" },
  { href: "/#how-it-works", label: "How it works" },
] as const;

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // A route change (including back/forward) should never leave the drawer open.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-canvas/90 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-4">
        <Link
          href="/"
          className="font-display text-xl font-semibold tracking-tight text-ink"
          aria-label="FurniGrid home"
        >
          FurniGrid
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-8 text-sm md:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-muted transition-colors hover:text-ink"
            >
              {link.label}
            </Link>
          ))}
          <Link href="/login" className="text-muted transition-colors hover:text-ink">
            Sign in
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/collections"
            className="hidden rounded-full bg-terracotta px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark sm:inline-flex"
          >
            Explore collection
          </Link>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="mobile-nav"
            onClick={() => setOpen((value) => !value)}
            className="rounded-full border border-line px-4 py-2 text-sm font-medium text-ink md:hidden"
          >
            {open ? "Close" : "Menu"}
          </button>
        </div>
      </div>

      {open ? (
        <nav
          id="mobile-nav"
          aria-label="Main"
          className="border-t border-line bg-surface md:hidden"
        >
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 px-6 py-4 text-sm">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-2 py-3 text-ink transition-colors hover:bg-canvas"
              >
                {link.label}
              </Link>
            ))}
            <Link
              href="/login"
              onClick={() => setOpen(false)}
              className="rounded-lg px-2 py-3 text-ink transition-colors hover:bg-canvas"
            >
              Sign in
            </Link>
            <Link
              href="/collections"
              onClick={() => setOpen(false)}
              className="mt-2 rounded-full bg-terracotta px-4 py-2.5 text-center font-semibold text-white"
            >
              Explore collection
            </Link>
          </div>
        </nav>
      ) : null}
    </header>
  );
}

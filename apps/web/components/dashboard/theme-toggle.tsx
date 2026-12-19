"use client";

import { IconMoon, IconSun } from "./icons";

/**
 * Flips the dashboard's own theme root. The attribute lives on the dashboard
 * shell (not <html>) so the storefront keeps its light art direction while both
 * dashboards can switch independently.
 */
export function ThemeToggle({
  theme,
  onToggle,
  className = "",
}: {
  theme: "light" | "dark";
  onToggle: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label="Toggle light and dark mode"
      aria-pressed={theme === "dark"}
      title="Toggle light and dark mode"
      className={`inline-flex size-11 items-center justify-center rounded-full border border-line bg-surface text-ink transition-colors hover:border-bronze ${className}`}
    >
      <IconSun className="size-5 dark:hidden" />
      <IconMoon className="hidden size-5 dark:block" />
    </button>
  );
}

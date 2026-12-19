"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * The dashboard routes own their full viewport (sidebar + top bar + main), so
 * the public header, footer, and <main> wrapper are skipped there. Everything
 * else keeps the storefront chrome.
 */
export function SiteChrome({
  header,
  footer,
  children,
}: {
  header: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const dashboard = pathname.startsWith("/account") || pathname.startsWith("/admin");

  if (dashboard) return <>{children}</>;

  return (
    <>
      {header}
      <main id="main" className="flex-1">
        {children}
      </main>
      {footer}
    </>
  );
}

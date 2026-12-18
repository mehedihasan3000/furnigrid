import type { ReactNode } from "react";

/**
 * Remounts on route navigation so each page plays the 300 ms fade + 8 px rise
 * once (UI/UX plan section 7). Reduced-motion users get the final state
 * immediately through the global media query in globals.css.
 */
export default function Template({ children }: { children: ReactNode }) {
  return <div className="motion-page">{children}</div>;
}

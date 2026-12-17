import { formatPkr } from "@furnigrid/contracts";

/**
 * Signed PKR delta for an option or price adjustment. Zero adjustments are
 * omitted from the breakdown, so they render as an empty string.
 */
export function formatAdjustment(amountMinor: number): string {
  if (amountMinor === 0) return "";
  const sign = amountMinor > 0 ? "+" : "-";
  return `${sign} ${formatPkr(Math.abs(amountMinor))}`;
}

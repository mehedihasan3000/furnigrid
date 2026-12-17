import type { QuoteStatus } from "@furnigrid/contracts";

const LABELS: Record<QuoteStatus, string> = {
  SUBMITTED: "Submitted",
  UNDER_REVIEW: "Under review",
  QUOTED: "Quoted",
  ACCEPTED: "Accepted",
  DECLINED: "Declined",
  CLOSED: "Closed",
};

export function quoteStatusLabel(status: QuoteStatus): string {
  return LABELS[status];
}

/** Warm, readable status pill tones that stay legible without relying on color alone. */
export function quoteStatusTone(status: QuoteStatus): string {
  switch (status) {
    case "SUBMITTED":
    case "UNDER_REVIEW":
      return "border-bronze/60 bg-bronze/10 text-ink";
    case "QUOTED":
      return "border-terracotta/50 bg-terracotta/10 text-terracotta-dark";
    case "ACCEPTED":
      return "border-success/50 bg-success/10 text-success";
    case "DECLINED":
      return "border-danger/50 bg-danger/10 text-danger";
    case "CLOSED":
      return "border-line bg-canvas text-muted";
  }
}

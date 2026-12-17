import type { AgentRunStatus, OptionSelections } from "@furnigrid/contracts";

import type { ApiFailure } from "./api";
import type { DeskSelections } from "./desk-materials";

export type AgentFailureKind =
  "rate_limit" | "provider" | "unavailable" | "validation" | "network" | "generic";

export type AgentFailureView = {
  kind: AgentFailureKind;
  message: string;
  /** Offer a "Retry" action that re-sends the last brief without duplicating the bubble. */
  retryable: boolean;
  /** The agent is switched off server-side; keep the panel closed and the manual studio usable. */
  disableAgent?: boolean;
};

export const AGENT_UNAVAILABLE_MESSAGE =
  "The design agent is not available right now. Use the manual options above - they work as usual.";

export const AGENT_UNEXPECTED_MESSAGE =
  "The design agent returned an unexpected response. Nothing was applied - try again or use the manual configurator.";

/**
 * Maps an API failure to a non-blocking panel state (docs/AI_AGENT.md §10).
 * The manual configurator stays available in every case; no failure ever
 * produces a proposal.
 */
export function agentFailureView(failure: ApiFailure): AgentFailureView {
  if (failure.status === 429 || failure.code === "RATE_LIMITED") {
    return {
      kind: "rate_limit",
      message: "The assistant is busy. Try again in a minute or use the manual configurator above.",
      retryable: true,
    };
  }

  if (failure.status === 503 || failure.code === "SERVICE_UNAVAILABLE") {
    return {
      kind: "unavailable",
      message: AGENT_UNAVAILABLE_MESSAGE,
      retryable: false,
      disableAgent: true,
    };
  }

  if (failure.status === 502 || failure.code === "PROVIDER_ERROR") {
    return {
      kind: "provider",
      message:
        "The assistant could not finish that request. Nothing was applied - retry, or keep using the manual configurator above.",
      retryable: true,
    };
  }

  if (failure.status === 0 || failure.code === "NETWORK_ERROR") {
    return {
      kind: "network",
      message:
        "The assistant is not reachable right now. Keep using the manual configurator above, or try again.",
      retryable: true,
    };
  }

  if (failure.status === 404) {
    return {
      kind: "validation",
      message:
        "That conversation is no longer available. Retry to start a fresh one - nothing was applied.",
      retryable: true,
    };
  }

  if (failure.status === 400) {
    return {
      kind: "validation",
      message: failure.message || "That message could not be sent. Check it and try again.",
      retryable: false,
    };
  }

  return {
    kind: "generic",
    message:
      failure.message ||
      "The assistant could not answer that. The manual configurator above still works.",
    retryable: true,
  };
}

const TOOL_LABELS: Record<string, string> = {
  search_products: "Searched the published catalogue",
  get_product_configuration_schema: "Read the configuration schema",
  get_option_details: "Checked option details",
  validate_configuration: "Validated the configuration",
  calculate_estimate: "Calculated the PKR estimate",
  prepare_configuration_preview: "Prepared the preview",
};

/** Friendly label for the tool-call trace; never trusts the raw name beyond lookup. */
export function agentToolLabel(tool: string): string {
  return TOOL_LABELS[tool] ?? "Ran a catalogue check";
}

export function agentToolStatusLabel(status: "ok" | "error" | "denied"): string {
  if (status === "ok") return "done";
  if (status === "denied") return "not allowed";
  return "failed";
}

/** Badge for a 200 response that is not a normal completion. */
export function agentRunStatusLabel(status: AgentRunStatus): string | null {
  if (status === "LIMIT_REACHED") return "Stopped at the limit";
  if (status === "CANCELLED") return "Cancelled";
  return null;
}

export function formatDuration(durationMs: number): string {
  if (durationMs < 1000) return `${durationMs} ms`;
  return `${(durationMs / 1000).toFixed(1)} s`;
}

/** Drop empty options and sort keys so two selection maps compare deterministically. */
export function normalizeSelections(
  selections: DeskSelections | OptionSelections | Record<string, string | undefined>,
): OptionSelections {
  return Object.fromEntries(
    Object.entries(selections)
      .filter((entry): entry is [string, string] => Boolean(entry[1]))
      .sort(([a], [b]) => a.localeCompare(b)),
  );
}

export function selectionSignature(
  selections: DeskSelections | OptionSelections | Record<string, string | undefined>,
): string {
  return JSON.stringify(normalizeSelections(selections));
}

export function sameSelections(
  a: DeskSelections | OptionSelections | Record<string, string | undefined>,
  b: DeskSelections | OptionSelections | Record<string, string | undefined>,
): boolean {
  return selectionSignature(a) === selectionSignature(b);
}

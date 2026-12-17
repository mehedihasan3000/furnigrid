import { createHash } from "node:crypto";

import {
  AGENT_TOOL_NAMES,
  agentConfigurationToolInputSchema,
  agentGetOptionDetailsInputSchema,
  agentPrepareConfigurationPreviewInputSchema,
  agentProductInputSchema,
  agentSearchProductsInputSchema,
  type AgentToolErrorCode,
  type AgentToolName,
} from "@furnigrid/contracts";
import { z } from "zod";

import type { ProviderToolDefinition } from "./provider.js";

/**
 * Pure tool metadata shared by the tool executor, the run loop, and offline
 * unit tests. Nothing here touches the database, environment, or network.
 */

export type AgentToolSuccess = {
  status: "ok";
  tool: string;
  result: Record<string, unknown>;
  summary: string;
};

export type AgentToolFailure = {
  status: "error" | "denied";
  tool: string;
  error: { code: AgentToolErrorCode; message: string };
  summary: string;
};

export type AgentToolOutcome = AgentToolSuccess | AgentToolFailure;

export const TOOL_INPUT_SCHEMAS: Record<AgentToolName, z.ZodType> = {
  search_products: agentSearchProductsInputSchema,
  get_product_configuration_schema: agentProductInputSchema,
  get_option_details: agentGetOptionDetailsInputSchema,
  validate_configuration: agentConfigurationToolInputSchema,
  calculate_estimate: agentConfigurationToolInputSchema,
  prepare_configuration_preview: agentPrepareConfigurationPreviewInputSchema,
};

export const AGENT_TOOL_DESCRIPTIONS: Record<AgentToolName, string> = {
  search_products:
    "Search published FurniGrid products. Filter by category, a keyword query, and/or a maximum base price. All money values are integer paisa (PKR x 100): PKR 170,000 is 17000000. Returns product ids, slugs, names, categories, short descriptions, base prices, and whether each piece is configurable.",
  get_product_configuration_schema:
    "Read one published product's configuration schema: schemaVersion, option groups with active option keys, labels and paisa adjustments, dimension limits, and compatibility rules. Call this before choosing any option keys.",
  get_option_details:
    "Look up details for option keys of a published product: labels, paisa price adjustments, and compatibility notes. Unknown keys are listed in unknownOptionKeys.",
  validate_configuration:
    "Validate a proposed configuration against the authoritative server rules. Requires productId, schemaVersion, and configuration with selections mapping option-group keys to option keys (and optional dimensions in mm). Returns valid, violations, and the normalized configuration. Call this before calculate_estimate or prepare_configuration_preview.",
  calculate_estimate:
    "Calculate the authoritative PKR estimate as integer paisa for a configuration. It validates first: an invalid configuration returns valid=false with violations and no total. Call only after validation succeeds.",
  prepare_configuration_preview:
    "Validate and price a configuration and return a UI-ready preview and proposal payload. Persists nothing; the customer must explicitly apply it. Call this after validation to propose a configuration.",
};

/**
 * JSON Schema for the provider's function-calling payload, generated from the
 * same Zod schema that validates the call. `$schema` is dropped for Groq.
 */
function jsonSchemaFor(schema: z.ZodType): Record<string, unknown> {
  const generated = z.toJSONSchema(schema) as Record<string, unknown>;
  delete generated.$schema;
  return generated;
}

export const AGENT_TOOL_DEFINITIONS: ProviderToolDefinition[] = AGENT_TOOL_NAMES.map((name) => ({
  name,
  description: AGENT_TOOL_DESCRIPTIONS[name],
  parameters: jsonSchemaFor(TOOL_INPUT_SCHEMAS[name]),
}));

export function isAgentToolName(value: string): value is AgentToolName {
  return (AGENT_TOOL_NAMES as readonly string[]).includes(value);
}

/** Keeps attempted tool names safe for traces and logs. */
export function safeToolLabel(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9_.-]/g, "_").slice(0, 64);
  return cleaned.length > 0 ? cleaned : "unknown";
}

/** Flattens control characters and whitespace and bounds untrusted text. */
export function sanitizeUntrustedText(value: string, maxLength: number): string {
  const clean = value
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, Math.max(0, maxLength - 3)).trimEnd()}...`;
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`).join(",")}}`;
}

/** Sanitized input hash stored on `AgentToolCall`; the raw payload is never stored. */
export function hashToolInput(value: unknown): string {
  return createHash("sha256")
    .update(stableStringify(value ?? {}))
    .digest("hex");
}

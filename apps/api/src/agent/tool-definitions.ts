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
    "Search published products by query (product text or option labels), category, and/or max base price (integer paisa: PKR 170,000 = 17000000). Returns ids, slugs, names, base prices, configurable flag.",
  get_product_configuration_schema:
    "Read a published product's schema: schemaVersion, option groups with keys/labels/paisa adjustments, dimension limits, rules. Call before choosing option keys.",
  get_option_details:
    "Get labels, paisa adjustments, and compatibility notes for option keys of a published product.",
  validate_configuration:
    "Validate productId, schemaVersion, and configuration {selections, dimensions?} against server rules. Returns valid, violations, normalized.",
  calculate_estimate:
    "Price a configuration: authoritative integer paisa total and breakdown. Validates first; invalid input returns valid=false and no total.",
  prepare_configuration_preview:
    "Validate and price a configuration and return the UI preview + proposal payload. Persists nothing; the customer must explicitly apply it. Use to propose a configuration.",
};

/**
 * Keys that add tokens (the UUID regex is ~190 chars each) without helping the
 * model produce a valid call. The Zod schema still enforces every constraint
 * server-side before a tool runs; the provider payload keeps structure, types,
 * required fields, additionalProperties: false, and descriptions.
 */
const TRIMMED_SCHEMA_KEYS = new Set([
  "$schema",
  "pattern",
  "format",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "minLength",
  "maxLength",
  "minItems",
  "maxItems",
  "propertyNames",
]);

function compactJsonSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(compactJsonSchema);
  if (value === null || typeof value !== "object") return value;
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (TRIMMED_SCHEMA_KEYS.has(key)) continue;
    result[key] = compactJsonSchema(item);
  }
  return result;
}

/**
 * JSON Schema for the provider's function-calling payload, generated from the
 * same Zod schema that validates the call.
 */
function jsonSchemaFor(schema: z.ZodType): Record<string, unknown> {
  return compactJsonSchema(z.toJSONSchema(schema)) as Record<string, unknown>;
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

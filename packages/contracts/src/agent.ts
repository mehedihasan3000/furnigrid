import { z } from "zod";

import { isoDateTimeSchema, uuidSchema } from "./common";
import { configurationRefSchema, estimateSchema } from "./configuration";

/** The six read-only agent tools. No write tool is ever exposed. */
export const agentToolNameSchema = z.enum([
  "search_products",
  "get_product_configuration_schema",
  "get_option_details",
  "validate_configuration",
  "calculate_estimate",
  "prepare_configuration_preview",
]);

export type AgentToolName = z.infer<typeof agentToolNameSchema>;

export const agentMessageRequestSchema = z.object({
  message: z.string().trim().min(1).max(2000),
});

export type AgentMessageRequest = z.infer<typeof agentMessageRequestSchema>;

/** A proposal is advisory. Applying it requires an explicit user action. */
export const agentProposalSchema = configurationRefSchema.extend({
  estimatedTotalMinor: z.number().int().nonnegative(),
  currency: z.literal("PKR"),
});

export type AgentProposal = z.infer<typeof agentProposalSchema>;

export const agentToolCallSummarySchema = z.object({
  tool: agentToolNameSchema,
  status: z.enum(["ok", "error", "denied"]),
  durationMs: z.number().int().nonnegative(),
});

export type AgentToolCallSummary = z.infer<typeof agentToolCallSummarySchema>;

export const agentMessageResponseSchema = z.object({
  runId: uuidSchema,
  message: z.string(),
  proposal: agentProposalSchema.nullable(),
  toolCalls: z.array(agentToolCallSummarySchema),
  estimate: estimateSchema.optional(),
});

export type AgentMessageResponse = z.infer<typeof agentMessageResponseSchema>;

export const agentRunStatusSchema = z.enum([
  "RUNNING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
  "LIMIT_REACHED",
]);

export type AgentRunStatus = z.infer<typeof agentRunStatusSchema>;

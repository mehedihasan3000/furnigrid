import { z } from "zod";

import { isoDateTimeSchema, uuidSchema } from "./common";
import {
  configurationRefSchema,
  configurationSchema,
  estimateSchema,
  optionSelectionsSchema,
} from "./configuration";

/** The six read-only agent tools. No write tool is ever exposed. */
export const AGENT_TOOL_NAMES = [
  "search_products",
  "get_product_configuration_schema",
  "get_option_details",
  "validate_configuration",
  "calculate_estimate",
  "prepare_configuration_preview",
] as const;

export const agentToolNameSchema = z.enum(AGENT_TOOL_NAMES);

export type AgentToolName = z.infer<typeof agentToolNameSchema>;

export const agentToolErrorCodeSchema = z.enum([
  "TOOL_NOT_ALLOWED",
  "INVALID_ARGUMENTS",
  "PRODUCT_NOT_FOUND",
  "PRICING_UNAVAILABLE",
  "TOOL_FAILED",
]);

export type AgentToolErrorCode = z.infer<typeof agentToolErrorCodeSchema>;

/**
 * Tool configuration input. Stricter than the public configuration schema so
 * unknown fields are rejected, never silently stripped, before a tool runs.
 */
export const agentToolDimensionsSchema = z.strictObject({
  widthMm: z.number().int().positive().optional(),
  depthMm: z.number().int().positive().optional(),
  heightMm: z.number().int().positive().optional(),
});

export const agentToolConfigurationSchema = z.strictObject({
  selections: optionSelectionsSchema.describe(
    "Group key to option key map, e.g. {finish:'walnut', hardware:'brass', storage:'seven_drawers'}.",
  ),
  dimensions: agentToolDimensionsSchema.optional(),
});

export const agentProductInputSchema = z.strictObject({
  productId: uuidSchema.describe("Product id from search_products."),
});

export const agentSearchProductsInputSchema = z.strictObject({
  query: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .describe("Optional keywords; each term matches product text or option labels/keys.")
    .optional(),
  category: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .describe("Optional category slug, e.g. desks, chairs, tables.")
    .optional(),
  maxPriceMinor: z
    .number()
    .int()
    .nonnegative()
    .max(1_000_000_000)
    .describe("Maximum base price as integer paisa (PKR x 100). PKR 170,000 = 17000000.")
    .optional(),
});

export type AgentSearchProductsInput = z.infer<typeof agentSearchProductsInputSchema>;

export const agentGetProductSchemaInputSchema = agentProductInputSchema;

export const agentGetOptionDetailsInputSchema = z.strictObject({
  productId: uuidSchema.describe("Product id from search_products."),
  optionKeys: z
    .array(z.string().trim().min(1).max(60))
    .min(1)
    .max(50)
    .describe("Option keys returned by the configuration schema."),
});

export type AgentGetOptionDetailsInput = z.infer<typeof agentGetOptionDetailsInputSchema>;

export const agentConfigurationToolInputSchema = z.strictObject({
  productId: uuidSchema.describe("Product id from search_products."),
  schemaVersion: z
    .number()
    .int()
    .positive()
    .describe("Product schemaVersion from get_product_configuration_schema."),
  configuration: agentToolConfigurationSchema,
});

export type AgentConfigurationToolInput = z.infer<typeof agentConfigurationToolInputSchema>;

export const agentPrepareConfigurationPreviewInputSchema = z.strictObject({
  productId: uuidSchema.describe("Product id from search_products."),
  configuration: agentToolConfigurationSchema,
});

export type AgentPrepareConfigurationPreviewInput = z.infer<
  typeof agentPrepareConfigurationPreviewInputSchema
>;

export const agentMessageRequestSchema = z.strictObject({
  message: z.string().trim().min(1).max(2000),
});

export type AgentMessageRequest = z.infer<typeof agentMessageRequestSchema>;

export const agentRunStatusSchema = z.enum([
  "RUNNING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
  "LIMIT_REACHED",
]);

export type AgentRunStatus = z.infer<typeof agentRunStatusSchema>;

/** A proposal is advisory. Applying it requires an explicit user action. */
export const agentProposalSchema = configurationRefSchema.extend({
  estimatedTotalMinor: z.number().int().nonnegative(),
  currency: z.literal("PKR"),
  requiresUserApproval: z.literal(true),
});

export type AgentProposal = z.infer<typeof agentProposalSchema>;

export const agentPreviewSelectionSchema = z.object({
  group: z.string().min(1),
  groupLabel: z.string().min(1),
  option: z.string().min(1),
  optionLabel: z.string().min(1),
  priceAdjustmentMinor: z.number().int(),
});

export type AgentPreviewSelection = z.infer<typeof agentPreviewSelectionSchema>;

/**
 * UI-ready preview produced by `prepare_configuration_preview`. It is built
 * only from a server-validated configuration and authoritative estimate, and
 * it never persists anything.
 */
export const agentPreviewSchema = z.object({
  productId: uuidSchema,
  productName: z.string().min(1),
  productSlug: z.string().min(1),
  schemaVersion: z.number().int().positive(),
  configuration: configurationSchema,
  selections: z.array(agentPreviewSelectionSchema),
  estimate: estimateSchema,
  requiresUserApproval: z.literal(true),
});

export type AgentPreview = z.infer<typeof agentPreviewSchema>;

export const agentToolCallSummarySchema = z.object({
  tool: z.string().min(1).max(64),
  status: z.enum(["ok", "error", "denied"]),
  durationMs: z.number().int().nonnegative(),
});

export type AgentToolCallSummary = z.infer<typeof agentToolCallSummarySchema>;

export const agentMessageResponseSchema = z.object({
  runId: uuidSchema,
  status: agentRunStatusSchema,
  message: z.string(),
  proposal: agentProposalSchema.nullable(),
  preview: agentPreviewSchema.nullable(),
  toolCalls: z.array(agentToolCallSummarySchema),
  estimate: estimateSchema.optional(),
});

export type AgentMessageResponse = z.infer<typeof agentMessageResponseSchema>;

export const agentConversationCreateSchema = z.strictObject({
  productId: uuidSchema.optional(),
});

export type AgentConversationCreate = z.infer<typeof agentConversationCreateSchema>;

export const agentConversationSchema = z.object({
  id: uuidSchema,
  productId: uuidSchema.nullable(),
  createdAt: isoDateTimeSchema,
});

export type AgentConversation = z.infer<typeof agentConversationSchema>;

export const agentConversationMessageSchema = z.object({
  id: uuidSchema,
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  proposal: agentProposalSchema.nullable(),
  preview: agentPreviewSchema.nullable(),
  createdAt: isoDateTimeSchema,
});

export type AgentConversationMessage = z.infer<typeof agentConversationMessageSchema>;

export const agentConversationDetailSchema = agentConversationSchema.extend({
  messages: z.array(agentConversationMessageSchema),
});

export type AgentConversationDetail = z.infer<typeof agentConversationDetailSchema>;

export const agentConversationSummarySchema = z.object({
  id: uuidSchema,
  productId: uuidSchema.nullable(),
  createdAt: isoDateTimeSchema,
  messageCount: z.number().int().nonnegative(),
  lastMessageAt: isoDateTimeSchema.nullable(),
});

export type AgentConversationSummary = z.infer<typeof agentConversationSummarySchema>;

export const agentConversationListResponseSchema = z.object({
  data: z.array(agentConversationSummarySchema),
});

export type AgentConversationListResponse = z.infer<typeof agentConversationListResponseSchema>;

export const agentConversationListQuerySchema = z.object({
  productId: uuidSchema.optional(),
  limit: z.coerce.number().int().min(1).max(20).default(5),
});

export type AgentConversationListQuery = z.infer<typeof agentConversationListQuerySchema>;

export const agentRunCancelResponseSchema = z.object({
  id: uuidSchema,
  status: z.literal("CANCELLED"),
});

export type AgentRunCancelResponse = z.infer<typeof agentRunCancelResponseSchema>;

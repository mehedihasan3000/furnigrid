import {
  agentPreviewSchema,
  compatibilityRuleDefinitionSchema,
  validateConfigurationResponseSchema,
  type AgentConfigurationToolInput,
  type AgentGetOptionDetailsInput,
  type AgentPrepareConfigurationPreviewInput,
  type AgentSearchProductsInput,
  type AgentToolErrorCode,
  type AgentToolName,
  type CompatibilityRuleDefinition,
  type Configuration,
} from "@furnigrid/contracts";
import { getPrisma, type Prisma } from "@furnigrid/database";
import { z } from "zod";

import { HttpError } from "../lib/http-error.js";
import { logger } from "../lib/logger.js";
import { estimateConfigurationPrice } from "../services/pricing.js";
import { validateConfiguration } from "../services/validation.js";
import {
  TOOL_INPUT_SCHEMAS,
  isAgentToolName,
  safeToolLabel,
  sanitizeUntrustedText,
  type AgentToolOutcome,
} from "./tool-definitions.js";

/**
 * The agent tool layer.
 *
 * Six read-only tools, nothing else. Every call is validated with a strict Zod
 * schema, scoped to the workspace from the verified caller context (never from
 * model-supplied ids), and answered with the minimum data the model needs.
 * Validation and pricing always delegate to the authoritative services.
 */

export interface AgentToolContext {
  workspaceId: string;
  userId: string | null;
}

const SEARCH_LIMIT = 10;
const OPTION_NOTE_LIMIT = 20;

function okOutcome(
  tool: AgentToolName,
  result: Record<string, unknown>,
  summary: string,
): AgentToolOutcome {
  return { status: "ok", tool, result, summary: sanitizeUntrustedText(summary, 200) };
}

function failureOutcome(
  tool: string,
  status: "error" | "denied",
  code: AgentToolErrorCode,
  message: string,
): AgentToolOutcome {
  return { status, tool, error: { code, message }, summary: `${status}:${code}` };
}

/**
 * Executes one model-requested tool call. Unknown tools are denied and logged;
 * invalid arguments and domain failures return stable error codes the model can
 * react to, never stack traces or internal details.
 */
export async function executeAgentTool(
  name: string,
  rawArguments: unknown,
  ctx: AgentToolContext,
): Promise<AgentToolOutcome> {
  const label = safeToolLabel(name);

  if (!isAgentToolName(name)) {
    logger.warn({ tool: label }, "agent tool denied");
    return failureOutcome(
      label,
      "denied",
      "TOOL_NOT_ALLOWED",
      "That tool is not available. Only catalogue search, validation, pricing, and preview tools can be used.",
    );
  }

  const parsed = TOOL_INPUT_SCHEMAS[name].safeParse(rawArguments ?? {});
  if (!parsed.success) {
    return failureOutcome(
      name,
      "error",
      "INVALID_ARGUMENTS",
      "The tool arguments are invalid. Check the tool schema, send integer paisa for money, and try again.",
    );
  }

  try {
    switch (name) {
      case "search_products": {
        const outcome = await runSearchProducts(parsed.data as AgentSearchProductsInput, ctx);
        return okOutcome(name, outcome.result, outcome.summary);
      }
      case "get_product_configuration_schema": {
        const outcome = await runGetProductConfigurationSchema(
          parsed.data as { productId: string },
          ctx,
        );
        return okOutcome(name, outcome.result, outcome.summary);
      }
      case "get_option_details": {
        const outcome = await runGetOptionDetails(parsed.data as AgentGetOptionDetailsInput, ctx);
        return okOutcome(name, outcome.result, outcome.summary);
      }
      case "validate_configuration": {
        const outcome = await runValidateConfiguration(
          parsed.data as AgentConfigurationToolInput,
          ctx,
        );
        return okOutcome(name, outcome.result, outcome.summary);
      }
      case "calculate_estimate": {
        const outcome = await runCalculateEstimate(parsed.data as AgentConfigurationToolInput, ctx);
        return okOutcome(name, outcome.result, outcome.summary);
      }
      case "prepare_configuration_preview": {
        const outcome = await runPrepareConfigurationPreview(
          parsed.data as AgentPrepareConfigurationPreviewInput,
          ctx,
        );
        return okOutcome(name, outcome.result, outcome.summary);
      }
    }
  } catch (error) {
    if (error instanceof HttpError) {
      if (error.status === 404) {
        return failureOutcome(
          name,
          "error",
          "PRODUCT_NOT_FOUND",
          "That product does not exist or is not published.",
        );
      }
      if (error.status === 409) {
        return failureOutcome(
          name,
          "error",
          "PRICING_UNAVAILABLE",
          "That product cannot be priced right now.",
        );
      }
    }
    if (error instanceof z.ZodError) {
      logger.error(
        { tool: name, issues: error.issues.length },
        "agent tool returned an invalid payload",
      );
      return failureOutcome(
        name,
        "error",
        "TOOL_FAILED",
        "The tool returned an unexpected result.",
      );
    }
    logger.error(
      { tool: name, message: error instanceof Error ? error.message : "unknown" },
      "agent tool failed",
    );
    return failureOutcome(
      name,
      "error",
      "TOOL_FAILED",
      "The tool could not complete that request.",
    );
  }
}

async function runSearchProducts(input: AgentSearchProductsInput, ctx: AgentToolContext) {
  const where: Prisma.ProductWhereInput = {
    workspaceId: ctx.workspaceId,
    status: "PUBLISHED",
  };

  if (input.category) {
    where.category = { equals: input.category, mode: "insensitive" };
  }
  if (input.maxPriceMinor !== undefined) {
    where.basePriceMinor = { lte: input.maxPriceMinor };
  }
  if (input.query) {
    // Each term must match product text or an active option label/key, so a
    // brief like "walnut seven drawers" finds the desk that offers both.
    const terms = input.query.split(/\s+/).filter(Boolean).slice(0, 8);
    where.AND = terms.map((term) => {
      const contains = { contains: term, mode: "insensitive" as const };
      return {
        OR: [
          { name: contains },
          { description: contains },
          { category: contains },
          { slug: contains },
          {
            optionGroups: {
              some: {
                options: {
                  some: {
                    active: true,
                    OR: [{ key: contains }, { label: contains }],
                  },
                },
              },
            },
          },
        ],
      };
    });
  }

  const rows = await getPrisma().product.findMany({
    where,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: SEARCH_LIMIT,
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      category: true,
      basePriceMinor: true,
      currency: true,
      schemaVersion: true,
      optionGroups: {
        select: {
          options: { where: { active: true }, select: { id: true }, take: 1 },
        },
      },
    },
  });

  const products = rows.map((row) => ({
    id: row.id,
    slug: sanitizeUntrustedText(row.slug, 80),
    name: sanitizeUntrustedText(row.name, 120),
    category: sanitizeUntrustedText(row.category, 60),
    description: sanitizeUntrustedText(row.description, 240),
    basePriceMinor: row.basePriceMinor,
    currency: row.currency,
    schemaVersion: row.schemaVersion,
    configurable: row.optionGroups.some((group) => group.options.length > 0),
  }));

  return {
    result: { products, count: products.length, limit: SEARCH_LIMIT },
    summary: `found ${products.length} product(s)`,
  };
}

const productSchemaSelect = {
  id: true,
  name: true,
  slug: true,
  schemaVersion: true,
  currency: true,
  basePriceMinor: true,
  optionGroups: {
    orderBy: [{ sortOrder: "asc" }, { key: "asc" }],
    select: {
      key: true,
      label: true,
      required: true,
      options: {
        where: { active: true },
        orderBy: [{ sortOrder: "asc" }, { key: "asc" }],
        select: { key: true, label: true, priceAdjustmentMinor: true },
      },
    },
  },
  rules: {
    where: { active: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { ruleDefinition: true },
  },
} satisfies Prisma.ProductSelect;

async function loadProductSchema(productId: string, workspaceId: string) {
  const product = await getPrisma().product.findFirst({
    where: { id: productId, workspaceId, status: "PUBLISHED" },
    select: productSchemaSelect,
  });
  if (!product) {
    throw new HttpError(404, "NOT_FOUND", "That product does not exist or is not published.");
  }
  return product;
}

type ProductSchema = Awaited<ReturnType<typeof loadProductSchema>>;

function parseRules(rules: ProductSchema["rules"]) {
  const compatibility: CompatibilityRuleDefinition["all"] = [];
  const limits: Record<string, { min: number; max: number; step?: number }> = {};

  for (const rule of rules) {
    const parsed = compatibilityRuleDefinitionSchema.safeParse(rule.ruleDefinition);
    if (!parsed.success) continue;
    compatibility.push(...parsed.data.all);
    if (parsed.data.dimensions) {
      for (const [field, limit] of Object.entries(parsed.data.dimensions)) {
        if (limit && !(field in limits)) limits[field] = limit;
      }
    }
  }

  return {
    compatibility,
    dimensionLimits: Object.keys(limits).length > 0 ? limits : null,
  };
}

function activeGroups(product: ProductSchema) {
  return product.optionGroups.filter((group) => group.options.length > 0);
}

async function runGetProductConfigurationSchema(
  input: { productId: string },
  ctx: AgentToolContext,
) {
  const product = await loadProductSchema(input.productId, ctx.workspaceId);
  const { compatibility, dimensionLimits } = parseRules(product.rules);
  const groups = activeGroups(product).map((group) => ({
    key: group.key,
    label: sanitizeUntrustedText(group.label, 120),
    required: group.required,
    options: group.options.map((option) => ({
      key: option.key,
      label: sanitizeUntrustedText(option.label, 120),
      priceAdjustmentMinor: option.priceAdjustmentMinor,
    })),
  }));

  return {
    result: {
      productId: product.id,
      productName: sanitizeUntrustedText(product.name, 120),
      productSlug: sanitizeUntrustedText(product.slug, 80),
      schemaVersion: product.schemaVersion,
      currency: product.currency,
      basePriceMinor: product.basePriceMinor,
      optionGroups: groups,
      dimensionLimits,
      compatibility,
    },
    summary: `schema for ${sanitizeUntrustedText(product.slug, 80)} with ${groups.length} option group(s)`,
  };
}

async function runGetOptionDetails(input: AgentGetOptionDetailsInput, ctx: AgentToolContext) {
  const product = await loadProductSchema(input.productId, ctx.workspaceId);
  const groups = activeGroups(product);

  const options: Array<{
    group: string;
    groupLabel: string;
    key: string;
    label: string;
    priceAdjustmentMinor: number;
  }> = [];
  const unknownOptionKeys: string[] = [];

  for (const key of [...new Set(input.optionKeys)]) {
    let matched = false;
    for (const group of groups) {
      for (const option of group.options) {
        if (option.key !== key) continue;
        matched = true;
        options.push({
          group: group.key,
          groupLabel: sanitizeUntrustedText(group.label, 120),
          key: option.key,
          label: sanitizeUntrustedText(option.label, 120),
          priceAdjustmentMinor: option.priceAdjustmentMinor,
        });
      }
    }
    if (!matched) unknownOptionKeys.push(key);
  }

  const groupLabel = (groupKey: string) =>
    groups.find((group) => group.key === groupKey)?.label ?? groupKey;
  const optionLabel = (groupKey: string, optionKey: string) =>
    groups.find((group) => group.key === groupKey)?.options.find((o) => o.key === optionKey)
      ?.label ?? optionKey;

  const notes = new Set<string>();
  const { compatibility } = parseRules(product.rules);

  for (const entry of compatibility) {
    const triggered = options.some(
      (option) => option.group === entry.if.group && option.key === entry.if.option,
    );
    if (!triggered) continue;

    const condition = optionLabel(entry.if.group, entry.if.option);
    if ("deny" in entry.then) {
      const deniedGroup = entry.then.group;
      const denied = entry.then.deny.map((key) => optionLabel(deniedGroup, key));
      notes.add(`${condition} cannot be combined with ${denied.join(" or ")}.`);
    } else {
      const requirements = entry.then.requires.map(
        (requirement) =>
          `${groupLabel(requirement.group)} must be one of: ${requirement.allow
            .map((key) => optionLabel(requirement.group, key))
            .join(", ")}`,
      );
      notes.add(`${condition} requires ${requirements.join("; ")}.`);
    }
  }

  return {
    result: {
      productId: product.id,
      productName: sanitizeUntrustedText(product.name, 120),
      options,
      unknownOptionKeys,
      compatibilityNotes: [...notes]
        .slice(0, OPTION_NOTE_LIMIT)
        .map((note) => sanitizeUntrustedText(note, 240)),
    },
    summary: `${options.length} option(s) found, ${unknownOptionKeys.length} unknown`,
  };
}

async function runValidateConfiguration(input: AgentConfigurationToolInput, ctx: AgentToolContext) {
  const outcome = await validateConfiguration({
    productId: input.productId,
    schemaVersion: input.schemaVersion,
    configuration: input.configuration as Configuration,
    workspaceId: ctx.workspaceId,
  });

  const parsed = validateConfigurationResponseSchema.parse({
    valid: outcome.valid,
    violations: outcome.violations,
    ...(outcome.normalized ? { normalized: outcome.normalized } : {}),
  });

  return {
    result: {
      valid: parsed.valid,
      violations: parsed.violations,
      ...(parsed.normalized ? { normalized: parsed.normalized } : {}),
    },
    summary: parsed.valid
      ? "valid configuration"
      : `invalid (${parsed.violations.length} violation(s))`,
  };
}

async function runCalculateEstimate(input: AgentConfigurationToolInput, ctx: AgentToolContext) {
  const outcome = await estimateConfigurationPrice({
    productId: input.productId,
    schemaVersion: input.schemaVersion,
    configuration: input.configuration as Configuration,
    workspaceId: ctx.workspaceId,
  });

  if (!outcome.valid) {
    return {
      result: { valid: false, violations: outcome.violations },
      summary: `invalid (${outcome.violations.length} violation(s))`,
    };
  }

  return {
    result: { valid: true, estimate: outcome.estimate },
    summary: `total ${outcome.estimate.totalMinor} ${outcome.estimate.currency}`,
  };
}

async function runPrepareConfigurationPreview(
  input: AgentPrepareConfigurationPreviewInput,
  ctx: AgentToolContext,
) {
  const product = await loadProductSchema(input.productId, ctx.workspaceId);

  const outcome = await estimateConfigurationPrice({
    productId: input.productId,
    schemaVersion: product.schemaVersion,
    configuration: input.configuration as Configuration,
    workspaceId: ctx.workspaceId,
  });

  if (!outcome.valid) {
    return {
      result: { valid: false, violations: outcome.violations },
      summary: `invalid (${outcome.violations.length} violation(s))`,
    };
  }

  const selections = [];
  for (const group of activeGroups(product)) {
    const chosen = outcome.configuration.selections[group.key];
    if (!chosen) continue;
    const option = group.options.find((candidate) => candidate.key === chosen);
    if (!option) continue;
    selections.push({
      group: group.key,
      groupLabel: sanitizeUntrustedText(group.label, 120),
      option: option.key,
      optionLabel: sanitizeUntrustedText(option.label, 120),
      priceAdjustmentMinor: option.priceAdjustmentMinor,
    });
  }

  const preview = agentPreviewSchema.parse({
    productId: product.id,
    productName: sanitizeUntrustedText(product.name, 120),
    productSlug: sanitizeUntrustedText(product.slug, 80),
    schemaVersion: product.schemaVersion,
    configuration: outcome.configuration,
    selections,
    estimate: outcome.estimate,
    requiresUserApproval: true,
  });

  return {
    result: { valid: true, preview },
    summary: `preview ${sanitizeUntrustedText(product.slug, 80)} total ${outcome.estimate.totalMinor}`,
  };
}

import {
  compatibilityRuleDefinitionSchema,
  type Configuration,
  type Violation,
} from "@furnigrid/contracts";
import { getPrisma } from "@furnigrid/database";

import { HttpError } from "../lib/http-error.js";
import { logger } from "../lib/logger.js";
import { getDefaultWorkspaceId } from "../lib/workspace.js";

export type ValidationOutcome = {
  valid: boolean;
  normalized?: Configuration;
  violations: Violation[];
};

type GroupView = {
  key: string;
  label: string;
  required: boolean;
  options: { key: string; label: string }[];
};

export type ValidationInput = {
  productId: string;
  schemaVersion: number;
  configuration: Configuration;
  workspaceId?: string;
};

/**
 * One read model for both validation and pricing, so `POST /pricing/estimate`
 * resolves the product, active options, compatibility rules and active price
 * rule in a single database round trip (SRS NFR-PERF-04).
 */
const configurableProductSelect = {
  id: true,
  name: true,
  schemaVersion: true,
  basePriceMinor: true,
  currency: true,
  optionGroups: {
    orderBy: { sortOrder: "asc" },
    select: {
      key: true,
      label: true,
      required: true,
      options: {
        where: { active: true },
        orderBy: { sortOrder: "asc" },
        select: { key: true, label: true, priceAdjustmentMinor: true },
      },
    },
  },
  rules: {
    where: { active: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, version: true, ruleDefinition: true },
  },
  priceRules: {
    where: { active: true, ruleType: "base_plus_options" },
    orderBy: { version: "desc" },
    take: 1,
    select: { version: true },
  },
} as const;

async function loadConfigurableProduct(workspaceId: string, productId: string) {
  return getPrisma().product.findFirst({
    where: { id: productId, workspaceId, status: "PUBLISHED" },
    select: configurableProductSelect,
  });
}

export type ConfigurableProduct = NonNullable<Awaited<ReturnType<typeof loadConfigurableProduct>>>;

/**
 * Pure validation of selections against an already-loaded product. Active
 * `CompatibilityRule` rows are evaluated here; a malformed rule is logged and
 * skipped rather than blocking every customer.
 */
export function evaluateConfiguration(
  product: ConfigurableProduct,
  input: ValidationInput,
): ValidationOutcome {
  const violations: Violation[] = [];
  const groups: GroupView[] = product.optionGroups.filter((group) => group.options.length > 0);
  const selections = input.configuration.selections;

  if (input.schemaVersion !== product.schemaVersion) {
    return {
      valid: false,
      violations: [
        {
          code: "SCHEMA_VERSION_MISMATCH",
          message: `${product.name} is on schema version ${product.schemaVersion}. Refresh the page and try again.`,
        },
      ],
    };
  }

  for (const [groupKey, optionKey] of Object.entries(selections)) {
    const group = groups.find((candidate) => candidate.key === groupKey);
    if (!group) {
      violations.push({
        group: groupKey,
        option: optionKey,
        code: "UNKNOWN_GROUP",
        message: `${groupKey} is not an option group of ${product.name}.`,
      });
      continue;
    }

    if (!group.options.some((option) => option.key === optionKey)) {
      violations.push({
        group: groupKey,
        option: optionKey,
        code: "OPTION_NOT_AVAILABLE",
        message: `${optionKey} is not available for ${group.label}.`,
      });
    }
  }

  for (const group of groups) {
    if (group.required && !selections[group.key]) {
      violations.push({
        group: group.key,
        code: "REQUIRED_GROUP_MISSING",
        message: `Choose a ${group.label.toLowerCase()}.`,
      });
    }
  }

  const isSelected = (group: string, option: string) => selections[group] === option;
  const groupLabel = (key: string) => groups.find((group) => group.key === key)?.label ?? key;
  const optionLabel = (group: string, option: string) =>
    groups.find((candidate) => candidate.key === group)?.options.find((o) => o.key === option)
      ?.label ?? option;

  for (const rule of product.rules) {
    const parsed = compatibilityRuleDefinitionSchema.safeParse(rule.ruleDefinition);
    if (!parsed.success) {
      logger.warn(
        { ruleId: rule.id, version: rule.version, issues: parsed.error.issues },
        "ignoring malformed compatibility rule",
      );
      continue;
    }

    const definition = parsed.data;

    for (const entry of definition.all) {
      if (!isSelected(entry.if.group, entry.if.option)) continue;

      const condition = optionLabel(entry.if.group, entry.if.option);
      const consequence = entry.then;

      if ("deny" in consequence) {
        const chosen = selections[consequence.group];
        if (chosen && consequence.deny.includes(chosen)) {
          violations.push({
            group: consequence.group,
            option: chosen,
            code: "INCOMPATIBLE_COMBINATION",
            message: `${condition} cannot be combined with ${optionLabel(consequence.group, chosen)}.`,
          });
        }
        continue;
      }

      for (const requirement of consequence.requires) {
        const chosen = selections[requirement.group];
        if (chosen && !requirement.allow.includes(chosen)) {
          violations.push({
            group: requirement.group,
            option: chosen,
            code: "INCOMPATIBLE_COMBINATION",
            message: `${condition} requires ${groupLabel(requirement.group)} to be ${requirement.allow
              .map((option) => optionLabel(requirement.group, option))
              .join(" or ")}.`,
          });
        }
      }
    }

    const dimensions = input.configuration.dimensions;
    if (definition.dimensions && dimensions) {
      for (const [field, limit] of Object.entries(definition.dimensions)) {
        if (!limit) continue;
        const value = dimensions[field as keyof typeof dimensions];
        if (value === undefined) continue;

        const inRange = value >= limit.min && value <= limit.max;
        const onStep = !limit.step || value % limit.step === 0;
        if (!inRange || !onStep) {
          violations.push({
            group: "dimensions",
            option: field,
            code: "DIMENSION_OUT_OF_RANGE",
            message: `${field} must be between ${limit.min} and ${limit.max}${limit.step ? ` in steps of ${limit.step}` : ""} mm.`,
          });
        }
      }
    }
  }

  const valid = violations.length === 0;
  if (!valid) {
    return { valid, violations };
  }

  // Normalised output follows catalogue order and only carries known groups.
  const orderedSelections: Record<string, string> = {};
  for (const group of groups) {
    const chosen = selections[group.key];
    if (chosen) orderedSelections[group.key] = chosen;
  }

  const normalized: Configuration = {
    selections: orderedSelections,
    ...(input.configuration.dimensions ? { dimensions: input.configuration.dimensions } : {}),
  };

  return { valid, normalized, violations };
}

/**
 * Resolves the product and runs validation. Shared by validation and pricing
 * so the pricing path never repeats the workspace or product queries.
 */
export async function resolveConfigurationValidation(input: ValidationInput): Promise<{
  product: ConfigurableProduct;
  outcome: ValidationOutcome;
}> {
  const workspaceId = input.workspaceId ?? (await getDefaultWorkspaceId());
  if (!workspaceId) {
    throw new HttpError(404, "NOT_FOUND", "The catalogue is not provisioned yet.");
  }

  const product = await loadConfigurableProduct(workspaceId, input.productId);
  if (!product) {
    throw new HttpError(404, "NOT_FOUND", "That product does not exist or is not published.");
  }

  return { product, outcome: evaluateConfiguration(product, input) };
}

/**
 * Server-authoritative configuration validation.
 */
export async function validateConfiguration(input: ValidationInput): Promise<ValidationOutcome> {
  const { outcome } = await resolveConfigurationValidation(input);
  return outcome;
}

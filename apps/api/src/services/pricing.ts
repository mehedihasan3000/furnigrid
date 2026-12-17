import {
  estimateSchema,
  type Configuration,
  type Estimate,
  type Violation,
} from "@furnigrid/contracts";
import { getPrisma } from "@furnigrid/database";

import { HttpError } from "../lib/http-error.js";
import { getDefaultWorkspaceId } from "../lib/workspace.js";
import { validateConfiguration } from "./validation.js";

export type PricingOutcome =
  | { valid: true; estimate: Estimate; configuration: Configuration }
  | { valid: false; violations: Violation[] };

/**
 * Authoritative, deterministic price for a configuration (FR-PRICE-01..03).
 *
 * Validation runs first and is the single authority for what is priceable, so
 * an invalid configuration never produces a number. The price itself is always
 * additive and integer-only: `Product.basePriceMinor` plus every selected
 * option's `priceAdjustmentMinor`, as defined by the active
 * `base_plus_options` price rule. The client never supplies money values.
 */
export async function estimateConfigurationPrice(input: {
  productId: string;
  schemaVersion: number;
  configuration: Configuration;
  workspaceId?: string;
}): Promise<PricingOutcome> {
  const validation = await validateConfiguration(input);
  if (!validation.valid || !validation.normalized) {
    return { valid: false, violations: validation.violations };
  }

  const workspaceId = input.workspaceId ?? (await getDefaultWorkspaceId());
  if (!workspaceId) {
    throw new HttpError(404, "NOT_FOUND", "The catalogue is not provisioned yet.");
  }

  const prisma = getPrisma();
  const product = await prisma.product.findFirst({
    where: { id: input.productId, workspaceId, status: "PUBLISHED" },
    select: {
      basePriceMinor: true,
      currency: true,
      optionGroups: {
        orderBy: { sortOrder: "asc" },
        select: {
          key: true,
          label: true,
          options: {
            where: { active: true },
            orderBy: { sortOrder: "asc" },
            select: { key: true, label: true, priceAdjustmentMinor: true },
          },
        },
      },
      priceRules: {
        where: { active: true, ruleType: "base_plus_options" },
        orderBy: { version: "desc" },
        take: 1,
        select: { version: true },
      },
    },
  });

  // Validation just confirmed the product exists and is published; losing it
  // here would mean it was unpublished mid-request.
  if (!product) {
    throw new HttpError(404, "NOT_FOUND", "That product does not exist or is not published.");
  }

  const rule = product.priceRules[0];
  if (!rule) {
    throw new HttpError(
      409,
      "CONFLICT",
      "This piece has no active price rule, so it cannot be priced yet.",
    );
  }

  // `normalized` follows catalogue order and only carries known groups, so the
  // breakdown is stable for the same configuration.
  const adjustments: { label: string; amountMinor: number }[] = [];
  for (const group of product.optionGroups) {
    const chosen = validation.normalized.selections[group.key];
    if (!chosen) continue;
    const option = group.options.find((candidate) => candidate.key === chosen);
    if (!option || option.priceAdjustmentMinor === 0) continue;
    adjustments.push({
      label: `${group.label}: ${option.label}`,
      amountMinor: option.priceAdjustmentMinor,
    });
  }

  const totalMinor =
    product.basePriceMinor +
    adjustments.reduce((sum, adjustment) => sum + adjustment.amountMinor, 0);

  if (totalMinor < 0) {
    // Only reachable with corrupt catalogue adjustments (e.g. a discount larger
    // than the base price); refuse to return a negative price to a customer.
    throw new HttpError(500, "INTERNAL_ERROR", "The price rule produced a negative total.");
  }

  return {
    valid: true,
    configuration: validation.normalized,
    estimate: estimateSchema.parse({
      currency: product.currency,
      basePriceMinor: product.basePriceMinor,
      adjustments,
      totalMinor,
      pricedAt: new Date().toISOString(),
      priceRuleVersion: rule.version,
    }),
  };
}

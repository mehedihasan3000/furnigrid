import {
  estimateSchema,
  type Configuration,
  type Estimate,
  type Violation,
} from "@furnigrid/contracts";

import { HttpError } from "../lib/http-error.js";
import {
  resolveConfigurationValidation,
  type ConfigurableProduct,
  type ValidationInput,
} from "./validation.js";

export type PricingOutcome =
  | { valid: true; estimate: Estimate; configuration: Configuration }
  | { valid: false; violations: Violation[] };

/**
 * Pure estimate calculation from an already-resolved product and a validated,
 * normalized configuration. Kept separate from the database read so the
 * integer PKR arithmetic and breakdown ordering can be unit tested
 * (SRS A§14.1) and shared by validation/pricing (NFR-PERF-04).
 */
export function calculateEstimate(
  product: ConfigurableProduct,
  normalized: Configuration,
  pricedAt: string,
): Estimate {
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
    const chosen = normalized.selections[group.key];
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

  return estimateSchema.parse({
    currency: product.currency,
    basePriceMinor: product.basePriceMinor,
    adjustments,
    totalMinor,
    pricedAt,
    priceRuleVersion: rule.version,
  });
}

/**
 * Authoritative, deterministic price for a configuration (FR-PRICE-01..03).
 *
 * Validation runs first and is the single authority for what is priceable, so
 * an invalid configuration never produces a number. The price itself is always
 * additive and integer-only: `Product.basePriceMinor` plus every selected
 * option's `priceAdjustmentMinor`, as defined by the active
 * `base_plus_options` price rule. The client never supplies money values.
 *
 * Validation and pricing share one product read model so each estimate is one
 * database round trip after the workspace is resolved (SRS NFR-PERF-04).
 */
export async function estimateConfigurationPrice(input: ValidationInput): Promise<PricingOutcome> {
  const { product, outcome: validation } = await resolveConfigurationValidation(input);
  if (!validation.valid || !validation.normalized) {
    return { valid: false, violations: validation.violations };
  }

  return {
    valid: true,
    configuration: validation.normalized,
    estimate: calculateEstimate(product, validation.normalized, new Date().toISOString()),
  };
}

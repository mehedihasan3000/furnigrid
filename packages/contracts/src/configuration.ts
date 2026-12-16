import { z } from "zod";

import { isoDateTimeSchema } from "./common";
import { currencySchema } from "./money";

/**
 * `selections` maps an option-group key (`finish`) to an option key (`walnut`).
 * Group keys and option keys are stable; the model never sees database IDs for
 * options, only product IDs.
 */
export const optionSelectionsSchema = z.record(z.string().min(1), z.string().min(1));

export type OptionSelections = z.infer<typeof optionSelectionsSchema>;

/**
 * Dimensions are optional because not every asset supports scaling. The MVP
 * hero desk does not expose a width option, so the UI must not invent one.
 */
export const dimensionsSchema = z
  .object({
    widthMm: z.number().int().positive(),
    depthMm: z.number().int().positive(),
    heightMm: z.number().int().positive(),
  })
  .partial();

export type Dimensions = z.infer<typeof dimensionsSchema>;

export const configurationSchema = z.object({
  dimensions: dimensionsSchema.optional(),
  selections: optionSelectionsSchema,
});

export type Configuration = z.infer<typeof configurationSchema>;

export const violationCodeSchema = z.enum([
  "OPTION_NOT_AVAILABLE",
  "UNKNOWN_GROUP",
  "REQUIRED_GROUP_MISSING",
  "INCOMPATIBLE_COMBINATION",
  "DIMENSION_OUT_OF_RANGE",
  "PRODUCT_NOT_FOUND",
  "SCHEMA_VERSION_MISMATCH",
]);

export type ViolationCode = z.infer<typeof violationCodeSchema>;

export const violationSchema = z.object({
  group: z.string().optional(),
  option: z.string().optional(),
  code: violationCodeSchema,
  message: z.string().optional(),
});

export type Violation = z.infer<typeof violationSchema>;

export const configurationRefSchema = z.object({
  productId: z.uuid(),
  schemaVersion: z.number().int().positive(),
  configuration: configurationSchema,
});

export type ConfigurationRef = z.infer<typeof configurationRefSchema>;

/**
 * Declarative compatibility rule (docs/DATA_MODEL.md §6). Rules are authored by
 * admins, stored as JSON on `CompatibilityRule`, and read back here with Zod so
 * malformed rows never crash validation.
 */
export const ruleConditionSchema = z.object({
  group: z.string().min(1),
  option: z.string().min(1),
});

export type RuleCondition = z.infer<typeof ruleConditionSchema>;

export const ruleConsequenceSchema = z.union([
  z.object({
    group: z.string().min(1),
    deny: z.array(z.string().min(1)).min(1),
  }),
  z.object({
    requires: z
      .array(
        z.object({
          group: z.string().min(1),
          allow: z.array(z.string().min(1)).min(1),
        }),
      )
      .min(1),
  }),
]);

export type RuleConsequence = z.infer<typeof ruleConsequenceSchema>;

export const dimensionLimitSchema = z
  .object({
    min: z.number().int().positive(),
    max: z.number().int().positive(),
    step: z.number().int().positive().optional(),
  })
  .refine((limit) => limit.min <= limit.max, {
    message: "min must not be greater than max",
  });

export const dimensionLimitsSchema = z
  .object({
    widthMm: dimensionLimitSchema.optional(),
    depthMm: dimensionLimitSchema.optional(),
    heightMm: dimensionLimitSchema.optional(),
  })
  .partial();

export const compatibilityRuleDefinitionSchema = z.object({
  all: z.array(
    z.object({
      if: ruleConditionSchema,
      then: ruleConsequenceSchema,
    }),
  ),
  dimensions: dimensionLimitsSchema.optional(),
});

export type CompatibilityRuleDefinition = z.infer<typeof compatibilityRuleDefinitionSchema>;

export const validateConfigurationRequestSchema = configurationRefSchema;

export type ValidateConfigurationRequest = z.infer<typeof validateConfigurationRequestSchema>;

export const validateConfigurationResponseSchema = z.object({
  valid: z.boolean(),
  normalized: configurationSchema.optional(),
  violations: z.array(violationSchema),
});

export type ValidateConfigurationResponse = z.infer<typeof validateConfigurationResponseSchema>;

export const priceAdjustmentSchema = z.object({
  label: z.string().min(1),
  amountMinor: z.number().int(),
});

export type PriceAdjustment = z.infer<typeof priceAdjustmentSchema>;

export const estimateSchema = z.object({
  currency: currencySchema,
  basePriceMinor: z.number().int().nonnegative(),
  adjustments: z.array(priceAdjustmentSchema),
  totalMinor: z.number().int().nonnegative(),
  pricedAt: isoDateTimeSchema,
  priceRuleVersion: z.number().int().positive(),
});

export type Estimate = z.infer<typeof estimateSchema>;

export const estimateRequestSchema = configurationRefSchema;

export type EstimateRequest = z.infer<typeof estimateRequestSchema>;

/**
 * `400` body when the configuration cannot be priced. The estimate endpoint
 * validates first, so it explains itself with the same shape as `/validate`.
 */
export const estimateRejectedResponseSchema = z.object({
  valid: z.literal(false),
  violations: z.array(violationSchema),
});

export type EstimateRejectedResponse = z.infer<typeof estimateRejectedResponseSchema>;

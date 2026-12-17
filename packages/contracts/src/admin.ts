import { z } from "zod";

import { productStatusSchema } from "./catalogue";
import { isoDateTimeSchema, uuidSchema } from "./common";
import { moneyDeltaSchema, moneySchema } from "./money";
import { quoteDetailSchema, quoteStatusSchema, quoteSummarySchema } from "./quote";

/**
 * Product photos are either hosted on ImgBB (the free-tier host this project
 * standardised on) or bundled local fallback SVGs. Anything else - including
 * `javascript:` URLs and arbitrary third-party hosts - is rejected before it
 * can reach the public catalogue.
 */
export const productImageUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine(
    (value) =>
      /^https:\/\/i\.ibb\.co\/[A-Za-z0-9]+\/[A-Za-z0-9._-]+$/.test(value) ||
      /^\/fallback\/[a-z0-9-]+\.svg$/.test(value),
    "Image URLs must be an ImgBB direct link (https://i.ibb.co/...) or a bundled /fallback/*.svg asset.",
  );

export const productSlugSchema = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers, and single hyphens.");

/** Option-group and option keys are stable identifiers used by bindings and selections. */
export const optionKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .regex(/^[a-z][a-z0-9_]*$/, "Use lowercase letters, numbers, and underscores.");

export const adminOptionSchema = z.object({
  id: uuidSchema,
  key: z.string().min(1),
  label: z.string().min(1),
  priceAdjustment: moneyDeltaSchema,
  active: z.boolean(),
  sortOrder: z.number().int(),
});
export type AdminOption = z.infer<typeof adminOptionSchema>;

export const adminOptionGroupSchema = z.object({
  id: uuidSchema,
  key: z.string().min(1),
  label: z.string().min(1),
  required: z.boolean(),
  sortOrder: z.number().int(),
  options: z.array(adminOptionSchema),
});
export type AdminOptionGroup = z.infer<typeof adminOptionGroupSchema>;

export const adminProductSchema = z.object({
  id: uuidSchema,
  slug: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  category: z.string().min(1),
  basePrice: moneySchema,
  status: productStatusSchema,
  schemaVersion: z.number().int().positive(),
  imageUrl: z.string().min(1).nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  optionGroups: z.array(adminOptionGroupSchema),
});
export type AdminProduct = z.infer<typeof adminProductSchema>;

export const adminProductListResponseSchema = z.object({
  data: z.array(adminProductSchema),
});
export type AdminProductListResponse = z.infer<typeof adminProductListResponseSchema>;

export const createAdminProductSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: productSlugSchema,
  description: z.string().trim().min(1).max(2000),
  category: z.string().trim().min(2).max(60),
  basePriceMinor: z.number().int().nonnegative(),
  imageUrl: productImageUrlSchema.optional(),
});
export type CreateAdminProduct = z.infer<typeof createAdminProductSchema>;

const hasDefinedField = (value: Record<string, unknown>) =>
  Object.values(value).some((entry) => entry !== undefined);

export const updateAdminProductSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().min(1).max(2000).optional(),
    category: z.string().trim().min(2).max(60).optional(),
    basePriceMinor: z.number().int().nonnegative().optional(),
    imageUrl: productImageUrlSchema.optional(),
    status: productStatusSchema.optional(),
  })
  .refine(hasDefinedField, { message: "Provide at least one field to update." });
export type UpdateAdminProduct = z.infer<typeof updateAdminProductSchema>;

export const createOptionGroupSchema = z.object({
  key: optionKeySchema,
  label: z.string().trim().min(1).max(80),
  required: z.boolean().default(true),
  sortOrder: z.number().int().nonnegative().optional(),
});
export type CreateOptionGroup = z.infer<typeof createOptionGroupSchema>;

export const updateOptionGroupSchema = z
  .object({
    label: z.string().trim().min(1).max(80).optional(),
    required: z.boolean().optional(),
    sortOrder: z.number().int().nonnegative().optional(),
  })
  .refine(hasDefinedField, { message: "Provide at least one field to update." });
export type UpdateOptionGroup = z.infer<typeof updateOptionGroupSchema>;

export const createOptionSchema = z.object({
  key: optionKeySchema,
  label: z.string().trim().min(1).max(80),
  priceAdjustmentMinor: z.number().int(),
  sortOrder: z.number().int().nonnegative().optional(),
});
export type CreateOption = z.infer<typeof createOptionSchema>;

export const updateOptionSchema = z
  .object({
    label: z.string().trim().min(1).max(80).optional(),
    priceAdjustmentMinor: z.number().int().optional(),
    active: z.boolean().optional(),
    sortOrder: z.number().int().nonnegative().optional(),
  })
  .refine(hasDefinedField, { message: "Provide at least one field to update." });
export type UpdateOption = z.infer<typeof updateOptionSchema>;

/** Admin quote rows carry the customer account and the frozen quote summary. */
export const adminQuoteSummarySchema = quoteSummarySchema.extend({
  customerName: z.string().min(1),
  customerEmail: z.email(),
});
export type AdminQuoteSummary = z.infer<typeof adminQuoteSummarySchema>;

export const adminQuoteDetailSchema = quoteDetailSchema.extend({
  customerName: z.string().min(1),
  customerEmail: z.email(),
});
export type AdminQuoteDetail = z.infer<typeof adminQuoteDetailSchema>;

export const adminQuoteListQuerySchema = z.object({
  status: quoteStatusSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().min(1).optional(),
});
export type AdminQuoteListQuery = z.infer<typeof adminQuoteListQuerySchema>;

export const adminQuoteListResponseSchema = z.object({
  data: z.array(adminQuoteSummarySchema),
  nextCursor: z.string().nullable(),
});
export type AdminQuoteListResponse = z.infer<typeof adminQuoteListResponseSchema>;

export const adminAnalyticsSummarySchema = z.object({
  generatedAt: isoDateTimeSchema,
  quotesByStatus: z.object({
    SUBMITTED: z.number().int().nonnegative(),
    UNDER_REVIEW: z.number().int().nonnegative(),
    QUOTED: z.number().int().nonnegative(),
    ACCEPTED: z.number().int().nonnegative(),
    DECLINED: z.number().int().nonnegative(),
    CLOSED: z.number().int().nonnegative(),
  }),
  openQuotes: z.number().int().nonnegative(),
  quotesLast7Days: z.number().int().nonnegative(),
  designs: z.number().int().nonnegative(),
  products: z.number().int().nonnegative(),
  publishedProducts: z.number().int().nonnegative(),
  customers: z.number().int().nonnegative(),
});
export type AdminAnalyticsSummary = z.infer<typeof adminAnalyticsSummarySchema>;

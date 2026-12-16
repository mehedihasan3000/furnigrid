import { z } from "zod";

import { moneyDeltaSchema, moneySchema } from "./money";

export const productStatusSchema = z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]);

export type ProductStatus = z.infer<typeof productStatusSchema>;

export const productImageSchema = z.object({
  url: z.string().min(1),
  alt: z.string().min(1),
});

export type ProductImage = z.infer<typeof productImageSchema>;

/**
 * `url` is a static path (`/models/...`) for GLBs or an ImgBB URL for images.
 * License metadata travels with the asset so attribution survives export.
 */
export const modelAssetSchema = z.object({
  url: z.string().min(1),
  license: z.string().min(1),
  attribution: z.string().optional(),
});

export type ModelAsset = z.infer<typeof modelAssetSchema>;

export const optionSchema = z.object({
  id: z.uuid(),
  key: z.string().min(1),
  label: z.string().min(1),
  priceAdjustment: moneyDeltaSchema,
});

export type Option = z.infer<typeof optionSchema>;

export const optionGroupSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  required: z.boolean(),
  options: z.array(optionSchema).min(1),
});

export type OptionGroup = z.infer<typeof optionGroupSchema>;

export const productSummarySchema = z.object({
  id: z.uuid(),
  slug: z.string().min(1),
  name: z.string().min(1),
  category: z.string().min(1),
  basePrice: moneySchema,
  imageUrl: z.string().min(1).nullable(),
});

export type ProductSummary = z.infer<typeof productSummarySchema>;

export const productDetailSchema = productSummarySchema.extend({
  description: z.string(),
  schemaVersion: z.number().int().positive(),
  images: z.array(productImageSchema),
  /** Null means the product is image-only; the configurator is not offered. */
  model: modelAssetSchema.nullable(),
  optionGroups: z.array(optionGroupSchema),
});

export type ProductDetail = z.infer<typeof productDetailSchema>;

export const productListResponseSchema = z.object({
  data: z.array(productSummarySchema),
  nextCursor: z.string().nullable(),
});

export type ProductListResponse = z.infer<typeof productListResponseSchema>;

export const productListQuerySchema = z.object({
  category: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().min(1).optional(),
});

export type ProductListQuery = z.infer<typeof productListQuerySchema>;

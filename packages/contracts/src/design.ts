import { z } from "zod";

import { isoDateTimeSchema, uuidSchema } from "./common";
import { configurationRefSchema, estimateSchema } from "./configuration";
import { moneySchema } from "./money";

export const createDesignRequestSchema = configurationRefSchema.extend({
  name: z.string().trim().min(1).max(120).optional(),
});

export type CreateDesignRequest = z.infer<typeof createDesignRequestSchema>;

export const createDesignResponseSchema = z.object({
  designId: uuidSchema,
  snapshotId: uuidSchema,
  price: moneySchema,
});

export type CreateDesignResponse = z.infer<typeof createDesignResponseSchema>;

export const designSnapshotSchema = z.object({
  id: uuidSchema,
  schemaVersion: z.number().int().positive(),
  configuration: z.unknown(),
  price: estimateSchema,
  createdAt: isoDateTimeSchema,
});

export type DesignSnapshot = z.infer<typeof designSnapshotSchema>;

export const designSummarySchema = z.object({
  id: uuidSchema,
  name: z.string(),
  productId: uuidSchema,
  productName: z.string(),
  totalMinor: z.number().int().nonnegative(),
  currency: z.literal("PKR"),
  updatedAt: isoDateTimeSchema,
});

export type DesignSummary = z.infer<typeof designSummarySchema>;

export const designDetailSchema = designSummarySchema.extend({
  snapshots: z.array(designSnapshotSchema),
});

export type DesignDetail = z.infer<typeof designDetailSchema>;

export const designListResponseSchema = z.object({
  data: z.array(designSummarySchema),
  nextCursor: z.string().nullable(),
});

export type DesignListResponse = z.infer<typeof designListResponseSchema>;

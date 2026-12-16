import { z } from "zod";

import { isoDateTimeSchema, uuidSchema } from "./common";

export const quoteStatusSchema = z.enum([
  "SUBMITTED",
  "UNDER_REVIEW",
  "QUOTED",
  "ACCEPTED",
  "DECLINED",
  "CLOSED",
]);

export type QuoteStatus = z.infer<typeof quoteStatusSchema>;

export const contactSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid phone number"),
  city: z.string().trim().min(2).max(80),
  email: z.email().optional(),
});

export type Contact = z.infer<typeof contactSchema>;

export const createQuoteRequestSchema = z.object({
  snapshotId: uuidSchema,
  contact: contactSchema,
  notes: z.string().trim().max(1000).optional(),
});

export type CreateQuoteRequest = z.infer<typeof createQuoteRequestSchema>;

export const quoteSummarySchema = z.object({
  id: uuidSchema,
  reference: z.string().min(1),
  status: quoteStatusSchema,
  productId: uuidSchema,
  productName: z.string(),
  totalMinor: z.number().int().nonnegative(),
  currency: z.literal("PKR"),
  createdAt: isoDateTimeSchema,
});

export type QuoteSummary = z.infer<typeof quoteSummarySchema>;

export const quoteDetailSchema = quoteSummarySchema.extend({
  snapshotId: uuidSchema,
  notes: z.string().nullable(),
  contact: contactSchema,
});

export type QuoteDetail = z.infer<typeof quoteDetailSchema>;

export const quoteListResponseSchema = z.object({
  data: z.array(quoteSummarySchema),
  nextCursor: z.string().nullable(),
});

export type QuoteListResponse = z.infer<typeof quoteListResponseSchema>;

export const QUOTE_TRANSITIONS: Record<QuoteStatus, readonly QuoteStatus[]> = {
  SUBMITTED: ["UNDER_REVIEW", "CLOSED"],
  UNDER_REVIEW: ["QUOTED", "DECLINED", "CLOSED"],
  QUOTED: ["ACCEPTED", "DECLINED", "CLOSED"],
  ACCEPTED: ["CLOSED"],
  DECLINED: ["CLOSED"],
  CLOSED: [],
};

export const updateQuoteStatusRequestSchema = z.object({
  status: quoteStatusSchema,
  note: z.string().trim().max(500).optional(),
});

export type UpdateQuoteStatusRequest = z.infer<typeof updateQuoteStatusRequestSchema>;

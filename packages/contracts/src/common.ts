import { z } from "zod";

/** Stable, client-safe error codes shared by the API and the web app. */
export const apiErrorCodeSchema = z.enum([
  "VALIDATION_ERROR",
  "CONFIGURATION_INVALID",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "UNPROCESSABLE",
  "RATE_LIMITED",
  "PROVIDER_ERROR",
  "SERVICE_WAKING",
  "NOT_IMPLEMENTED",
  "SERVICE_UNAVAILABLE",
  "INTERNAL_ERROR",
]);

export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;

export const apiErrorSchema = z.object({
  error: z.object({
    code: apiErrorCodeSchema,
    message: z.string(),
    details: z.unknown().optional(),
    requestId: z.string(),
  }),
});

export type ApiError = z.infer<typeof apiErrorSchema>;

export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().min(1).optional(),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

/** ISO 8601 UTC timestamp, e.g. `2026-12-16T10:15:00.000Z`. */
export const isoDateTimeSchema = z.iso.datetime();

export const uuidSchema = z.uuid();

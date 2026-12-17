import { uuidSchema } from "@furnigrid/contracts";

import { HttpError } from "./http-error.js";

/**
 * Opaque id cursors, shared by the catalogue and the customer design list so
 * callers never depend on ids or ordering internals.
 */
export function encodeCursor(id: string): string {
  return Buffer.from(id, "utf8").toString("base64url");
}

export function decodeCursor(cursor: string): string {
  try {
    const id = Buffer.from(cursor, "base64url").toString("utf8");
    if (uuidSchema.safeParse(id).success) return id;
  } catch {
    // Fall through to the shared error below.
  }
  throw new HttpError(400, "VALIDATION_ERROR", "The pagination cursor is invalid.");
}

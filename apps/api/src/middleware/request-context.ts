import { randomUUID } from "node:crypto";

import type { RequestHandler } from "express";

import { logger } from "../lib/logger.js";

/**
 * Every response carries `x-request-id`; errors repeat it so a user can quote
 * one identifier when reporting a problem.
 */
export const requestContext: RequestHandler = (req, res, next) => {
  const supplied = req.header("x-request-id");
  const requestId = supplied && supplied.length <= 128 ? supplied : randomUUID();
  res.locals.requestId = requestId;
  res.setHeader("x-request-id", requestId);

  const startedAt = process.hrtime.bigint();
  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    logger.info(
      {
        requestId,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs: Math.round(durationMs),
      },
      "request",
    );
  });

  next();
};

export function getRequestId(res: { locals: Record<string, unknown> }): string {
  const value = res.locals.requestId;
  return typeof value === "string" ? value : "unknown";
}

import type { RequestHandler } from "express";

import { HttpError } from "../lib/http-error.js";
import { env } from "../env.js";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
const MAX_TRACKED_CLIENTS = 5_000;

/**
 * Fixed-window, in-memory limiter for public endpoints. It is per process:
 * good enough for the single Render instance this build runs on, and honest
 * about not being a distributed limit.
 */
export function rateLimit(options?: { windowMs?: number; max?: number }): RequestHandler {
  const windowMs = options?.windowMs ?? env.rateLimitWindowMs;
  const max = options?.max ?? env.rateLimitMax;

  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip ?? "unknown";

    if (buckets.size > MAX_TRACKED_CLIENTS) {
      for (const [client, bucket] of buckets) {
        if (bucket.resetAt <= now) buckets.delete(client);
      }
    }

    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;

    const remaining = Math.max(max - bucket.count, 0);
    res.setHeader("RateLimit-Limit", String(max));
    res.setHeader("RateLimit-Remaining", String(remaining));
    res.setHeader("RateLimit-Reset", String(Math.ceil((bucket.resetAt - now) / 1000)));

    if (bucket.count > max) {
      const retryAfter = Math.max(Math.ceil((bucket.resetAt - now) / 1000), 1);
      res.setHeader("Retry-After", String(retryAfter));
      next(new HttpError(429, "RATE_LIMITED", "Too many requests. Try again shortly."));
      return;
    }

    next();
  };
}

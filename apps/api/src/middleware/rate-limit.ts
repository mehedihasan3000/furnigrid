import type { RequestHandler, Response } from "express";

import { HttpError } from "../lib/http-error.js";
import { env } from "../env.js";

type Bucket = { count: number; resetAt: number };

const MAX_TRACKED_CLIENTS = 5_000;
const buckets = new Map<string, Bucket>();
const agentBuckets = new Map<string, Bucket>();
const authBuckets = new Map<string, Bucket>();

type LimitOptions = {
  windowMs?: number;
  max?: number;
  ipMax?: number;
};

function prune(map: Map<string, Bucket>, now: number): void {
  if (map.size <= MAX_TRACKED_CLIENTS) return;
  for (const [client, bucket] of map) {
    if (bucket.resetAt <= now) map.delete(client);
  }
}

/**
 * Applies one fixed-window check and writes the standard rate-limit headers.
 * Returns true when the request is allowed, otherwise sends `429 RATE_LIMITED`.
 */
function enforce(
  map: Map<string, Bucket>,
  key: string,
  max: number,
  windowMs: number,
  res: Response,
  onLimited: () => void,
): boolean {
  const now = Date.now();
  prune(map, now);

  let bucket = map.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    map.set(key, bucket);
  }
  bucket.count += 1;

  const remaining = Math.max(max - bucket.count, 0);
  res.setHeader("RateLimit-Limit", String(max));
  res.setHeader("RateLimit-Remaining", String(remaining));
  res.setHeader("RateLimit-Reset", String(Math.ceil((bucket.resetAt - now) / 1000)));

  if (bucket.count > max) {
    const retryAfter = Math.max(Math.ceil((bucket.resetAt - now) / 1000), 1);
    res.setHeader("Retry-After", String(retryAfter));
    onLimited();
    return false;
  }
  return true;
}

/**
 * Fixed-window, in-memory limiter for public endpoints. It is per process:
 * good enough for the single Render instance this build runs on, and honest
 * about not being a distributed limit.
 */
export function rateLimit(options?: LimitOptions): RequestHandler {
  const windowMs = options?.windowMs ?? env.rateLimitWindowMs;
  const max = options?.max ?? env.rateLimitMax;

  return (req, res, next) => {
    const key = req.ip ?? "unknown";
    const allowed = enforce(buckets, key, max, windowMs, res, () =>
      next(new HttpError(429, "RATE_LIMITED", "Too many requests. Try again shortly.")),
    );
    if (allowed) next();
  };
}

/**
 * Agent-specific limiter (SRS §6.5): signed-in callers get a stricter per-user
 * budget, while guests share a per-IP budget. It must run after
 * `optionalSession` so `req.auth` is populated. Keys are scoped separately
 * from the public limiter so no route can exhaust another route's budget.
 */
export function agentRateLimit(options?: LimitOptions): RequestHandler {
  const windowMs = options?.windowMs ?? env.agentRateLimitWindowMs;
  const userMax = options?.max ?? env.agentRateLimitMax;
  const ipMax = options?.ipMax ?? env.agentRateLimitIpMax;

  return (req, res, next) => {
    const userId = req.auth?.user.id;
    const key = userId ? `user:${userId}` : `ip:${req.ip ?? "unknown"}`;
    const max = userId ? userMax : ipMax;
    const allowed = enforce(agentBuckets, key, max, windowMs, res, () =>
      next(
        new HttpError(
          429,
          "RATE_LIMITED",
          "The assistant is busy. Try again in a minute or use the manual configurator.",
        ),
      ),
    );
    if (allowed) next();
  };
}

/**
 * Credential-endpoint limiter (SRS 12.1): sign-in and sign-up share one
 * per-IP fixed window so password guessing and account-farm signups cannot
 * exhaust auth or database capacity. Runs before Better Auth touches Prisma,
 * and uses its own bucket map so it never affects public or agent budgets.
 */
export function authRateLimit(options?: LimitOptions): RequestHandler {
  const windowMs = options?.windowMs ?? env.authRateLimitWindowMs;
  const max = options?.max ?? env.authRateLimitMax;

  return (req, res, next) => {
    const key = req.ip ?? "unknown";
    const allowed = enforce(authBuckets, key, max, windowMs, res, () =>
      next(new HttpError(429, "RATE_LIMITED", "Too many sign-in attempts. Try again shortly.")),
    );
    if (allowed) next();
  };
}

/** Test/verification hook: clears the in-memory window state. */
export function resetRateLimits(): void {
  buckets.clear();
  agentBuckets.clear();
  authBuckets.clear();
}

/** Test/verification hook for the agent limiter only. */
export function resetAgentRateLimits(): void {
  agentBuckets.clear();
}

/** Test/verification hook for the auth limiter only. */
export function resetAuthRateLimits(): void {
  authBuckets.clear();
}

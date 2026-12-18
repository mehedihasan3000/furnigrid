import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import type { Request, Response } from "express";

import { HttpError } from "../lib/http-error.js";
import {
  agentRateLimit,
  rateLimit,
  resetAgentRateLimits,
  resetRateLimits,
} from "../middleware/rate-limit.js";

type FakeResponse = {
  headers: Map<string, string>;
  setHeader: (name: string, value: string) => void;
};

function fakeRequest(options: { userId?: string; ip?: string } = {}): Request {
  const req = {
    ip: options.ip ?? "203.0.113.10",
    headers: {},
  } as unknown as Request;
  if (options.userId) {
    req.auth = {
      user: {
        id: options.userId,
        name: "Test",
        email: "test@example.com",
        role: "CUSTOMER",
      },
      session: { id: "session", expiresAt: new Date() },
      role: "CUSTOMER",
      workspace: null,
    };
  }
  return req;
}

function fakeResponse(): FakeResponse {
  const headers = new Map<string, string>();
  return {
    headers,
    setHeader(name, value) {
      headers.set(name.toLowerCase(), value);
    },
  };
}

function run(
  handler: ReturnType<typeof agentRateLimit>,
  req: Request,
): { allowed: boolean; error?: unknown; res: FakeResponse } {
  const res = fakeResponse();
  let error: unknown;
  let allowed = false;
  handler(req, res as unknown as Response, (nextError?: unknown) => {
    if (nextError) error = nextError;
    else allowed = true;
  });
  return { allowed, error, res };
}

describe("agentRateLimit (SRS §6.5)", () => {
  beforeEach(() => {
    resetAgentRateLimits();
    resetRateLimits();
  });

  it("applies a stricter per-user window to signed-in callers", () => {
    const handler = agentRateLimit({ windowMs: 60_000, max: 2, ipMax: 5 });
    const alice = () => fakeRequest({ userId: "user-alice" });

    assert.equal(run(handler, alice()).allowed, true);
    assert.equal(run(handler, alice()).allowed, true);
    const limited = run(handler, alice());
    assert.equal(limited.allowed, false);
    assert.ok(limited.error instanceof HttpError);
    assert.equal(limited.error.status, 429);
    assert.equal(limited.error.code, "RATE_LIMITED");
    assert.equal(limited.res.headers.get("ratelimit-limit"), "2");
    assert.equal(limited.res.headers.get("ratelimit-remaining"), "0");
    assert.ok(Number(limited.res.headers.get("retry-after")) >= 1);
  });

  it("keeps per-user buckets isolated from each other and from the IP bucket", () => {
    const handler = agentRateLimit({ windowMs: 60_000, max: 1, ipMax: 1 });
    const ip = "203.0.113.20";

    assert.equal(run(handler, fakeRequest({ userId: "user-a", ip })).allowed, true);
    assert.equal(run(handler, fakeRequest({ userId: "user-b", ip })).allowed, true);
    // The shared IP is still unused for guests even though two signed-in users passed.
    assert.equal(run(handler, fakeRequest({ ip })).allowed, true);
  });

  it("shares a per-IP window across guests", () => {
    const handler = agentRateLimit({ windowMs: 60_000, max: 10, ipMax: 2 });
    const ip = "203.0.113.30";

    assert.equal(run(handler, fakeRequest({ ip })).allowed, true);
    assert.equal(run(handler, fakeRequest({ ip })).allowed, true);
    const limited = run(handler, fakeRequest({ ip }));
    assert.equal(limited.allowed, false);
    assert.equal(limited.res.headers.get("ratelimit-limit"), "2");
    assert.equal((limited.error as HttpError).code, "RATE_LIMITED");

    // A different IP is unaffected.
    assert.equal(run(handler, fakeRequest({ ip: "203.0.113.31" })).allowed, true);
  });

  it("returns the busy message safe for the panel", () => {
    const handler = agentRateLimit({ windowMs: 60_000, max: 1, ipMax: 1 });
    const req = fakeRequest({ ip: "203.0.113.40" });
    run(handler, req);
    const limited = run(handler, req);
    assert.match((limited.error as HttpError).message, /assistant is busy/i);
    assert.match((limited.error as HttpError).message, /manual configurator/i);
  });

  it("clears agent windows without touching the public limiter", () => {
    const publicHandler = rateLimit({ windowMs: 60_000, max: 1 });
    const agentHandler = agentRateLimit({ windowMs: 60_000, max: 1, ipMax: 1 });
    const req = fakeRequest({ ip: "203.0.113.50" });

    assert.equal(run(publicHandler, req).allowed, true);
    assert.equal(run(agentHandler, req).allowed, true);

    resetAgentRateLimits();
    assert.equal(run(agentHandler, req).allowed, true);
    assert.equal(run(publicHandler, req).allowed, false);

    resetRateLimits();
    assert.equal(run(publicHandler, req).allowed, true);
  });
});

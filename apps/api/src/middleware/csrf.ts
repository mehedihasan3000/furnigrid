import type { RequestHandler } from "express";

import { env } from "../env.js";
import { HttpError } from "../lib/http-error.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function originOf(value: string): string | null {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function carriesAuthCookie(req: Parameters<RequestHandler>[0]): boolean {
  const cookie = req.headers.cookie;
  if (!cookie) return false;
  return cookie.includes("session_token") || cookie.includes("fg_agent_guest=");
}

/**
 * CSRF check for every state-changing request (SRS 12.1, Deployment A§11).
 *
 * Better Auth validates the Origin for its own routes; this guard covers the
 * cookie-authenticated business routes (designs, quotes, admin, agent guest
 * cookie) and public POSTs. Modern browsers send Origin on unsafe requests, so
 * a foreign Origin/Referer is rejected before any body parsing or database
 * work. Requests with no browser context headers (curl, server-to-server,
 * verification scripts) are allowed only when they carry no session cookie;
 * a cookie-bearing mutation without an Origin is refused. `Origin: null`
 * (sandboxed frames, redirects) never matches the allowlist.
 */
export const sameOriginGuard: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  const originHeader = req.header("origin");
  const referer = originHeader ? null : req.header("referer");
  const candidate = originHeader ?? (referer ? originOf(referer) : null);

  if (candidate) {
    if (!env.trustedOrigins.includes(candidate)) {
      next(new HttpError(403, "FORBIDDEN", "This origin is not allowed to change FurniGrid data."));
      return;
    }
    next();
    return;
  }

  const fetchSite = req.header("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    next(new HttpError(403, "FORBIDDEN", "This origin is not allowed to change FurniGrid data."));
    return;
  }

  if (carriesAuthCookie(req)) {
    next(new HttpError(403, "FORBIDDEN", "Missing Origin header on a state-changing request."));
    return;
  }

  next();
};

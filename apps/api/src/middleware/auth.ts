import { isDatabaseConfigured } from "@furnigrid/database";
import type { AppRole } from "@furnigrid/contracts";
import { fromNodeHeaders } from "better-auth/node";
import type { Request, RequestHandler } from "express";

import { getAuth } from "../auth/auth.js";
import { ensureCustomerMembership, findMembership } from "../auth/roles.js";
import { HttpError } from "../lib/http-error.js";
import { logger } from "../lib/logger.js";

export type AuthContext = {
  user: { id: string; name: string; email: string; role: AppRole };
  session: { id: string; expiresAt: Date };
  role: AppRole;
  workspace: { id: string; name: string; slug: string; currency: string } | null;
};

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

/**
 * Verifies the signed cookie with Better Auth and resolves the workspace role
 * that authorization actually uses. Returns null when there is no session.
 */
async function resolveSession(req: Request): Promise<AuthContext | null> {
  if (!isDatabaseConfigured()) {
    throw new HttpError(
      503,
      "SERVICE_UNAVAILABLE",
      "Authentication is unavailable until the database is configured.",
    );
  }

  const session = await getAuth().api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  if (!session) return null;

  let membership = await findMembership(session.user.id);
  if (!membership) {
    // Sign-up attaches the workspace membership best-effort. If that hook
    // failed (or a customer predates the seeded workspace), repair it lazily
    // here so the account can still open its dashboard instead of hitting a
    // permanent 409 from /me.
    try {
      await ensureCustomerMembership(session.user.id);
      membership = await findMembership(session.user.id);
    } catch (error) {
      logger.warn({ err: error, userId: session.user.id }, "could not attach workspace membership");
    }
  }
  const role: AppRole = membership?.role === "ADMIN" ? "ADMIN" : "CUSTOMER";

  return {
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      role,
    },
    session: { id: session.session.id, expiresAt: session.session.expiresAt },
    role,
    workspace: membership?.workspace ?? null,
  };
}

/**
 * The single session gate for private routes. It verifies the signed cookie
 * with Better Auth, then resolves the workspace role that authorization
 * actually uses.
 */
export const requireSession: RequestHandler = async (req, _res, next) => {
  try {
    const ctx = await resolveSession(req);
    if (!ctx) {
      throw new HttpError(401, "UNAUTHENTICATED", "Sign in to continue.");
    }
    req.auth = ctx;
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * For routes that serve both signed-in customers and signed guest sessions
 * (the agent). A present but invalid session still fails closed via 401 only
 * when the caller tries to act as that user; otherwise guests proceed without
 * `req.auth`.
 */
export const optionalSession: RequestHandler = async (req, _res, next) => {
  try {
    const ctx = await resolveSession(req);
    if (ctx) req.auth = ctx;
    next();
  } catch (error) {
    next(error);
  }
};

/** Must run after `requireSession`; keeping it separate makes the intent explicit. */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (!req.auth) {
    next(new HttpError(401, "UNAUTHENTICATED", "Sign in to continue."));
    return;
  }

  if (req.auth.role !== "ADMIN") {
    next(new HttpError(403, "FORBIDDEN", "This area is for FurniGrid staff."));
    return;
  }

  next();
};

export function authContext(req: Request): AuthContext {
  if (!req.auth) {
    throw new HttpError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }
  return req.auth;
}

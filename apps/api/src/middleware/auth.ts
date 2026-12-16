import { isDatabaseConfigured } from "@furnigrid/database";
import type { AppRole } from "@furnigrid/contracts";
import { fromNodeHeaders } from "better-auth/node";
import type { Request, RequestHandler } from "express";

import { getAuth } from "../auth/auth.js";
import { findMembership } from "../auth/roles.js";
import { HttpError } from "../lib/http-error.js";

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
 * The single session gate. It verifies the signed cookie with Better Auth,
 * then resolves the workspace role that authorization actually uses.
 */
export const requireSession: RequestHandler = async (req, _res, next) => {
  try {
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

    if (!session) {
      throw new HttpError(401, "UNAUTHENTICATED", "Sign in to continue.");
    }

    const membership = await findMembership(session.user.id);
    const role: AppRole = membership?.role === "ADMIN" ? "ADMIN" : "CUSTOMER";

    req.auth = {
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

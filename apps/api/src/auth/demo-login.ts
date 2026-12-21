import { demoSignInInputSchema } from "@furnigrid/contracts";
import { fromNodeHeaders } from "better-auth/node";
import type { Request, Response } from "express";

import { env } from "../env.js";
import { HttpError } from "../lib/http-error.js";
import { getAuth } from "./auth.js";

const DEMO_UNAVAILABLE =
  "Demo sign-in is unavailable right now. Please sign in with your email and password.";

/**
 * Seeded accounts available to the one-click demo buttons. The passwords stay
 * in server env: the browser never receives them, it only picks an account.
 */
const demoAccounts = {
  customer: { email: "demo@furnigrid.pk", password: env.seedDemoPassword },
  admin: { email: "admin@furnigrid.pk", password: env.seedAdminPassword },
} as const;

/**
 * `POST /api/v1/auth/demo-login` — signs in a seeded demo account through the
 * same Better Auth flow as the regular credential endpoint and forwards the
 * HttpOnly session cookie. Mounted behind the shared auth rate limiter and
 * same-origin guard.
 */
export async function demoLogin(req: Request, res: Response): Promise<void> {
  const parsed = demoSignInInputSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new HttpError(400, "VALIDATION_ERROR", "Choose a demo account to continue.");
  }

  const account = demoAccounts[parsed.data.account];
  if (!account.password) {
    throw new HttpError(503, "SERVICE_UNAVAILABLE", DEMO_UNAVAILABLE);
  }

  const authResponse = await getAuth().api.signInEmail({
    body: { email: account.email, password: account.password },
    headers: fromNodeHeaders(req.headers),
    asResponse: true,
  });

  if (!authResponse.ok) {
    throw new HttpError(503, "SERVICE_UNAVAILABLE", DEMO_UNAVAILABLE);
  }

  const cookies = authResponse.headers.getSetCookie();
  if (cookies.length > 0) res.setHeader("Set-Cookie", cookies);

  const payload = (await authResponse.json()) as Record<string, unknown>;
  // The HttpOnly cookie is the credential; never also return the raw token.
  delete payload.token;
  res.status(200).json(payload);
}

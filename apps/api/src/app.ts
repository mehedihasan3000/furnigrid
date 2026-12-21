import { isDatabaseConfigured } from "@furnigrid/database";
import { toNodeHandler } from "better-auth/node";
import express, { type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";

import { getAuth } from "./auth/auth.js";
import { demoLogin } from "./auth/demo-login.js";
import { env } from "./env.js";
import { HttpError } from "./lib/http-error.js";
import { stripSessionToken } from "./middleware/auth-response.js";
import { sameOriginGuard } from "./middleware/csrf.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { authRateLimit } from "./middleware/rate-limit.js";
import { requestContext } from "./middleware/request-context.js";
import { apiRouter } from "./routes/index.js";

const AUTH_CREDENTIAL_PATH = /^\/api\/v1\/auth\/(?:sign-in|sign-up)(?:\/|$)/;

export function createApp() {
  const app = express();
  const credentialLimiter = authRateLimit();

  app.disable("x-powered-by");
  // TLS terminates at the reverse proxies in front of the container. The
  // configured hop count (1 locally for the Next rewrite, 2 in production for
  // Vercel + Render, overridable with TRUST_PROXY) makes req.ip come from the
  // proxy-appended X-Forwarded-For entry, so a client cannot spoof its own
  // address to reset rate-limit buckets and visitors do not share one bucket.
  app.set("trust proxy", env.trustProxy);

  // The API returns JSON only (plus 204s), so the CSP can be stricter than a
  // web page: nothing may be loaded, framed, or posted anywhere.
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      xFrameOptions: { action: "deny" },
      referrerPolicy: { policy: "no-referrer" },
      crossOriginResourcePolicy: { policy: "same-origin" },
    }),
  );
  app.use(requestContext);
  // State-changing requests must come from a trusted web origin (SRS 12.1).
  app.use(sameOriginGuard);

  // One-click demo sign-in: needs a JSON body and the same credential limiter
  // as regular sign-in, so it is mounted before Better Auth's raw-body
  // catch-all. The passwords are resolved from server env inside the handler.
  app.post(
    "/api/v1/auth/demo-login",
    express.json({ limit: "8kb" }),
    credentialLimiter,
    (req, res, next) => {
      void demoLogin(req, res).catch(next);
    },
  );

  // Better Auth verifies its own signed cookies and needs the raw request
  // body, so it is mounted before express.json(). It is reached through the
  // Next.js proxy, which keeps the cookie first-party. Credential endpoints
  // are rate-limited per IP before Better Auth touches the database.
  app.all(/^\/api\/v1\/auth(?:\/.*)?$/, (req, res, next) => {
    const pathname = req.originalUrl.split("?")[0] ?? "";
    if (req.method === "POST" && AUTH_CREDENTIAL_PATH.test(pathname)) {
      credentialLimiter(req, res, (error?: unknown) => {
        if (error) {
          next(error);
          return;
        }
        // The HttpOnly cookie is the credential; never also hand the raw
        // session token to browser JavaScript in the response body.
        stripSessionToken(req, res);
        handleAuth(req, res, next);
      });
      return;
    }
    handleAuth(req, res, next);
  });

  app.use(express.json({ limit: "64kb" }));

  app.use("/api/v1", apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

function handleAuth(req: Request, res: Response, next: NextFunction): void {
  if (!isDatabaseConfigured()) {
    next(
      new HttpError(
        503,
        "SERVICE_UNAVAILABLE",
        "Authentication is unavailable until the database is configured.",
      ),
    );
    return;
  }

  void toNodeHandler(getAuth())(req, res).catch(next);
}

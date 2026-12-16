import { isDatabaseConfigured } from "@furnigrid/database";
import { toNodeHandler } from "better-auth/node";
import express from "express";
import helmet from "helmet";

import { getAuth } from "./auth/auth.js";
import { HttpError } from "./lib/http-error.js";
import { errorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { requestContext } from "./middleware/request-context.js";
import { apiRouter } from "./routes/index.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  // Render terminates TLS in front of the container.
  app.set("trust proxy", 1);

  app.use(helmet());
  app.use(requestContext);

  // Better Auth verifies its own signed cookies and needs the raw request
  // body, so it is mounted before express.json(). It is reached through the
  // Next.js proxy, which keeps the cookie first-party.
  app.all(/^\/api\/v1\/auth(?:\/.*)?$/, (req, res, next) => {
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
  });

  app.use(express.json({ limit: "64kb" }));

  app.use("/api/v1", apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

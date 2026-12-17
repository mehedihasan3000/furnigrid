import { Router } from "express";

import { env } from "../env.js";
import { adminRouter } from "./admin.js";
import { agentRouter } from "./agent.js";
import { configurationsRouter } from "./configurations.js";
import { designsRouter } from "./designs.js";
import { healthRouter } from "./health.js";
import { meRouter } from "./me.js";
import { pricingRouter } from "./pricing.js";
import { productsRouter } from "./products.js";
import { quotesRouter } from "./quotes.js";

export const apiRouter = Router();

apiRouter.get("/", (_req, res) => {
  res.json({
    service: "furnigrid-api",
    version: env.version,
    status: "ok",
    endpoints: {
      health: "/api/v1/health",
      auth: "/api/v1/auth/*",
      products: "/api/v1/products",
      configurations: "/api/v1/configurations/validate",
      pricing: "/api/v1/pricing/estimate",
      me: "/api/v1/me",
      designs: "/api/v1/me/designs",
      quotes: "/api/v1/quotes",
      myQuotes: "/api/v1/me/quotes",
      adminOverview: "/api/v1/admin/overview",
      adminAnalytics: "/api/v1/admin/analytics/summary",
      adminProducts: "/api/v1/admin/products",
      adminQuotes: "/api/v1/admin/quotes",
      agent: "/api/v1/agent/conversations",
    },
  });
});

apiRouter.use(healthRouter);
apiRouter.use(productsRouter);
apiRouter.use(configurationsRouter);
apiRouter.use(pricingRouter);
apiRouter.use(meRouter);
apiRouter.use(designsRouter);
apiRouter.use(quotesRouter);
apiRouter.use(agentRouter);
apiRouter.use(adminRouter);

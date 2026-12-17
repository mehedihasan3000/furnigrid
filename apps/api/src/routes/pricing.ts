import {
  estimateRejectedResponseSchema,
  estimateRequestSchema,
  estimateSchema,
} from "@furnigrid/contracts";
import { Router } from "express";

import { rateLimit } from "../middleware/rate-limit.js";
import { estimateConfigurationPrice } from "../services/pricing.js";

export const pricingRouter = Router();

/**
 * Public and session-free, like validation: the studio prices before sign-in.
 * Invalid configurations return `400 { valid: false, violations }` (the same
 * shape as `/configurations/validate`) so the option panel can explain the
 * problem and never shows a price for an unpriceable setup.
 */
pricingRouter.post("/pricing/estimate", rateLimit(), async (req, res) => {
  const body = estimateRequestSchema.parse(req.body);
  const outcome = await estimateConfigurationPrice(body);

  if (!outcome.valid) {
    res
      .status(400)
      .json(estimateRejectedResponseSchema.parse({ valid: false, violations: outcome.violations }));
    return;
  }

  res.setHeader("Cache-Control", "no-store");
  res.json(estimateSchema.parse(outcome.estimate));
});

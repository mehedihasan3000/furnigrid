import {
  validateConfigurationRequestSchema,
  validateConfigurationResponseSchema,
} from "@furnigrid/contracts";
import { Router } from "express";

import { rateLimit } from "../middleware/rate-limit.js";
import { validateConfiguration } from "../services/validation.js";

export const configurationsRouter = Router();

/**
 * Public and session-free: the studio must keep working before sign-in.
 * Invalid configurations return 400 with `{ valid: false, violations }` so the
 * option panel can explain what to change, while malformed requests use the
 * shared error envelope.
 */
configurationsRouter.post("/configurations/validate", rateLimit(), async (req, res) => {
  const body = validateConfigurationRequestSchema.parse(req.body);
  const outcome = await validateConfiguration(body);

  res.status(outcome.valid ? 200 : 400).json(validateConfigurationResponseSchema.parse(outcome));
});

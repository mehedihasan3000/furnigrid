import { meResponseSchema } from "@furnigrid/contracts";
import { Router } from "express";

import { HttpError } from "../lib/http-error.js";
import { authContext, requireSession } from "../middleware/auth.js";

export const meRouter = Router();

/** The signed-in profile. Everything the account page needs in one request. */
meRouter.get("/me", requireSession, (req, res) => {
  const ctx = authContext(req);

  if (!ctx.workspace) {
    throw new HttpError(409, "CONFLICT", "Your account is not attached to a workspace.");
  }

  res.json(
    meResponseSchema.parse({
      user: {
        id: ctx.user.id,
        name: ctx.user.name,
        email: ctx.user.email,
        role: ctx.role,
      },
      workspace: ctx.workspace,
      session: { expiresAt: ctx.session.expiresAt.toISOString() },
    }),
  );
});

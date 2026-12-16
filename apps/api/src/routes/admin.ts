import { getPrisma } from "@furnigrid/database";
import { adminOverviewSchema } from "@furnigrid/contracts";
import { Router } from "express";

import { HttpError } from "../lib/http-error.js";
import { authContext, requireAdmin, requireSession } from "../middleware/auth.js";

export const adminRouter = Router();

/**
 * Day 3 probe for role-based access control, reused by the Day 12 dashboard.
 * Counts are scoped to the caller's workspace, never across tenants.
 */
adminRouter.get("/admin/overview", requireSession, requireAdmin, async (req, res) => {
  const ctx = authContext(req);
  const workspaceId = ctx.workspace?.id;

  if (!workspaceId) {
    throw new HttpError(409, "CONFLICT", "Your account is not attached to a workspace.");
  }

  const prisma = getPrisma();
  const [products, publishedProducts, designs, quoteRequests, openQuoteRequests, customers] =
    await Promise.all([
      prisma.product.count({ where: { workspaceId } }),
      prisma.product.count({ where: { workspaceId, status: "PUBLISHED" } }),
      prisma.design.count({ where: { workspaceId } }),
      prisma.quoteRequest.count({ where: { workspaceId } }),
      prisma.quoteRequest.count({
        where: { workspaceId, status: { in: ["SUBMITTED", "UNDER_REVIEW"] } },
      }),
      prisma.membership.count({ where: { workspaceId, role: "CUSTOMER" } }),
    ]);

  res.json(
    adminOverviewSchema.parse({
      products,
      publishedProducts,
      designs,
      quoteRequests,
      openQuoteRequests,
      customers,
    }),
  );
});

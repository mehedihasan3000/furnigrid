import {
  createDesignRequestSchema,
  createDesignResponseSchema,
  designDetailSchema,
  designListResponseSchema,
  estimateRejectedResponseSchema,
  paginationQuerySchema,
  uuidSchema,
} from "@furnigrid/contracts";
import { getPrisma } from "@furnigrid/database";
import { Router } from "express";

import { HttpError } from "../lib/http-error.js";
import { decodeCursor, encodeCursor } from "../lib/pagination.js";
import { authContext, requireSession } from "../middleware/auth.js";
import { estimateConfigurationPrice } from "../services/pricing.js";

export const designsRouter = Router();

// Every design route is private: no session, no data.
designsRouter.use("/me/designs", requireSession);

/** Snapshot JSON shape is documented in docs/DATA_MODEL.md §7. */
type SnapshotJson = {
  price?: { totalMinor?: number; currency?: string };
};

function snapshotPrice(snapshot: unknown): { totalMinor: number; currency: string } {
  const price = (snapshot as SnapshotJson | null)?.price;
  return {
    totalMinor: price?.totalMinor ?? 0,
    currency: price?.currency ?? "PKR",
  };
}

/**
 * Save the studio configuration as an immutable snapshot (FR-DESIGN-01..02).
 *
 * The server never trusts the browser: the configuration is validated and
 * priced again, and the snapshot stores the normalized configuration together
 * with that price breakdown and its rule version.
 */
designsRouter.post("/me/designs", async (req, res) => {
  const body = createDesignRequestSchema.parse(req.body);
  const ctx = authContext(req);

  if (!ctx.workspace) {
    throw new HttpError(409, "CONFLICT", "Your account is not attached to a workspace.");
  }

  const outcome = await estimateConfigurationPrice(body);
  if (!outcome.valid) {
    res.status(400).json(
      estimateRejectedResponseSchema.parse({
        valid: false,
        violations: outcome.violations,
      }),
    );
    return;
  }

  const prisma = getPrisma();
  const product = await prisma.product.findFirst({
    where: { id: body.productId, workspaceId: ctx.workspace.id, status: "PUBLISHED" },
    select: { slug: true },
  });
  // Pricing already confirmed this; losing it here would mean it was
  // unpublished mid-request.
  if (!product) {
    throw new HttpError(404, "NOT_FOUND", "That product does not exist or is not published.");
  }

  const capturedAt = new Date();
  const snapshotPayload = {
    schemaVersion: body.schemaVersion,
    productId: body.productId,
    productSlug: product.slug,
    configuration: outcome.configuration,
    price: outcome.estimate,
    capturedAt: capturedAt.toISOString(),
  };

  // One transaction: a design never exists without its first snapshot.
  const saved = await prisma.$transaction(async (tx) => {
    const design = await tx.design.create({
      data: {
        userId: ctx.user.id,
        workspaceId: ctx.workspace!.id,
        productId: body.productId,
        name: body.name ?? "Untitled design",
      },
    });
    const snapshot = await tx.designSnapshot.create({
      data: {
        designId: design.id,
        schemaVersion: body.schemaVersion,
        configurationJson: outcome.configuration,
        priceSnapshotJson: snapshotPayload,
      },
    });
    await tx.design.update({
      where: { id: design.id },
      data: { currentSnapshotId: snapshot.id },
    });
    return { design, snapshot };
  });

  res.status(201).json(
    createDesignResponseSchema.parse({
      designId: saved.design.id,
      snapshotId: saved.snapshot.id,
      price: { currency: outcome.estimate.currency, amountMinor: outcome.estimate.totalMinor },
    }),
  );
});

/** Own designs only; the demo customer's seeded design is included. */
designsRouter.get("/me/designs", async (req, res) => {
  const query = paginationQuerySchema.parse(req.query);
  const ctx = authContext(req);
  const prisma = getPrisma();

  let cursorId: string | undefined;
  if (query.cursor) {
    cursorId = decodeCursor(query.cursor);
    const anchor = await prisma.design.findFirst({
      where: { id: cursorId, userId: ctx.user.id },
      select: { id: true },
    });
    if (!anchor) {
      throw new HttpError(400, "VALIDATION_ERROR", "The pagination cursor has expired.");
    }
  }

  const rows = await prisma.design.findMany({
    where: { userId: ctx.user.id },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    take: query.limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
    select: {
      id: true,
      name: true,
      productId: true,
      updatedAt: true,
      product: { select: { name: true, slug: true } },
      snapshots: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { priceSnapshotJson: true },
      },
    },
  });

  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  const nextCursor = rows.length > query.limit && last ? encodeCursor(last.id) : null;

  res.json(
    designListResponseSchema.parse({
      data: page.map((row) => {
        const price = snapshotPrice(row.snapshots[0]?.priceSnapshotJson);
        return {
          id: row.id,
          name: row.name,
          productId: row.productId,
          productName: row.product.name,
          productSlug: row.product.slug,
          totalMinor: price.totalMinor,
          currency: "PKR",
          updatedAt: row.updatedAt.toISOString(),
        };
      }),
      nextCursor,
    }),
  );
});

/**
 * Reopen one design (FR-DESIGN-03, FR-DESIGN-06). Another customer's design is
 * indistinguishable from a missing one: both are 404, so ids cannot be probed.
 */
designsRouter.get("/me/designs/:id", async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const ctx = authContext(req);
  const prisma = getPrisma();

  const design = await prisma.design.findFirst({
    where: { id, userId: ctx.user.id },
    select: {
      id: true,
      name: true,
      productId: true,
      updatedAt: true,
      product: { select: { name: true, slug: true } },
      snapshots: {
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          schemaVersion: true,
          configurationJson: true,
          priceSnapshotJson: true,
          createdAt: true,
        },
      },
    },
  });

  if (!design) {
    throw new HttpError(404, "NOT_FOUND", "That design does not exist.");
  }

  const snapshots = design.snapshots.map((snapshot) => ({
    id: snapshot.id,
    schemaVersion: snapshot.schemaVersion,
    configuration: snapshot.configurationJson,
    price: (snapshot.priceSnapshotJson as SnapshotJson).price,
    createdAt: snapshot.createdAt.toISOString(),
  }));
  const latest = snapshotPrice(design.snapshots[0]?.priceSnapshotJson);

  res.json(
    designDetailSchema.parse({
      id: design.id,
      name: design.name,
      productId: design.productId,
      productName: design.product.name,
      productSlug: design.product.slug,
      totalMinor: latest.totalMinor,
      currency: "PKR",
      updatedAt: design.updatedAt.toISOString(),
      snapshots,
    }),
  );
});

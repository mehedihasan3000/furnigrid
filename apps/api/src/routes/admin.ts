import { getPrisma, type Prisma, type PrismaClient } from "@furnigrid/database";
import {
  QUOTE_TRANSITIONS,
  adminAnalyticsSummarySchema,
  adminOptionGroupSchema,
  adminOptionSchema,
  adminOverviewSchema,
  adminProductListResponseSchema,
  adminProductSchema,
  adminQuoteDetailSchema,
  adminQuoteListQuerySchema,
  adminQuoteListResponseSchema,
  adminQuoteSummarySchema,
  createAdminProductSchema,
  createOptionGroupSchema,
  createOptionSchema,
  updateAdminProductSchema,
  updateOptionGroupSchema,
  updateOptionSchema,
  updateQuoteStatusRequestSchema,
  uuidSchema,
  type QuoteStatus,
} from "@furnigrid/contracts";
import { Router, type Request } from "express";

import { HttpError } from "../lib/http-error.js";
import { decodeCursor, encodeCursor } from "../lib/pagination.js";
import { authContext, requireAdmin, requireSession, type AuthContext } from "../middleware/auth.js";

export const adminRouter = Router();

/** Every admin route requires a session and the ADMIN role resolved from Membership. */
adminRouter.use("/admin", requireSession, requireAdmin);

function requireWorkspace(req: Request): { ctx: AuthContext; workspaceId: string } {
  const ctx = authContext(req);
  const workspaceId = ctx.workspace?.id;
  if (!workspaceId) {
    throw new HttpError(409, "CONFLICT", "Your account is not attached to a workspace.");
  }
  return { ctx, workspaceId };
}

type AuditTx = Pick<PrismaClient, "auditLog">;

type AuditInput = {
  actorId: string;
  workspaceId: string;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata: Prisma.InputJsonObject;
};

type JsonChange = { from: Prisma.InputJsonValue; to: Prisma.InputJsonValue };

/** Audit rows are written inside the same transaction as the change they describe. */
async function writeAudit(tx: AuditTx, input: AuditInput): Promise<void> {
  await tx.auditLog.create({ data: input });
}

function isUniqueViolation(error: unknown): boolean {
  return Boolean(
    error && typeof error === "object" && (error as { code?: unknown }).code === "P2002",
  );
}

const adminProductSelect = {
  id: true,
  slug: true,
  name: true,
  description: true,
  category: true,
  basePriceMinor: true,
  currency: true,
  status: true,
  schemaVersion: true,
  createdAt: true,
  updatedAt: true,
  assets: {
    where: { type: "IMAGE" as const },
    orderBy: [{ sortOrder: "asc" as const }, { id: "asc" as const }],
    take: 1,
    select: { url: true },
  },
  optionGroups: {
    orderBy: [{ sortOrder: "asc" as const }, { id: "asc" as const }],
    select: {
      id: true,
      key: true,
      label: true,
      required: true,
      sortOrder: true,
      options: {
        orderBy: [{ sortOrder: "asc" as const }, { id: "asc" as const }],
        select: {
          id: true,
          key: true,
          label: true,
          priceAdjustmentMinor: true,
          active: true,
          sortOrder: true,
        },
      },
    },
  },
};

type AdminProductRow = {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  basePriceMinor: number;
  currency: string;
  status: string;
  schemaVersion: number;
  createdAt: Date;
  updatedAt: Date;
  assets: { url: string }[];
  optionGroups: {
    id: string;
    key: string;
    label: string;
    required: boolean;
    sortOrder: number;
    options: {
      id: string;
      key: string;
      label: string;
      priceAdjustmentMinor: number;
      active: boolean;
      sortOrder: number;
    }[];
  }[];
};

function toAdminProduct(row: AdminProductRow) {
  return adminProductSchema.parse({
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    category: row.category,
    basePrice: { currency: row.currency, amountMinor: row.basePriceMinor },
    status: row.status,
    schemaVersion: row.schemaVersion,
    imageUrl: row.assets[0]?.url ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    optionGroups: row.optionGroups.map((group) => ({
      id: group.id,
      key: group.key,
      label: group.label,
      required: group.required,
      sortOrder: group.sortOrder,
      options: group.options.map((option) => ({
        id: option.id,
        key: option.key,
        label: option.label,
        priceAdjustment: { currency: row.currency, amountMinor: option.priceAdjustmentMinor },
        active: option.active,
        sortOrder: option.sortOrder,
      })),
    })),
  });
}

function toAdminOption(row: {
  id: string;
  key: string;
  label: string;
  priceAdjustmentMinor: number;
  active: boolean;
  sortOrder: number;
}) {
  return adminOptionSchema.parse({
    id: row.id,
    key: row.key,
    label: row.label,
    priceAdjustment: { currency: "PKR", amountMinor: row.priceAdjustmentMinor },
    active: row.active,
    sortOrder: row.sortOrder,
  });
}

function toAdminOptionGroup(row: {
  id: string;
  key: string;
  label: string;
  required: boolean;
  sortOrder: number;
  options: {
    id: string;
    key: string;
    label: string;
    priceAdjustmentMinor: number;
    active: boolean;
    sortOrder: number;
  }[];
}) {
  return adminOptionGroupSchema.parse({
    id: row.id,
    key: row.key,
    label: row.label,
    required: row.required,
    sortOrder: row.sortOrder,
    options: row.options.map(toAdminOption),
  });
}

/**
 * A catalogue configuration must never price below zero. The authoritative
 * estimate refuses negative totals, so admin writes reject adjustments that
 * could combine to a negative worst case before customers ever see them.
 */
function assertNonNegativeWorstCase(
  basePriceMinor: number,
  options: { priceAdjustmentMinor: number; active: boolean }[],
): void {
  const worstCase =
    basePriceMinor +
    options.reduce(
      (sum, option) => sum + (option.active ? Math.min(0, option.priceAdjustmentMinor) : 0),
      0,
    );
  if (worstCase < 0) {
    throw new HttpError(
      400,
      "VALIDATION_ERROR",
      "These price adjustments could make a configuration total negative.",
    );
  }
}

async function replaceImageAsset(
  tx: Pick<PrismaClient, "productAsset">,
  productId: string,
  imageUrl: string,
  altText: string,
): Promise<void> {
  const existing = await tx.productAsset.findFirst({
    where: { productId, type: "IMAGE" },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  if (existing) {
    await tx.productAsset.update({
      where: { id: existing.id },
      data: { url: imageUrl, altText },
    });
    return;
  }
  await tx.productAsset.create({
    data: {
      productId,
      type: "IMAGE",
      url: imageUrl,
      altText,
      sortOrder: 0,
      metadata: { source: "admin" },
    },
  });
}

function priceRuleDefinition(basePriceMinor: number) {
  return {
    basePriceMinor,
    currency: "PKR",
    adjustmentSource: "Option.priceAdjustmentMinor",
  };
}

/**
 * Day 3 probe for role-based access control, reused by the Day 12 dashboard.
 * Counts are scoped to the caller's workspace, never across tenants.
 */
adminRouter.get("/admin/overview", async (req, res) => {
  const { workspaceId } = requireWorkspace(req);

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

/** Basic first-party metrics for the admin dashboard (FR-ADMIN-07). */
adminRouter.get("/admin/analytics/summary", async (req, res) => {
  const { workspaceId } = requireWorkspace(req);
  const prisma = getPrisma();
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [grouped, quotesLast7Days, designs, products, publishedProducts, customers] =
    await Promise.all([
      prisma.quoteRequest.groupBy({
        by: ["status"],
        where: { workspaceId },
        _count: { _all: true },
      }),
      prisma.quoteRequest.count({ where: { workspaceId, createdAt: { gte: since } } }),
      prisma.design.count({ where: { workspaceId } }),
      prisma.product.count({ where: { workspaceId } }),
      prisma.product.count({ where: { workspaceId, status: "PUBLISHED" } }),
      prisma.membership.count({ where: { workspaceId, role: "CUSTOMER" } }),
    ]);

  const counts: Record<QuoteStatus, number> = {
    SUBMITTED: 0,
    UNDER_REVIEW: 0,
    QUOTED: 0,
    ACCEPTED: 0,
    DECLINED: 0,
    CLOSED: 0,
  };
  for (const row of grouped) {
    counts[row.status] = row._count._all;
  }

  res.setHeader("Cache-Control", "no-store");
  res.json(
    adminAnalyticsSummarySchema.parse({
      generatedAt: new Date().toISOString(),
      quotesByStatus: counts,
      openQuotes: counts.SUBMITTED + counts.UNDER_REVIEW,
      quotesLast7Days,
      designs,
      products,
      publishedProducts,
      customers,
    }),
  );
});

/** All products in the caller's workspace, including DRAFT and ARCHIVED rows. */
adminRouter.get("/admin/products", async (req, res) => {
  const { workspaceId } = requireWorkspace(req);
  const prisma = getPrisma();
  const rows = await prisma.product.findMany({
    where: { workspaceId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: adminProductSelect,
  });

  res.setHeader("Cache-Control", "no-store");
  res.json(
    adminProductListResponseSchema.parse({
      data: rows.map(toAdminProduct),
    }),
  );
});

/** Create a draft product with its base price rule. */
adminRouter.post("/admin/products", async (req, res) => {
  const { ctx, workspaceId } = requireWorkspace(req);
  const body = createAdminProductSchema.parse(req.body);
  const prisma = getPrisma();

  try {
    const created = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          workspaceId,
          slug: body.slug,
          name: body.name,
          description: body.description,
          category: body.category,
          basePriceMinor: body.basePriceMinor,
          currency: "PKR",
          status: "DRAFT",
          schemaVersion: 1,
        },
        select: { id: true },
      });

      await tx.priceRule.create({
        data: {
          productId: product.id,
          ruleType: "base_plus_options",
          version: 1,
          active: true,
          ruleDefinition: priceRuleDefinition(body.basePriceMinor),
        },
      });

      if (body.imageUrl) {
        await tx.productAsset.create({
          data: {
            productId: product.id,
            type: "IMAGE",
            url: body.imageUrl,
            altText: body.name,
            sortOrder: 0,
            metadata: { source: "admin" },
          },
        });
      }

      await writeAudit(tx, {
        actorId: ctx.user.id,
        workspaceId,
        action: "product.create",
        resourceType: "Product",
        resourceId: product.id,
        metadata: {
          slug: body.slug,
          name: body.name,
          basePriceMinor: body.basePriceMinor,
          status: "DRAFT",
        },
      });

      return tx.product.findUniqueOrThrow({
        where: { id: product.id },
        select: adminProductSelect,
      });
    });

    res.status(201).json(toAdminProduct(created));
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "CONFLICT", "A product with that slug already exists.");
    }
    throw error;
  }
});

/**
 * Edit product details, base price, image, or lifecycle status.
 * PATCH DRAFT unpublishes, PATCH ARCHIVED archives; PUBLISHED publishes.
 */
adminRouter.patch("/admin/products/:id", async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const { ctx, workspaceId } = requireWorkspace(req);
  const body = updateAdminProductSchema.parse(req.body);
  const prisma = getPrisma();

  const updated = await prisma.$transaction(async (tx) => {
    const product = await tx.product.findFirst({
      where: { id, workspaceId },
      select: {
        id: true,
        name: true,
        description: true,
        category: true,
        basePriceMinor: true,
        status: true,
        assets: {
          where: { type: "IMAGE" },
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          take: 1,
          select: { url: true },
        },
        optionGroups: {
          select: {
            options: { select: { priceAdjustmentMinor: true, active: true } },
          },
        },
      },
    });
    if (!product) {
      throw new HttpError(404, "NOT_FOUND", "That product does not exist.");
    }

    const data: {
      name?: string;
      description?: string;
      category?: string;
      basePriceMinor?: number;
      status?: "DRAFT" | "PUBLISHED" | "ARCHIVED";
    } = {};
    const changes: Record<string, JsonChange> = {};

    if (body.name !== undefined && body.name !== product.name) {
      data.name = body.name;
      changes.name = { from: product.name, to: body.name };
    }
    if (body.description !== undefined && body.description !== product.description) {
      data.description = body.description;
      changes.description = { from: product.description, to: body.description };
    }
    if (body.category !== undefined && body.category !== product.category) {
      data.category = body.category;
      changes.category = { from: product.category, to: body.category };
    }
    if (body.status !== undefined && body.status !== product.status) {
      data.status = body.status;
      changes.status = { from: product.status, to: body.status };
    }

    const priceChanged =
      body.basePriceMinor !== undefined && body.basePriceMinor !== product.basePriceMinor;
    if (priceChanged && body.basePriceMinor !== undefined) {
      assertNonNegativeWorstCase(
        body.basePriceMinor,
        product.optionGroups.flatMap((group) => group.options),
      );
      data.basePriceMinor = body.basePriceMinor;
      changes.basePriceMinor = { from: product.basePriceMinor, to: body.basePriceMinor };
    }

    const imageChanged =
      body.imageUrl !== undefined && body.imageUrl !== (product.assets[0]?.url ?? null);
    if (imageChanged && body.imageUrl !== undefined) {
      changes.imageUrl = { from: product.assets[0]?.url ?? null, to: body.imageUrl };
      await replaceImageAsset(tx, product.id, body.imageUrl, body.name ?? product.name);
    }

    let ruleVersion: { from: number; to: number } | null = null;
    if (priceChanged && body.basePriceMinor !== undefined) {
      const activeRule = await tx.priceRule.findFirst({
        where: { productId: product.id, active: true, ruleType: "base_plus_options" },
        orderBy: { version: "desc" },
        select: { id: true, version: true },
      });
      if (activeRule) {
        const bumped = await tx.priceRule.update({
          where: { id: activeRule.id },
          data: {
            version: { increment: 1 },
            ruleDefinition: priceRuleDefinition(body.basePriceMinor),
          },
          select: { version: true },
        });
        ruleVersion = { from: activeRule.version, to: bumped.version };
      } else {
        const createdRule = await tx.priceRule.create({
          data: {
            productId: product.id,
            ruleType: "base_plus_options",
            version: 1,
            active: true,
            ruleDefinition: priceRuleDefinition(body.basePriceMinor),
          },
          select: { version: true },
        });
        ruleVersion = { from: 0, to: createdRule.version };
      }
    }

    if (Object.keys(data).length > 0) {
      await tx.product.update({ where: { id: product.id }, data });
    }

    let action = "product.update";
    if (data.status && product.status !== data.status) {
      if (data.status === "PUBLISHED") action = "product.publish";
      else if (data.status === "DRAFT") action = "product.unpublish";
      else action = "product.archive";
    }

    await writeAudit(tx, {
      actorId: ctx.user.id,
      workspaceId,
      action,
      resourceType: "Product",
      resourceId: product.id,
      metadata: {
        changes,
        ...(ruleVersion ? { priceRuleVersion: ruleVersion } : {}),
      },
    });

    return tx.product.findUniqueOrThrow({
      where: { id: product.id },
      select: adminProductSelect,
    });
  });

  res.json(toAdminProduct(updated));
});

/** Publish a product; idempotent when it is already published (still audited). */
adminRouter.post("/admin/products/:id/publish", async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const { ctx, workspaceId } = requireWorkspace(req);
  const prisma = getPrisma();

  const published = await prisma.$transaction(async (tx) => {
    const product = await tx.product.findFirst({
      where: { id, workspaceId },
      select: { id: true, status: true },
    });
    if (!product) {
      throw new HttpError(404, "NOT_FOUND", "That product does not exist.");
    }

    if (product.status !== "PUBLISHED") {
      await tx.product.update({ where: { id: product.id }, data: { status: "PUBLISHED" } });
    }

    await writeAudit(tx, {
      actorId: ctx.user.id,
      workspaceId,
      action: "product.publish",
      resourceType: "Product",
      resourceId: product.id,
      metadata: {
        fromStatus: product.status,
        toStatus: "PUBLISHED",
        changed: product.status !== "PUBLISHED",
      },
    });

    return tx.product.findUniqueOrThrow({
      where: { id: product.id },
      select: adminProductSelect,
    });
  });

  res.json(toAdminProduct(published));
});

/** Add an option group to a workspace product. */
adminRouter.post("/admin/products/:id/option-groups", async (req, res) => {
  const productId = uuidSchema.parse(req.params.id);
  const { ctx, workspaceId } = requireWorkspace(req);
  const body = createOptionGroupSchema.parse(req.body);
  const prisma = getPrisma();

  try {
    const created = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: productId, workspaceId },
        select: { id: true },
      });
      if (!product) {
        throw new HttpError(404, "NOT_FOUND", "That product does not exist.");
      }

      const highest = await tx.optionGroup.aggregate({
        where: { productId },
        _max: { sortOrder: true },
      });

      const group = await tx.optionGroup.create({
        data: {
          productId,
          key: body.key,
          label: body.label,
          required: body.required,
          sortOrder: body.sortOrder ?? (highest._max.sortOrder ?? -1) + 1,
        },
        select: {
          id: true,
          key: true,
          label: true,
          required: true,
          sortOrder: true,
          options: { select: { id: true } },
        },
      });

      await writeAudit(tx, {
        actorId: ctx.user.id,
        workspaceId,
        action: "option_group.create",
        resourceType: "OptionGroup",
        resourceId: group.id,
        metadata: {
          productId,
          key: body.key,
          label: body.label,
          required: body.required,
        },
      });

      return group;
    });

    res.status(201).json(toAdminOptionGroup({ ...created, options: [] }));
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "CONFLICT", "That option group key already exists on this product.");
    }
    throw error;
  }
});

/** Rename or reorder an option group, or toggle whether it is required. */
adminRouter.patch("/admin/option-groups/:id", async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const { ctx, workspaceId } = requireWorkspace(req);
  const body = updateOptionGroupSchema.parse(req.body);
  const prisma = getPrisma();

  const updated = await prisma.$transaction(async (tx) => {
    const group = await tx.optionGroup.findFirst({
      where: { id, product: { workspaceId } },
      select: {
        id: true,
        productId: true,
        key: true,
        label: true,
        required: true,
        sortOrder: true,
      },
    });
    if (!group) {
      throw new HttpError(404, "NOT_FOUND", "That option group does not exist.");
    }

    const data: { label?: string; required?: boolean; sortOrder?: number } = {};
    const changes: Record<string, JsonChange> = {};
    if (body.label !== undefined && body.label !== group.label) {
      data.label = body.label;
      changes.label = { from: group.label, to: body.label };
    }
    if (body.required !== undefined && body.required !== group.required) {
      data.required = body.required;
      changes.required = { from: group.required, to: body.required };
    }
    if (body.sortOrder !== undefined && body.sortOrder !== group.sortOrder) {
      data.sortOrder = body.sortOrder;
      changes.sortOrder = { from: group.sortOrder, to: body.sortOrder };
    }

    if (Object.keys(data).length > 0) {
      await tx.optionGroup.update({ where: { id: group.id }, data });
    }

    await writeAudit(tx, {
      actorId: ctx.user.id,
      workspaceId,
      action: "option_group.update",
      resourceType: "OptionGroup",
      resourceId: group.id,
      metadata: { productId: group.productId, key: group.key, changes },
    });

    return tx.optionGroup.findUniqueOrThrow({
      where: { id: group.id },
      select: {
        id: true,
        key: true,
        label: true,
        required: true,
        sortOrder: true,
        options: {
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          select: {
            id: true,
            key: true,
            label: true,
            priceAdjustmentMinor: true,
            active: true,
            sortOrder: true,
          },
        },
      },
    });
  });

  res.json(toAdminOptionGroup(updated));
});

/** Add an option choice with its integer-paisa price adjustment. */
adminRouter.post("/admin/option-groups/:id/options", async (req, res) => {
  const groupId = uuidSchema.parse(req.params.id);
  const { ctx, workspaceId } = requireWorkspace(req);
  const body = createOptionSchema.parse(req.body);
  const prisma = getPrisma();

  try {
    const created = await prisma.$transaction(async (tx) => {
      const group = await tx.optionGroup.findFirst({
        where: { id: groupId, product: { workspaceId } },
        select: {
          id: true,
          productId: true,
          product: {
            select: {
              basePriceMinor: true,
              optionGroups: {
                select: {
                  options: { select: { priceAdjustmentMinor: true, active: true } },
                },
              },
            },
          },
        },
      });
      if (!group) {
        throw new HttpError(404, "NOT_FOUND", "That option group does not exist.");
      }

      const existingOptions = group.product.optionGroups.flatMap((item) => item.options);
      assertNonNegativeWorstCase(group.product.basePriceMinor, [
        ...existingOptions,
        { priceAdjustmentMinor: body.priceAdjustmentMinor, active: true },
      ]);

      const highest = await tx.option.aggregate({
        where: { groupId },
        _max: { sortOrder: true },
      });

      const option = await tx.option.create({
        data: {
          groupId,
          key: body.key,
          label: body.label,
          priceAdjustmentMinor: body.priceAdjustmentMinor,
          sortOrder: body.sortOrder ?? (highest._max.sortOrder ?? -1) + 1,
        },
        select: {
          id: true,
          key: true,
          label: true,
          priceAdjustmentMinor: true,
          active: true,
          sortOrder: true,
        },
      });

      await writeAudit(tx, {
        actorId: ctx.user.id,
        workspaceId,
        action: "option.create",
        resourceType: "Option",
        resourceId: option.id,
        metadata: {
          productId: group.productId,
          groupId,
          key: body.key,
          label: body.label,
          priceAdjustmentMinor: body.priceAdjustmentMinor,
        },
      });

      return option;
    });

    res.status(201).json(toAdminOption(created));
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new HttpError(409, "CONFLICT", "That option key already exists in this group.");
    }
    throw error;
  }
});

/** Change an option's label, price adjustment, availability, or order. */
adminRouter.patch("/admin/options/:id", async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const { ctx, workspaceId } = requireWorkspace(req);
  const body = updateOptionSchema.parse(req.body);
  const prisma = getPrisma();

  const updated = await prisma.$transaction(async (tx) => {
    const option = await tx.option.findFirst({
      where: { id, group: { product: { workspaceId } } },
      select: {
        id: true,
        groupId: true,
        key: true,
        label: true,
        priceAdjustmentMinor: true,
        active: true,
        sortOrder: true,
        group: {
          select: {
            productId: true,
            product: {
              select: {
                basePriceMinor: true,
                optionGroups: {
                  select: {
                    options: {
                      select: {
                        id: true,
                        priceAdjustmentMinor: true,
                        active: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!option) {
      throw new HttpError(404, "NOT_FOUND", "That option does not exist.");
    }

    const data: {
      label?: string;
      priceAdjustmentMinor?: number;
      active?: boolean;
      sortOrder?: number;
    } = {};
    const changes: Record<string, JsonChange> = {};

    if (body.label !== undefined && body.label !== option.label) {
      data.label = body.label;
      changes.label = { from: option.label, to: body.label };
    }
    if (
      body.priceAdjustmentMinor !== undefined &&
      body.priceAdjustmentMinor !== option.priceAdjustmentMinor
    ) {
      data.priceAdjustmentMinor = body.priceAdjustmentMinor;
      changes.priceAdjustmentMinor = {
        from: option.priceAdjustmentMinor,
        to: body.priceAdjustmentMinor,
      };
    }
    if (body.active !== undefined && body.active !== option.active) {
      data.active = body.active;
      changes.active = { from: option.active, to: body.active };
    }
    if (body.sortOrder !== undefined && body.sortOrder !== option.sortOrder) {
      data.sortOrder = body.sortOrder;
      changes.sortOrder = { from: option.sortOrder, to: body.sortOrder };
    }

    if (data.priceAdjustmentMinor !== undefined || data.active !== undefined) {
      const projected = option.group.product.optionGroups
        .flatMap((group) => group.options)
        .map((candidate) => {
          if (candidate.id !== option.id) return candidate;
          return {
            priceAdjustmentMinor: data.priceAdjustmentMinor ?? candidate.priceAdjustmentMinor,
            active: data.active ?? candidate.active,
          };
        });
      assertNonNegativeWorstCase(option.group.product.basePriceMinor, projected);
    }

    if (Object.keys(data).length > 0) {
      await tx.option.update({ where: { id: option.id }, data });
    }

    await writeAudit(tx, {
      actorId: ctx.user.id,
      workspaceId,
      action: "option.update",
      resourceType: "Option",
      resourceId: option.id,
      metadata: {
        productId: option.group.productId,
        groupId: option.groupId,
        key: option.key,
        changes,
      },
    });

    return tx.option.findUniqueOrThrow({
      where: { id: option.id },
      select: {
        id: true,
        key: true,
        label: true,
        priceAdjustmentMinor: true,
        active: true,
        sortOrder: true,
      },
    });
  });

  res.json(toAdminOption(updated));
});

const adminQuoteDetailSelect = {
  id: true,
  reference: true,
  status: true,
  productId: true,
  snapshotId: true,
  notes: true,
  contactJson: true,
  createdAt: true,
  product: { select: { name: true } },
  user: { select: { name: true, email: true } },
  snapshot: { select: { priceSnapshotJson: true } },
  history: {
    orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
    select: { fromStatus: true, toStatus: true, note: true, createdAt: true },
  },
};

type SnapshotPriceJson = {
  price?: {
    currency: string;
    basePriceMinor: number;
    adjustments: { label: string; amountMinor: number }[];
    totalMinor: number;
    priceRuleVersion: number;
  };
};

type AdminQuoteDetailRow = {
  id: string;
  reference: string;
  status: string;
  productId: string;
  snapshotId: string;
  notes: string | null;
  contactJson: unknown;
  createdAt: Date;
  product: { name: string };
  user: { name: string; email: string };
  snapshot: { priceSnapshotJson: unknown };
  history: { fromStatus: string | null; toStatus: string; note: string | null; createdAt: Date }[];
};

function toAdminQuoteDetail(row: AdminQuoteDetailRow) {
  const price = (row.snapshot.priceSnapshotJson as SnapshotPriceJson | null)?.price;
  return adminQuoteDetailSchema.parse({
    id: row.id,
    reference: row.reference,
    status: row.status,
    productId: row.productId,
    productName: row.product.name,
    totalMinor: price?.totalMinor ?? 0,
    currency: "PKR",
    createdAt: row.createdAt.toISOString(),
    snapshotId: row.snapshotId,
    notes: row.notes,
    contact: row.contactJson,
    price,
    statusHistory: row.history.map((event) => ({
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      note: event.note,
      createdAt: event.createdAt.toISOString(),
    })),
    customerName: row.user.name,
    customerEmail: row.user.email,
  });
}

/** Workspace quote queue, newest first, filterable by status and cursor-paginated. */
adminRouter.get("/admin/quotes", async (req, res) => {
  const query = adminQuoteListQuerySchema.parse(req.query);
  const { workspaceId } = requireWorkspace(req);
  const prisma = getPrisma();

  let cursorId: string | undefined;
  if (query.cursor) {
    cursorId = decodeCursor(query.cursor);
    const anchor = await prisma.quoteRequest.findFirst({
      where: {
        id: cursorId,
        workspaceId,
        ...(query.status ? { status: query.status } : {}),
      },
      select: { id: true },
    });
    if (!anchor) {
      throw new HttpError(400, "VALIDATION_ERROR", "The pagination cursor has expired.");
    }
  }

  const rows = await prisma.quoteRequest.findMany({
    where: { workspaceId, ...(query.status ? { status: query.status } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: query.limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
    select: {
      id: true,
      reference: true,
      status: true,
      productId: true,
      createdAt: true,
      product: { select: { name: true } },
      user: { select: { name: true, email: true } },
      snapshot: { select: { priceSnapshotJson: true } },
    },
  });

  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  const nextCursor = rows.length > query.limit && last ? encodeCursor(last.id) : null;

  res.setHeader("Cache-Control", "no-store");
  res.json(
    adminQuoteListResponseSchema.parse({
      data: page.map((row) =>
        adminQuoteSummarySchema.parse({
          id: row.id,
          reference: row.reference,
          status: row.status,
          productId: row.productId,
          productName: row.product.name,
          totalMinor:
            (row.snapshot.priceSnapshotJson as SnapshotPriceJson | null)?.price?.totalMinor ?? 0,
          currency: "PKR",
          createdAt: row.createdAt.toISOString(),
          customerName: row.user.name,
          customerEmail: row.user.email,
        }),
      ),
      nextCursor,
    }),
  );
});

/** Full quote record for review: contact, notes, frozen estimate, history. */
adminRouter.get("/admin/quotes/:id", async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const { workspaceId } = requireWorkspace(req);
  const prisma = getPrisma();

  const quote = await prisma.quoteRequest.findFirst({
    where: { id, workspaceId },
    select: adminQuoteDetailSelect,
  });
  if (!quote) {
    throw new HttpError(404, "NOT_FOUND", "That quote request does not exist.");
  }

  res.setHeader("Cache-Control", "no-store");
  res.json(toAdminQuoteDetail(quote));
});

/**
 * Move a quote along the lifecycle. Only `QUOTE_TRANSITIONS` edges are allowed;
 * anything else is `409 CONFLICT`. The status update, history event, and audit
 * entry commit together, and the update is conditional on the status we read so
 * two reviewers cannot both advance the same quote from the same state.
 */
adminRouter.patch("/admin/quotes/:id/status", async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const { ctx, workspaceId } = requireWorkspace(req);
  const body = updateQuoteStatusRequestSchema.parse(req.body);
  const prisma = getPrisma();

  const updated = await prisma.$transaction(async (tx) => {
    const quote = await tx.quoteRequest.findFirst({
      where: { id, workspaceId },
      select: { id: true, reference: true, status: true },
    });
    if (!quote) {
      throw new HttpError(404, "NOT_FOUND", "That quote request does not exist.");
    }

    const allowed = QUOTE_TRANSITIONS[quote.status];
    if (!allowed.includes(body.status)) {
      throw new HttpError(
        409,
        "CONFLICT",
        `A quote in ${quote.status} cannot move to ${body.status}.`,
      );
    }

    const moved = await tx.quoteRequest.updateMany({
      where: { id: quote.id, workspaceId, status: quote.status },
      data: { status: body.status },
    });
    if (moved.count !== 1) {
      throw new HttpError(
        409,
        "CONFLICT",
        "The quote status changed while you were updating it. Refresh and try again.",
      );
    }

    const note = body.note && body.note.length > 0 ? body.note : null;
    await tx.quoteStatusHistory.create({
      data: {
        quoteRequestId: quote.id,
        fromStatus: quote.status,
        toStatus: body.status,
        actorId: ctx.user.id,
        note,
      },
    });

    await writeAudit(tx, {
      actorId: ctx.user.id,
      workspaceId,
      action: "quote.status_change",
      resourceType: "QuoteRequest",
      resourceId: quote.id,
      metadata: {
        reference: quote.reference,
        fromStatus: quote.status,
        toStatus: body.status,
        ...(note ? { note } : {}),
      },
    });

    return tx.quoteRequest.findUniqueOrThrow({
      where: { id: quote.id },
      select: adminQuoteDetailSelect,
    });
  });

  res.json(toAdminQuoteDetail(updated));
});

import { getPrisma } from "@furnigrid/database";
import {
  productDetailSchema,
  productListQuerySchema,
  productListResponseSchema,
  uuidSchema,
} from "@furnigrid/contracts";
import { Router } from "express";

import { HttpError } from "../lib/http-error.js";
import { getDefaultWorkspaceId } from "../lib/workspace.js";

export const productsRouter = Router();

/** Opaque so callers do not depend on ids or ordering internals. */
function encodeCursor(id: string): string {
  return Buffer.from(id, "utf8").toString("base64url");
}

function decodeCursor(cursor: string): string {
  try {
    const id = Buffer.from(cursor, "base64url").toString("utf8");
    if (uuidSchema.safeParse(id).success) return id;
  } catch {
    // Fall through to the shared error below.
  }
  throw new HttpError(400, "VALIDATION_ERROR", "The pagination cursor is invalid.");
}

/**
 * Public discovery: published products only, newest catalogue additions last.
 * Ordering is stable (createdAt, then id) so the cursor cannot skip or repeat.
 */
productsRouter.get("/products", async (req, res) => {
  const query = productListQuerySchema.parse(req.query);

  const workspaceId = await getDefaultWorkspaceId();
  if (!workspaceId) {
    throw new HttpError(404, "NOT_FOUND", "The catalogue is not provisioned yet.");
  }

  const prisma = getPrisma();

  let cursorId: string | undefined;
  if (query.cursor) {
    cursorId = decodeCursor(query.cursor);
    const anchor = await prisma.product.findFirst({
      where: { id: cursorId, workspaceId, status: "PUBLISHED" },
      select: { id: true },
    });
    if (!anchor) {
      throw new HttpError(400, "VALIDATION_ERROR", "The pagination cursor has expired.");
    }
  }

  const rows = await prisma.product.findMany({
    where: {
      workspaceId,
      status: "PUBLISHED",
      ...(query.category ? { category: query.category } : {}),
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: query.limit + 1,
    ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
    select: {
      id: true,
      slug: true,
      name: true,
      category: true,
      basePriceMinor: true,
      currency: true,
      assets: {
        where: { type: "IMAGE" },
        orderBy: { sortOrder: "asc" },
        take: 1,
        select: { url: true },
      },
    },
  });

  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  const nextCursor = rows.length > query.limit && last ? encodeCursor(last.id) : null;

  const body = productListResponseSchema.parse({
    data: page.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      category: row.category,
      basePrice: { currency: row.currency, amountMinor: row.basePriceMinor },
      imageUrl: row.assets[0]?.url ?? null,
    })),
    nextCursor,
  });

  // Catalogue changes rarely; a short shared cache absorbs Render cold starts.
  res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
  res.json(body);
});

/**
 * Public product detail for the configurator: published rows only, with the
 * option groups the studio will bind to the model. Internal fields (status,
 * workspace, timestamps) never leave the server.
 */
productsRouter.get("/products/:slug", async (req, res) => {
  const slug = req.params.slug;

  const workspaceId = await getDefaultWorkspaceId();
  if (!workspaceId) {
    throw new HttpError(404, "NOT_FOUND", "The catalogue is not provisioned yet.");
  }

  const prisma = getPrisma();
  const row = await prisma.product.findFirst({
    where: { workspaceId, slug, status: "PUBLISHED" },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      category: true,
      basePriceMinor: true,
      currency: true,
      schemaVersion: true,
      assets: {
        orderBy: [{ sortOrder: "asc" }],
        select: { type: true, url: true, altText: true, metadata: true },
      },
      optionGroups: {
        orderBy: { sortOrder: "asc" },
        select: {
          key: true,
          label: true,
          required: true,
          options: {
            where: { active: true },
            orderBy: { sortOrder: "asc" },
            select: { id: true, key: true, label: true, priceAdjustmentMinor: true },
          },
        },
      },
    },
  });

  if (!row) {
    throw new HttpError(404, "NOT_FOUND", "That piece does not exist or is not published.");
  }

  const images = row.assets.filter((asset) => asset.type === "IMAGE");
  const modelAsset = row.assets.find((asset) => asset.type === "MODEL");
  const modelMetadata = (modelAsset?.metadata ?? {}) as {
    license?: string;
    attribution?: string;
  };

  const body = productDetailSchema.parse({
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    category: row.category,
    basePrice: { currency: row.currency, amountMinor: row.basePriceMinor },
    imageUrl: images[0]?.url ?? null,
    schemaVersion: row.schemaVersion,
    images: images.map((image) => ({
      url: image.url,
      alt: image.altText ?? row.name,
    })),
    model: modelAsset
      ? {
          url: modelAsset.url,
          license: modelMetadata.license ?? "unknown",
          ...(modelMetadata.attribution ? { attribution: modelMetadata.attribution } : {}),
        }
      : null,
    optionGroups: row.optionGroups
      .map((group) => ({
        key: group.key,
        label: group.label,
        required: group.required,
        options: group.options.map((option) => ({
          id: option.id,
          key: option.key,
          label: option.label,
          priceAdjustment: { currency: row.currency, amountMinor: option.priceAdjustmentMinor },
        })),
      }))
      // A group with no active option cannot be configured, so do not offer it.
      .filter((group) => group.options.length > 0),
  });

  res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
  res.json(body);
});

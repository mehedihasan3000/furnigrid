import {
  createQuoteRequestSchema,
  idempotencyKeySchema,
  paginationQuerySchema,
  quoteDetailSchema,
  quoteListResponseSchema,
  quoteSummarySchema,
  uuidSchema,
} from "@furnigrid/contracts";
import { getPrisma, type PrismaClient } from "@furnigrid/database";
import { Router } from "express";

import { HttpError } from "../lib/http-error.js";
import { decodeCursor, encodeCursor } from "../lib/pagination.js";
import { authContext, requireSession } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rate-limit.js";

export const quotesRouter = Router();

// Quote requests are private: no session, no data.
quotesRouter.use("/quotes", requireSession);
quotesRouter.use("/me/quotes", requireSession);

type SnapshotPriceJson = {
  price?: {
    currency: string;
    basePriceMinor: number;
    adjustments: { label: string; amountMinor: number }[];
    totalMinor: number;
    priceRuleVersion: number;
  };
};

/** History rows carry no actor id to customers: only what changed and when. */
const quoteDetailSelect = {
  id: true,
  reference: true,
  status: true,
  productId: true,
  snapshotId: true,
  notes: true,
  contactJson: true,
  createdAt: true,
  product: { select: { name: true } },
  snapshot: { select: { priceSnapshotJson: true } },
  history: {
    orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
    select: { fromStatus: true, toStatus: true, note: true, createdAt: true },
  },
};

type QuoteDetailRow = {
  id: string;
  reference: string;
  status: string;
  productId: string;
  snapshotId: string;
  notes: string | null;
  contactJson: unknown;
  createdAt: Date;
  product: { name: string };
  snapshot: { priceSnapshotJson: unknown };
  history: {
    fromStatus: string | null;
    toStatus: string;
    note: string | null;
    createdAt: Date;
  }[];
};

function toQuoteDetail(row: QuoteDetailRow) {
  const price = (row.snapshot.priceSnapshotJson as SnapshotPriceJson | null)?.price;
  const totalMinor = price?.totalMinor ?? 0;

  return quoteDetailSchema.parse({
    id: row.id,
    reference: row.reference,
    status: row.status,
    productId: row.productId,
    productName: row.product.name,
    totalMinor,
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
  });
}

function isUniqueViolation(error: unknown, field: string): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: unknown; meta?: { target?: unknown } };
  if (candidate.code !== "P2002") return false;
  const target = candidate.meta?.target;
  return Array.isArray(target) ? target.includes(field) : target === field;
}

/**
 * Next public reference for the year (`FG-2026-0003`). Two simultaneous
 * creations can pick the same number; the unique index rejects the loser and
 * the caller retries with the now-current maximum.
 */
async function nextQuoteReference(prisma: PrismaClient, year: number): Promise<string> {
  const prefix = `FG-${year}-`;
  const rows = await prisma.quoteRequest.findMany({
    where: { reference: { startsWith: prefix } },
    select: { reference: true },
  });
  const highest = rows.reduce((max, row) => {
    const suffix = Number.parseInt(row.reference.slice(prefix.length), 10);
    return Number.isFinite(suffix) && suffix > max ? suffix : max;
  }, 0);
  return `${prefix}${String(highest + 1).padStart(4, "0")}`;
}

async function loadOwnQuote(prisma: PrismaClient, id: string, userId: string) {
  return prisma.quoteRequest.findFirst({
    where: { id, userId },
    select: quoteDetailSelect,
  });
}

/**
 * Submit a quote request (FR-QUOTE-01..04, FR-NOTIFY-01).
 *
 * The snapshot is the frozen design + estimate; it must belong to the caller,
 * so a customer can never quote someone else's design. `Idempotency-Key` is
 * required and scoped per customer: the first success wins and every replay
 * returns that same quote with `200`, even if the body was edited meanwhile.
 */
quotesRouter.post("/quotes", rateLimit(), async (req, res) => {
  const ctx = authContext(req);
  if (!ctx.workspace) {
    throw new HttpError(409, "CONFLICT", "Your account is not attached to a workspace.");
  }

  const rawKey = req.headers["idempotency-key"];
  if (typeof rawKey !== "string" || rawKey.trim().length === 0) {
    throw new HttpError(400, "VALIDATION_ERROR", "An Idempotency-Key header is required.");
  }
  const idempotencyKey = idempotencyKeySchema.parse(rawKey);
  const body = createQuoteRequestSchema.parse(req.body);
  // Namespacing keeps one customer's key from colliding with (or revealing)
  // another customer's quote.
  const storedKey = `${ctx.user.id}:${idempotencyKey}`;

  const prisma = getPrisma();

  const replay = await prisma.quoteRequest.findUnique({
    where: { idempotencyKey: storedKey },
    select: { id: true },
  });
  if (replay) {
    const detail = await loadOwnQuote(prisma, replay.id, ctx.user.id);
    if (!detail) throw new HttpError(404, "NOT_FOUND", "That quote request does not exist.");
    res.status(200).json(toQuoteDetail(detail));
    return;
  }

  const snapshot = await prisma.designSnapshot.findUnique({
    where: { id: body.snapshotId },
    select: {
      id: true,
      design: {
        select: {
          userId: true,
          workspaceId: true,
          productId: true,
          product: { select: { name: true } },
        },
      },
    },
  });
  // Another customer's snapshot is indistinguishable from a missing one.
  if (
    !snapshot ||
    snapshot.design.userId !== ctx.user.id ||
    snapshot.design.workspaceId !== ctx.workspace.id
  ) {
    throw new HttpError(404, "NOT_FOUND", "That design snapshot does not exist.");
  }

  const year = new Date().getUTCFullYear();
  let quoteId: string | null = null;

  for (let attempt = 0; attempt < 5 && !quoteId; attempt += 1) {
    const reference = await nextQuoteReference(prisma, year);
    try {
      const created = await prisma.$transaction(async (tx) => {
        const quote = await tx.quoteRequest.create({
          data: {
            reference,
            userId: ctx.user.id,
            workspaceId: ctx.workspace!.id,
            productId: snapshot.design.productId,
            snapshotId: snapshot.id,
            contactJson: body.contact,
            notes: body.notes ?? null,
            idempotencyKey: storedKey,
          },
          select: { id: true },
        });
        await tx.quoteStatusHistory.create({
          data: {
            quoteRequestId: quote.id,
            fromStatus: null,
            toStatus: "SUBMITTED",
            actorId: ctx.user.id,
            note: "Quote request submitted from the studio.",
          },
        });
        return quote;
      });
      quoteId = created.id;
    } catch (error) {
      if (isUniqueViolation(error, "idempotencyKey")) {
        // A concurrent retry with the same key won the race: replay its quote.
        const winner = await prisma.quoteRequest.findUnique({
          where: { idempotencyKey: storedKey },
          select: { id: true },
        });
        if (winner) {
          const detail = await loadOwnQuote(prisma, winner.id, ctx.user.id);
          if (!detail) throw new HttpError(404, "NOT_FOUND", "That quote request does not exist.");
          res.status(200).json(toQuoteDetail(detail));
          return;
        }
      }
      if (isUniqueViolation(error, "reference")) continue;
      throw error;
    }
  }

  if (!quoteId) {
    throw new HttpError(409, "CONFLICT", "Could not allocate a quote reference. Try again.");
  }

  const created = await loadOwnQuote(prisma, quoteId, ctx.user.id);
  if (!created) throw new HttpError(404, "NOT_FOUND", "That quote request does not exist.");
  res.status(201).json(toQuoteDetail(created));
});

/** The caller's quote requests, newest first (FR-QUOTE-07). */
quotesRouter.get("/me/quotes", async (req, res) => {
  const query = paginationQuerySchema.parse(req.query);
  const ctx = authContext(req);
  if (!ctx.workspace) {
    throw new HttpError(409, "CONFLICT", "Your account is not attached to a workspace.");
  }

  const prisma = getPrisma();
  let cursorId: string | undefined;
  if (query.cursor) {
    cursorId = decodeCursor(query.cursor);
    const anchor = await prisma.quoteRequest.findFirst({
      where: { id: cursorId, userId: ctx.user.id },
      select: { id: true },
    });
    if (!anchor) {
      throw new HttpError(400, "VALIDATION_ERROR", "The pagination cursor has expired.");
    }
  }

  const rows = await prisma.quoteRequest.findMany({
    where: { userId: ctx.user.id, workspaceId: ctx.workspace.id },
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
      snapshot: { select: { priceSnapshotJson: true } },
    },
  });

  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  const nextCursor = rows.length > query.limit && last ? encodeCursor(last.id) : null;

  res.json(
    quoteListResponseSchema.parse({
      data: page.map((row) =>
        quoteSummarySchema.parse({
          id: row.id,
          reference: row.reference,
          status: row.status,
          productId: row.productId,
          productName: row.product.name,
          totalMinor:
            (row.snapshot.priceSnapshotJson as SnapshotPriceJson | null)?.price?.totalMinor ?? 0,
          currency: "PKR",
          createdAt: row.createdAt.toISOString(),
        }),
      ),
      nextCursor,
    }),
  );
});

/** One of the caller's quote requests, with contact copy and status history. */
quotesRouter.get("/me/quotes/:id", async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const ctx = authContext(req);
  const prisma = getPrisma();

  const quote = await loadOwnQuote(prisma, id, ctx.user.id);
  if (!quote) {
    throw new HttpError(404, "NOT_FOUND", "That quote request does not exist.");
  }

  res.setHeader("Cache-Control", "no-store");
  res.json(toQuoteDetail(quote));
});

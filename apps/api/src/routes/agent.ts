import { createHmac, timingSafeEqual } from "node:crypto";

import {
  agentConversationCreateSchema,
  agentConversationDetailSchema,
  agentConversationListQuerySchema,
  agentConversationListResponseSchema,
  agentConversationSchema,
  agentMessageRequestSchema,
  agentMessageResponseSchema,
  agentPreviewSchema,
  agentProposalSchema,
  agentRunCancelResponseSchema,
  uuidSchema,
  type AgentPreview,
  type AgentProposal,
} from "@furnigrid/contracts";
import { getPrisma } from "@furnigrid/database";
import { Router, type Request, type Response } from "express";

import { cancelAgentRun, runAgentTurn } from "../agent/agent-service.js";
import { env } from "../env.js";
import { HttpError } from "../lib/http-error.js";
import { getDefaultWorkspaceId } from "../lib/workspace.js";
import { optionalSession } from "../middleware/auth.js";
import { agentRateLimit } from "../middleware/rate-limit.js";

export const agentRouter = Router();

const GUEST_COOKIE = "fg_agent_guest";
const GUEST_COOKIE_PATH = "/api/v1/agent";
const GUEST_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const GUEST_TOKEN_LIMIT = 8;

type ConversationRow = {
  id: string;
  userId: string | null;
  workspaceId: string;
  productId: string | null;
  createdAt: Date;
};

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    const value = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return undefined;
}

function guestSignature(conversationId: string): string {
  return createHmac("sha256", env.betterAuthSecret)
    .update(`agent-guest:${conversationId}`)
    .digest("hex");
}

function guestTokenFor(conversationId: string): string {
  return `${conversationId}.${guestSignature(conversationId)}`;
}

function tokenMatchesConversation(token: string, conversationId: string): boolean {
  const separator = token.indexOf(".");
  if (separator <= 0) return false;
  const id = token.slice(0, separator);
  if (id !== conversationId) return false;
  const provided = Buffer.from(token.slice(separator + 1), "utf8");
  const expected = Buffer.from(guestSignature(conversationId), "utf8");
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

function validGuestTokens(req: Request): string[] {
  const raw = readCookie(req, GUEST_COOKIE);
  if (!raw) return [];
  return raw.split("|").filter((token) => {
    const id = token.slice(0, Math.max(token.indexOf("."), 0));
    return tokenMatchesConversation(token, id);
  });
}

function hasValidGuestToken(req: Request, conversationId: string): boolean {
  return validGuestTokens(req).some((token) => tokenMatchesConversation(token, conversationId));
}

function writeGuestCookie(res: Response, tokens: string[]): void {
  if (tokens.length === 0) {
    res.clearCookie(GUEST_COOKIE, {
      httpOnly: true,
      sameSite: "lax",
      secure: env.isProduction,
      path: GUEST_COOKIE_PATH,
    });
    return;
  }
  res.cookie(GUEST_COOKIE, tokens.join("|"), {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProduction,
    path: GUEST_COOKIE_PATH,
    maxAge: GUEST_COOKIE_MAX_AGE_MS,
  });
}

function appendGuestToken(req: Request, res: Response, conversationId: string): void {
  const existing = validGuestTokens(req);
  const next = [
    ...existing.filter((token) => !token.startsWith(`${conversationId}.`)),
    guestTokenFor(conversationId),
  ].slice(-GUEST_TOKEN_LIMIT);
  writeGuestCookie(res, next);
}

function removeGuestToken(req: Request, res: Response, conversationId: string): void {
  const next = validGuestTokens(req).filter((token) => !token.startsWith(`${conversationId}.`));
  writeGuestCookie(res, next);
}

function guestConversationIds(req: Request): string[] {
  return validGuestTokens(req).map((token) => token.slice(0, token.indexOf(".")));
}

async function workspaceForCaller(req: Request): Promise<string> {
  if (req.auth) {
    if (!req.auth.workspace) {
      throw new HttpError(409, "CONFLICT", "Your account is not attached to a workspace.");
    }
    return req.auth.workspace.id;
  }
  const workspaceId = await getDefaultWorkspaceId();
  if (!workspaceId) {
    throw new HttpError(404, "NOT_FOUND", "The catalogue is not provisioned yet.");
  }
  return workspaceId;
}

/**
 * Authorizes access to a conversation. Another customer's, another guest's, or
 * a missing conversation all look the same (404) so ids cannot be probed.
 */
async function authorizeConversation(req: Request, conversation: ConversationRow): Promise<void> {
  if (req.auth) {
    if (
      !req.auth.workspace ||
      conversation.workspaceId !== req.auth.workspace.id ||
      conversation.userId !== req.auth.user.id
    ) {
      throw new HttpError(404, "NOT_FOUND", "That conversation does not exist.");
    }
    return;
  }

  const workspaceId = await getDefaultWorkspaceId();
  if (
    !workspaceId ||
    conversation.workspaceId !== workspaceId ||
    conversation.userId !== null ||
    !hasValidGuestToken(req, conversation.id)
  ) {
    throw new HttpError(404, "NOT_FOUND", "That conversation does not exist.");
  }
}

async function loadAccessibleConversation(
  req: Request,
  conversationId: string,
): Promise<ConversationRow> {
  const conversation = await getPrisma().conversation.findUnique({
    where: { id: conversationId },
    select: {
      id: true,
      userId: true,
      workspaceId: true,
      productId: true,
      createdAt: true,
    },
  });
  if (!conversation) {
    throw new HttpError(404, "NOT_FOUND", "That conversation does not exist.");
  }
  await authorizeConversation(req, conversation);
  return conversation;
}

function proposalFromPayload(payload: unknown): AgentProposal | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const candidate = (payload as { proposal?: unknown }).proposal;
  const parsed = agentProposalSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

function previewFromPayload(payload: unknown): AgentPreview | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const candidate = (payload as { preview?: unknown }).preview;
  const parsed = agentPreviewSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

agentRouter.get("/agent/conversations", optionalSession, async (req, res) => {
  const query = agentConversationListQuerySchema.parse(req.query);
  const workspaceId = await workspaceForCaller(req);
  const productFilter = query.productId ? { productId: query.productId } : {};

  let rows: Array<{
    id: string;
    productId: string | null;
    createdAt: Date;
    _count: { messages: number };
    messages: Array<{ createdAt: Date }>;
  }> = [];

  const prisma = getPrisma();
  if (req.auth) {
    rows = await prisma.conversation.findMany({
      where: { workspaceId, userId: req.auth.user.id, ...productFilter },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit,
      select: {
        id: true,
        productId: true,
        createdAt: true,
        _count: { select: { messages: true } },
        messages: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 1,
          select: { createdAt: true },
        },
      },
    });
  } else {
    const ids = guestConversationIds(req);
    if (ids.length > 0) {
      rows = await prisma.conversation.findMany({
        where: { workspaceId, userId: null, id: { in: ids }, ...productFilter },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: query.limit,
        select: {
          id: true,
          productId: true,
          createdAt: true,
          _count: { select: { messages: true } },
          messages: {
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: 1,
            select: { createdAt: true },
          },
        },
      });
    }
  }

  res.json(
    agentConversationListResponseSchema.parse({
      data: rows.map((row) => ({
        id: row.id,
        productId: row.productId,
        createdAt: row.createdAt.toISOString(),
        messageCount: row._count.messages,
        lastMessageAt: row.messages[0]?.createdAt.toISOString() ?? null,
      })),
    }),
  );
});

agentRouter.post("/agent/conversations", optionalSession, agentRateLimit(), async (req, res) => {
  const body = agentConversationCreateSchema.parse(req.body ?? {});
  const workspaceId = await workspaceForCaller(req);
  const prisma = getPrisma();

  if (body.productId) {
    const product = await prisma.product.findFirst({
      where: { id: body.productId, workspaceId, status: "PUBLISHED" },
      select: { id: true },
    });
    if (!product) {
      throw new HttpError(404, "NOT_FOUND", "That product does not exist or is not published.");
    }
  }

  const conversation = await prisma.conversation.create({
    data: {
      userId: req.auth?.user.id ?? null,
      workspaceId,
      productId: body.productId ?? null,
    },
    select: { id: true, productId: true, createdAt: true },
  });

  if (!req.auth) {
    appendGuestToken(req, res, conversation.id);
  }

  res.status(201).json(
    agentConversationSchema.parse({
      id: conversation.id,
      productId: conversation.productId,
      createdAt: conversation.createdAt.toISOString(),
    }),
  );
});

agentRouter.get("/agent/conversations/:id", optionalSession, async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const conversation = await loadAccessibleConversation(req, id);
  const messages = await getPrisma().agentMessage.findMany({
    where: { conversationId: id, role: { in: ["user", "assistant"] } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      role: true,
      content: true,
      structuredPayload: true,
      createdAt: true,
    },
  });

  res.json(
    agentConversationDetailSchema.parse({
      id: conversation.id,
      productId: conversation.productId,
      createdAt: conversation.createdAt.toISOString(),
      messages: messages.map((message) => ({
        id: message.id,
        role: message.role,
        content: message.content,
        proposal: proposalFromPayload(message.structuredPayload),
        preview: previewFromPayload(message.structuredPayload),
        createdAt: message.createdAt.toISOString(),
      })),
    }),
  );
});

agentRouter.delete("/agent/conversations/:id", optionalSession, async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const conversation = await loadAccessibleConversation(req, id);
  await getPrisma().conversation.delete({ where: { id: conversation.id } });
  if (!req.auth) removeGuestToken(req, res, conversation.id);
  res.status(204).end();
});

agentRouter.post(
  "/agent/conversations/:id/messages",
  optionalSession,
  agentRateLimit(),
  async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const body = agentMessageRequestSchema.parse(req.body);
    const conversation = await loadAccessibleConversation(req, id);

    const outcome = await runAgentTurn({
      conversationId: conversation.id,
      workspaceId: conversation.workspaceId,
      userId: conversation.userId,
      productId: conversation.productId,
      message: body.message,
    });

    res.json(
      agentMessageResponseSchema.parse({
        runId: outcome.runId,
        status: outcome.status,
        message: outcome.message,
        proposal: outcome.proposal,
        preview: outcome.preview,
        toolCalls: outcome.toolCalls,
        ...(outcome.estimate ? { estimate: outcome.estimate } : {}),
      }),
    );
  },
);

agentRouter.post("/agent/runs/:id/cancel", optionalSession, async (req, res) => {
  const runId = uuidSchema.parse(req.params.id);
  const run = await getPrisma().agentRun.findUnique({
    where: { id: runId },
    select: {
      id: true,
      status: true,
      conversation: {
        select: {
          id: true,
          userId: true,
          workspaceId: true,
          productId: true,
          createdAt: true,
        },
      },
    },
  });
  if (!run) {
    throw new HttpError(404, "NOT_FOUND", "That run does not exist.");
  }
  await authorizeConversation(req, run.conversation);

  if (run.status !== "RUNNING") {
    throw new HttpError(409, "CONFLICT", "That run has already finished.");
  }
  const cancelled = await cancelAgentRun(run.id);
  if (!cancelled) {
    throw new HttpError(409, "CONFLICT", "That run is no longer running.");
  }

  res.json(agentRunCancelResponseSchema.parse({ id: run.id, status: "CANCELLED" }));
});

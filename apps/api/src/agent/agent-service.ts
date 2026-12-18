import type {
  AgentPreview,
  AgentProposal,
  AgentRunStatus,
  AgentToolCallSummary,
  Estimate,
} from "@furnigrid/contracts";
import { getPrisma, type Prisma } from "@furnigrid/database";

import { env } from "../env.js";
import { HttpError } from "../lib/http-error.js";
import { logger } from "../lib/logger.js";
import type { ModelProvider } from "./provider.js";
import { resolveAgentProvider } from "./resolve-provider.js";
import {
  CANCELLED_MESSAGE,
  MAX_INVALID_TOOL_RETRIES,
  MAX_TOOL_CALLS_PER_TURN,
  runAgentLoop,
  type AgentLoopResult,
} from "./run-loop.js";
import { executeAgentTool } from "./tools.js";

export const AGENT_CONVERSATION_WINDOW = 12;

/** Active runs in this process, keyed by run id, so a cancel request can abort them. */
const activeRuns = new Map<string, AbortController>();

let providerOverride: ModelProvider | null | undefined;

/**
 * Test/verification hook: inject a deterministic provider, or `null` to force
 * the "provider unavailable" path. `undefined` restores environment selection.
 */
export function setAgentServiceProvider(provider: ModelProvider | null | undefined): void {
  providerOverride = provider;
}

function currentProvider(): ModelProvider | null {
  if (providerOverride !== undefined) return providerOverride;
  const selection = resolveAgentProvider();
  return selection.enabled ? selection.provider : null;
}

export interface AgentTurnInput {
  conversationId: string;
  workspaceId: string;
  userId: string | null;
  productId: string | null;
  message: string;
}

export interface AgentTurnOutcome {
  runId: string;
  status: Exclude<AgentRunStatus, "RUNNING">;
  message: string;
  proposal: AgentProposal | null;
  preview: AgentPreview | null;
  toolCalls: AgentToolCallSummary[];
  estimate?: Estimate;
}

/**
 * Runs one bounded agent turn for an already authorized conversation.
 *
 * Ownership is checked by the route before calling this function; the tool
 * context is derived from the same verified values, never from model output.
 * The user message is persisted first, every tool call is logged as an
 * `AgentToolCall` with a sanitized input hash, and the run finishes with a
 * status and usage metadata. Nothing here writes to the catalogue, designs, or
 * quotes: the six tools are read-only and a proposal is only advisory.
 */
export async function runAgentTurn(input: AgentTurnInput): Promise<AgentTurnOutcome> {
  const provider = currentProvider();
  if (!provider) {
    throw new HttpError(
      503,
      "SERVICE_UNAVAILABLE",
      "The AI assistant is not configured right now. The manual configurator is still available.",
    );
  }

  const prisma = getPrisma();

  // One active turn per conversation (SRS §6.5 run caps): a second parallel
  // message would double-spend provider quota and race the history window.
  const running = await prisma.agentRun.findFirst({
    where: { conversationId: input.conversationId, status: "RUNNING" },
    orderBy: [{ startedAt: "desc" }, { id: "desc" }],
    select: { id: true, startedAt: true },
  });
  if (running) {
    const staleAfterMs = env.agentTurnTimeoutMs + 30_000;
    if (Date.now() - running.startedAt.getTime() < staleAfterMs) {
      throw new HttpError(
        409,
        "CONFLICT",
        "The assistant is still answering the previous message. Wait for it or cancel it.",
      );
    }
    // A crashed process can leave a RUNNING row behind; retire it so the
    // conversation is not wedged forever.
    await prisma.agentRun.updateMany({
      where: { id: running.id, status: "RUNNING" },
      data: { status: "FAILED", errorCode: "STALE_RUN", completedAt: new Date() },
    });
  }

  const recent = await prisma.agentMessage.findMany({
    where: { conversationId: input.conversationId, role: { in: ["user", "assistant"] } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: AGENT_CONVERSATION_WINDOW - 1,
    select: { role: true, content: true },
  });
  const history = recent.reverse().map((message) => ({
    role: message.role as "user" | "assistant",
    content: message.content,
  }));

  const { run } = await prisma.$transaction(async (tx) => {
    const userMessage = await tx.agentMessage.create({
      data: { conversationId: input.conversationId, role: "user", content: input.message },
    });
    const createdRun = await tx.agentRun.create({
      data: {
        conversationId: input.conversationId,
        status: "RUNNING",
        provider: provider.name,
        model: provider.model,
      },
    });
    return { userMessage, run: createdRun };
  });

  const controller = new AbortController();
  activeRuns.set(run.id, controller);
  const startedAt = Date.now();

  let loopResult: AgentLoopResult;
  try {
    loopResult = await runAgentLoop({
      provider,
      history,
      userMessage: input.message,
      executeTool: (name, args) =>
        executeAgentTool(name, args, {
          workspaceId: input.workspaceId,
          userId: input.userId,
        }),
      recordToolCall: async (record) => {
        await prisma.agentToolCall.create({
          data: {
            agentRunId: run.id,
            toolName: record.toolName,
            status: record.status,
            inputHash: record.inputHash,
            resultSummary: record.resultSummary,
            durationMs: record.durationMs,
          },
        });
      },
      signal: controller.signal,
      systemContext: input.productId
        ? `The customer is currently viewing product ID ${input.productId}.`
        : undefined,
      turnTimeoutMs: env.agentTurnTimeoutMs,
      maxToolCalls: MAX_TOOL_CALLS_PER_TURN,
      maxInvalidRetries: MAX_INVALID_TOOL_RETRIES,
    });
  } catch (error) {
    await prisma.agentRun
      .update({
        where: { id: run.id },
        data: {
          status: "FAILED",
          errorCode: "INTERNAL_ERROR",
          completedAt: new Date(),
          usageJson: { durationMs: Date.now() - startedAt },
        },
      })
      .catch(() => undefined);
    logger.error(
      { runId: run.id, message: error instanceof Error ? error.message : "unknown" },
      "agent run failed unexpectedly",
    );
    throw new HttpError(500, "INTERNAL_ERROR", "The assistant could not complete that request.");
  } finally {
    activeRuns.delete(run.id);
  }

  const latest = await prisma.agentRun.findUnique({
    where: { id: run.id },
    select: { status: true },
  });
  const status: Exclude<AgentRunStatus, "RUNNING"> =
    latest?.status === "CANCELLED" ? "CANCELLED" : loopResult.status;
  const message = status === "CANCELLED" ? CANCELLED_MESSAGE : loopResult.message;
  const proposal = status === "CANCELLED" ? null : loopResult.proposal;
  const preview = status === "CANCELLED" ? null : loopResult.preview;
  const usageJson = {
    ...loopResult.usage,
    toolCallCount: loopResult.toolCalls.length,
    durationMs: Date.now() - startedAt,
  };
  const completedAt = new Date();

  if (status === "COMPLETED" || status === "LIMIT_REACHED") {
    const structured =
      proposal || preview ? ({ proposal, preview } as unknown as Prisma.InputJsonValue) : undefined;
    await prisma.$transaction(async (tx) => {
      await tx.agentRun.update({
        where: { id: run.id },
        data: {
          status,
          usageJson,
          errorCode: loopResult.errorCode ?? null,
          completedAt,
        },
      });
      await tx.agentMessage.create({
        data: {
          conversationId: input.conversationId,
          role: "assistant",
          content: message,
          ...(structured !== undefined ? { structuredPayload: structured } : {}),
        },
      });
    });
  } else {
    await prisma.agentRun.update({
      where: { id: run.id },
      data: {
        status,
        usageJson,
        errorCode:
          loopResult.errorCode ?? (status === "CANCELLED" ? "CANCELLED" : "PROVIDER_ERROR"),
        completedAt,
      },
    });
  }

  if (status === "FAILED") {
    throw new HttpError(502, "PROVIDER_ERROR", loopResult.message);
  }

  return {
    runId: run.id,
    status,
    message,
    proposal,
    preview,
    toolCalls: loopResult.toolCalls,
    ...(preview ? { estimate: preview.estimate } : {}),
  };
}

/**
 * Aborts an in-process running turn. Returns false when the run is no longer
 * active so the route can answer 409 without pretending it cancelled anything.
 */
export async function cancelAgentRun(runId: string): Promise<boolean> {
  const controller = activeRuns.get(runId);
  if (!controller) return false;

  const updated = await getPrisma().agentRun.updateMany({
    where: { id: runId, status: "RUNNING" },
    data: { status: "CANCELLED", completedAt: new Date(), errorCode: "CANCELLED" },
  });
  if (updated.count === 0) return false;

  controller.abort();
  return true;
}

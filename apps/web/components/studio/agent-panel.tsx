"use client";

import {
  agentConversationDetailSchema,
  agentConversationListResponseSchema,
  agentConversationSchema,
  agentMessageResponseSchema,
  formatPkr,
  type AgentConversationSummary,
  type AgentMessageResponse,
  type AgentPreview,
  type AgentProposal,
  type AgentRunStatus,
  type AgentToolCallSummary,
} from "@furnigrid/contracts";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import {
  AGENT_UNEXPECTED_MESSAGE,
  agentFailureView,
  agentRunStatusLabel,
  agentToolLabel,
  agentToolStatusLabel,
  formatDuration,
  sameSelections,
  type AgentFailureView,
} from "@/lib/agent";
import { apiFetch, type ApiFailure } from "@/lib/api";
import { formatAdjustment } from "@/lib/price";
import { useStudioStore } from "@/lib/studio-store";

type UserChatMessage = { id: string; role: "user"; content: string };

type AssistantChatMessage = {
  id: string;
  role: "assistant";
  content: string;
  status: AgentRunStatus;
  proposal: AgentProposal | null;
  preview: AgentPreview | null;
  toolCalls: AgentToolCallSummary[];
};

type ChatMessage = UserChatMessage | AssistantChatMessage;

const EXAMPLE_BRIEFS = [
  "A walnut desk with seven drawers under PKR 170,000.",
  "Which finish is closest to the PKR 120,000 base price?",
] as const;

let localMessageSeq = 0;

function nextLocalMessageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  localMessageSeq += 1;
  return `local-${localMessageSeq}`;
}

const conversationDateFormatter = new Intl.DateTimeFormat("en-PK", {
  dateStyle: "medium",
  timeStyle: "short",
});

/** Loads this caller's recent conversations for one product (owner-scoped server-side). */
async function fetchConversationHistory(
  productId: string,
  signal?: AbortSignal,
): Promise<AgentConversationSummary[] | null> {
  const result = await apiFetch<unknown>(
    `/api/v1/agent/conversations?productId=${encodeURIComponent(productId)}&limit=5`,
    { signal },
  );
  if (!result.ok) return null;
  const parsed = agentConversationListResponseSchema.safeParse(result.data);
  return parsed.success ? parsed.data.data : null;
}

function ToolTrace({ toolCalls }: { toolCalls: AgentToolCallSummary[] }) {
  if (toolCalls.length === 0) return null;

  return (
    <details className="mt-2 text-[11px] text-muted">
      <summary className="flex min-h-11 cursor-pointer select-none items-center">
        Checked {toolCalls.length} {toolCalls.length === 1 ? "step" : "steps"} with the catalogue
        and pricing service
      </summary>
      <ul className="mt-1.5 space-y-1">
        {toolCalls.map((call, index) => (
          <li key={`${call.tool}-${index}`} className="flex items-baseline justify-between gap-3">
            <span>{agentToolLabel(call.tool)}</span>
            <span className="shrink-0 tabular-nums">
              {agentToolStatusLabel(call.status)} - {formatDuration(call.durationMs)}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function ProposalCard({
  messageId,
  preview,
  proposal,
  currentProductId,
  currentSchemaVersion,
  applied,
  onApply,
}: {
  messageId: string;
  preview: AgentPreview | null;
  proposal: AgentProposal | null;
  currentProductId: string;
  currentSchemaVersion: number;
  applied: boolean;
  onApply: (messageId: string, selections: Record<string, string>) => void;
}) {
  if (!preview && !proposal) return null;

  const headingId = `proposal-${messageId}`;
  const targetProductId = preview?.productId ?? proposal?.productId;
  const targetSchemaVersion = preview?.schemaVersion ?? proposal?.schemaVersion;
  const selections = preview?.configuration.selections ?? proposal?.configuration.selections ?? {};
  const selectionCount = Object.keys(selections).length;
  const isOtherProduct = Boolean(targetProductId && targetProductId !== currentProductId);
  const schemaMismatch = Boolean(
    targetSchemaVersion !== undefined && targetSchemaVersion !== currentSchemaVersion,
  );
  const canApply = !isOtherProduct && !schemaMismatch && selectionCount > 0;
  const totalMinor = preview?.estimate.totalMinor ?? proposal?.estimatedTotalMinor ?? 0;

  return (
    <article
      aria-labelledby={headingId}
      data-proposal-card="true"
      className="motion-proposal mt-3 rounded-2xl border border-bronze/50 bg-canvas/80 p-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 id={headingId} className="text-xs font-semibold text-ink">
          Proposed configuration
        </h4>
        <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
          Preview only
        </span>
      </div>

      {preview ? (
        <>
          {isOtherProduct ? (
            <p className="mt-2 leading-relaxed text-muted">
              This preview is for{" "}
              <span className="font-medium text-ink">{preview.productName}</span>, another piece.
              Open that piece to review and apply it. Nothing changed in this configurator.
            </p>
          ) : null}

          {preview.selections.length > 0 ? (
            <dl className="mt-2.5 space-y-1">
              {preview.selections.map((selection) => (
                <div
                  key={`${selection.group}-${selection.option}`}
                  className="flex items-baseline justify-between gap-3"
                >
                  <dt className="text-muted">
                    <span className="text-ink">{selection.groupLabel}:</span>{" "}
                    {selection.optionLabel}
                  </dt>
                  <dd className="shrink-0 tabular-nums text-ink">
                    {formatAdjustment(selection.priceAdjustmentMinor) || "Included"}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}

          <dl className="mt-2.5 space-y-1 border-t border-line pt-2">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-muted">Base price</dt>
              <dd className="tabular-nums text-ink">
                {formatPkr(preview.estimate.basePriceMinor)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="font-semibold text-ink">Estimated total</dt>
              <dd
                data-proposal-total={preview.estimate.totalMinor}
                className="text-sm font-semibold tabular-nums text-ink"
              >
                {formatPkr(preview.estimate.totalMinor)}
              </dd>
            </div>
          </dl>
        </>
      ) : (
        <>
          <p className="mt-2 leading-relaxed text-muted">
            {Object.entries(selections)
              .map(([group, option]) => `${group}: ${option}`)
              .join(", ")}
          </p>
          <dl className="mt-2.5 border-t border-line pt-2">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="font-semibold text-ink">Estimated total</dt>
              <dd
                data-proposal-total={totalMinor}
                className="text-sm font-semibold tabular-nums text-ink"
              >
                {formatPkr(totalMinor)}
              </dd>
            </div>
          </dl>
        </>
      )}

      <p className="mt-2 text-[11px] leading-relaxed text-muted">
        {preview
          ? `Server estimate under pricing rule v${preview.estimate.priceRuleVersion}. `
          : ""}
        Nothing is applied, saved, or quoted until you press Apply configuration.
      </p>

      {isOtherProduct && preview ? (
        <Link
          href={`/products/${preview.productSlug}`}
          className="mt-2 inline-flex min-h-11 items-center justify-center rounded-full border border-ink px-3 text-[11px] font-semibold text-ink transition-colors hover:bg-ink hover:text-canvas"
        >
          Open {preview.productName}
        </Link>
      ) : null}

      {!isOtherProduct && schemaMismatch ? (
        <p role="status" className="mt-2 text-[11px] leading-relaxed text-muted">
          This preview was made for a different catalogue version. Reload the page to configure the
          latest options.
        </p>
      ) : null}

      {canApply ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onApply(messageId, selections)}
            disabled={applied}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-4 text-xs font-semibold text-white transition-colors hover:bg-terracotta-dark disabled:cursor-not-allowed disabled:bg-success disabled:text-canvas"
          >
            {applied ? "Applied to the configurator" : "Apply configuration"}
          </button>
          <p role="status" aria-live="polite" className="text-[11px] leading-relaxed text-muted">
            {applied
              ? "The options above now match this preview; the server is checking the estimate."
              : "Changes the options in this studio only. Nothing is saved."}
          </p>
        </div>
      ) : null}
    </article>
  );
}

/**
 * Configurator agent panel (Day 15). The conversation is created lazily on the
 * first message, proposals are rendered from the server's validated preview,
 * and the studio store is only updated when the visitor presses "Apply
 * configuration". The manual option controls stay independent and usable while
 * the panel is closed, pending, or disabled.
 */
export function AgentPanel({
  productId,
  schemaVersion,
}: {
  productId: string;
  schemaVersion: number;
}) {
  const selections = useStudioStore((state) => state.selections);
  const applyProposal = useStudioStore((state) => state.applyProposal);

  const [open, setOpen] = useState(true);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<AgentFailureView | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [appliedMessageId, setAppliedMessageId] = useState<string | null>(null);
  const [history, setHistory] = useState<AgentConversationSummary[]>([]);
  const [historyBusyId, setHistoryBusyId] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const pendingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const lastAttemptRef = useRef<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  // A different product gets a fresh conversation; an in-flight reply is dropped.
  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    pendingRef.current = false;
    lastAttemptRef.current = null;
    setConversationId(null);
    setMessages([]);
    setInput("");
    setPending(false);
    setError(null);
    setUnavailable(null);
    setNotice(null);
    setAppliedMessageId(null);
    setHistoryBusyId(null);
    setConfirmDeleteId(null);
  }, [productId]);

  // Earlier conversations for this product are loaded once the panel mounts.
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setHistory([]);
    setHistoryError(null);
    setConfirmDeleteId(null);

    void (async () => {
      const list = await fetchConversationHistory(productId, controller.signal);
      if (!active) return;
      if (list === null) {
        setHistoryError("Earlier conversations could not be loaded.");
        return;
      }
      setHistory(list);
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [productId]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      pendingRef.current = false;
    };
  }, []);

  function handleFailure(failure: ApiFailure) {
    const view = agentFailureView(failure);
    if (view.disableAgent) {
      setUnavailable(view.message);
      setError(null);
      return;
    }
    setError(view);
  }

  async function refreshHistory() {
    const list = await fetchConversationHistory(productId);
    if (list === null) return;
    setHistory(list);
    setHistoryError(null);
  }

  /** Reopens an earlier conversation owned by this customer or guest cookie. */
  async function openConversation(id: string) {
    if (pendingRef.current || historyBusyId) return;
    setHistoryBusyId(id);
    setHistoryError(null);
    try {
      const result = await apiFetch<unknown>(`/api/v1/agent/conversations/${id}`);
      if (!result.ok) {
        if (result.status === 404) {
          setHistory((current) => current.filter((item) => item.id !== id));
          setNotice("That conversation is no longer available.");
          return;
        }
        setHistoryError("That conversation could not be opened. Try again.");
        return;
      }
      const parsed = agentConversationDetailSchema.safeParse(result.data);
      if (!parsed.success) {
        setHistoryError("That conversation could not be opened. Try again.");
        return;
      }
      const detail = parsed.data;
      const loaded: ChatMessage[] = detail.messages.map((message) =>
        message.role === "user"
          ? { id: message.id, role: "user", content: message.content }
          : {
              id: message.id,
              role: "assistant",
              content: message.content,
              status: "COMPLETED",
              proposal: message.proposal,
              preview: message.preview,
              toolCalls: [],
            },
      );
      abortRef.current?.abort();
      abortRef.current = null;
      pendingRef.current = false;
      setPending(false);
      lastAttemptRef.current = null;
      setConversationId(detail.id);
      setMessages(loaded);
      setInput("");
      setAppliedMessageId(null);
      setConfirmDeleteId(null);
      setError(null);
      setHistoryError(null);
      setNotice(
        loaded.length > 0
          ? "Loaded an earlier conversation. You can continue it below."
          : "Loaded an empty conversation.",
      );
    } finally {
      setHistoryBusyId(null);
    }
  }

  function startNewConversation() {
    if (pendingRef.current) return;
    setConversationId(null);
    setMessages([]);
    setInput("");
    setAppliedMessageId(null);
    setConfirmDeleteId(null);
    setError(null);
    setNotice("Started a new conversation.");
  }

  /** Deletes a conversation (messages and runs cascade) for this owner only. */
  async function deleteConversation(id: string) {
    if (pendingRef.current || historyBusyId) return;
    setHistoryBusyId(id);
    setHistoryError(null);
    try {
      const result = await apiFetch<unknown>(`/api/v1/agent/conversations/${id}`, {
        method: "DELETE",
      });
      if (!result.ok && result.status !== 404) {
        setHistoryError("That conversation could not be deleted. Try again.");
        return;
      }
      setHistory((current) => current.filter((item) => item.id !== id));
      setConfirmDeleteId(null);
      if (conversationId === id) {
        setConversationId(null);
        setMessages([]);
        setAppliedMessageId(null);
      }
      setError(null);
      setNotice("Conversation deleted.");
      if (result.ok) void refreshHistory();
    } finally {
      setHistoryBusyId(null);
    }
  }

  async function submitMessage(raw: string, appendUser: boolean) {
    const text = raw.trim();
    if (!text || pendingRef.current || unavailable) return;
    if (text.length > 2000) {
      setError({
        kind: "validation",
        message: "Keep the message under 2,000 characters.",
        retryable: false,
      });
      return;
    }

    pendingRef.current = true;
    setPending(true);
    setError(null);
    setNotice(null);
    setInput("");
    lastAttemptRef.current = text;
    if (appendUser) {
      setMessages((current) => [
        ...current,
        { id: nextLocalMessageId(), role: "user", content: text },
      ]);
    }

    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;

    try {
      let activeConversationId = conversationId;
      if (!activeConversationId) {
        const created = await apiFetch<unknown>("/api/v1/agent/conversations", {
          method: "POST",
          body: JSON.stringify({ productId }),
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (!created.ok) {
          handleFailure(created);
          return;
        }
        const parsedConversation = agentConversationSchema.safeParse(created.data);
        if (!parsedConversation.success) {
          setError({ kind: "generic", message: AGENT_UNEXPECTED_MESSAGE, retryable: true });
          return;
        }
        activeConversationId = parsedConversation.data.id;
        setConversationId(activeConversationId);
      }

      const reply = await apiFetch<unknown>(
        `/api/v1/agent/conversations/${activeConversationId}/messages`,
        {
          method: "POST",
          body: JSON.stringify({ message: text }),
          signal: controller.signal,
        },
      );
      if (controller.signal.aborted) return;
      if (!reply.ok) {
        if (reply.status === 404) setConversationId(null);
        handleFailure(reply);
        return;
      }

      const parsedReply = agentMessageResponseSchema.safeParse(reply.data);
      if (!parsedReply.success) {
        setError({ kind: "generic", message: AGENT_UNEXPECTED_MESSAGE, retryable: true });
        return;
      }
      const data: AgentMessageResponse = parsedReply.data;
      lastAttemptRef.current = null;
      setMessages((current) => [
        ...current,
        {
          id: nextLocalMessageId(),
          role: "assistant",
          content: data.message,
          status: data.status,
          proposal: data.proposal,
          preview: data.preview,
          toolCalls: data.toolCalls,
        },
      ]);
      void refreshHistory();
    } catch {
      if (controller.signal.aborted) return;
      setError({
        kind: "network",
        message:
          "The assistant is not reachable right now. Keep using the manual configurator above, or try again.",
        retryable: true,
      });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        pendingRef.current = false;
        setPending(false);
      }
    }
  }

  function cancelPending() {
    const controller = abortRef.current;
    if (!controller) return;
    abortRef.current = null;
    pendingRef.current = false;
    controller.abort();
    setPending(false);
    setError(null);
    setNotice("Cancelled waiting for the assistant. Nothing was applied to the configurator.");
    setInput(lastAttemptRef.current ?? "");
  }

  function retryLast() {
    const text = lastAttemptRef.current;
    if (!text || pendingRef.current) return;
    void submitMessage(text, false);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitMessage(input, true);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  /** The only path from a proposal into the studio store: an explicit click. */
  function handleApply(messageId: string, proposalSelections: Record<string, string>) {
    const target = messages.find((message) => message.id === messageId);
    if (!target || target.role !== "assistant") return;
    const targetProductId = target.preview?.productId ?? target.proposal?.productId;
    const targetSchemaVersion = target.preview?.schemaVersion ?? target.proposal?.schemaVersion;
    if (targetProductId !== productId || targetSchemaVersion !== schemaVersion) return;
    applyProposal(proposalSelections);
    setAppliedMessageId(messageId);
    setNotice(
      "Applied the proposal to the configurator. The server is recalculating the PKR estimate.",
    );
  }

  const panelState = unavailable
    ? "unavailable"
    : pending
      ? "pending"
      : error
        ? "error"
        : messages.length > 0
          ? "ready"
          : "idle";

  return (
    <section
      aria-labelledby="agent-panel-heading"
      data-agent-panel="true"
      data-agent-state={panelState}
      className="mt-4 rounded-2xl border border-line bg-canvas/60 p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
            AI design agent
          </p>
          <h3 id="agent-panel-heading" className="mt-0.5 text-sm font-semibold text-ink">
            Describe the setup you want
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="agent-panel-body"
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface px-3 text-[11px] font-medium text-ink transition-colors hover:border-bronze"
        >
          {open ? "Hide" : "Ask the agent"}
        </button>
      </div>

      {open ? (
        <div id="agent-panel-body" className="motion-panel mt-3">
          <p id="agent-panel-help" className="text-[11px] leading-relaxed text-muted">
            Ask for a configuration in plain language. The agent reads the real catalogue, validates
            compatibility, and prices through the server. A proposal only previews options - nothing
            changes in the studio until you press Apply configuration.
          </p>

          {conversationId || messages.length > 0 ? (
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={startNewConversation}
                disabled={pending}
                data-new-conversation="true"
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface px-3 text-[11px] font-medium text-ink transition-colors hover:border-bronze disabled:cursor-not-allowed disabled:opacity-50"
              >
                New conversation
              </button>
            </div>
          ) : null}

          {history.length > 0 || historyError ? (
            <details
              data-agent-history="true"
              className="mt-3 rounded-xl border border-line bg-surface px-3 py-2 text-xs"
            >
              <summary className="flex min-h-11 cursor-pointer select-none items-center text-[11px] font-medium text-muted">
                Earlier conversations{history.length > 0 ? ` (${history.length})` : ""}
              </summary>
              {historyError ? (
                <p className="mt-2 text-[11px] leading-relaxed text-muted">{historyError}</p>
              ) : null}
              {history.length > 0 ? (
                <ul className="mt-2 space-y-2">
                  {history.map((item) => (
                    <li
                      key={item.id}
                      data-conversation-id={item.id}
                      className="rounded-lg border border-line/70 bg-canvas/50 px-2.5 py-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-medium text-ink">
                            {conversationDateFormatter.format(
                              new Date(item.lastMessageAt ?? item.createdAt),
                            )}
                          </p>
                          <p className="text-[11px] text-muted">
                            {item.messageCount} {item.messageCount === 1 ? "message" : "messages"}
                            {item.id === conversationId ? " · open" : ""}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {confirmDeleteId === item.id ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void deleteConversation(item.id)}
                                disabled={Boolean(historyBusyId) || pending}
                                className="inline-flex min-h-11 items-center justify-center rounded-full border border-danger/50 px-3 text-[11px] font-semibold text-danger transition-colors hover:bg-danger hover:text-canvas disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Confirm delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="inline-flex min-h-11 items-center justify-center rounded-full border border-line px-3 text-[11px] font-medium text-ink transition-colors hover:border-bronze"
                              >
                                Keep
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => void openConversation(item.id)}
                                disabled={Boolean(historyBusyId) || pending}
                                className="inline-flex min-h-11 items-center justify-center rounded-full border border-line px-3 text-[11px] font-medium text-ink transition-colors hover:border-bronze disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Open
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                disabled={Boolean(historyBusyId) || pending}
                                className="inline-flex min-h-11 items-center justify-center rounded-full border border-line px-3 text-[11px] font-medium text-muted transition-colors hover:border-danger hover:text-danger disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : null}
            </details>
          ) : null}

          {messages.length > 0 ? (
            <ol
              aria-label="Conversation with the design agent"
              aria-live="polite"
              className="mt-3 space-y-3"
            >
              {messages.map((message) =>
                message.role === "user" ? (
                  <li key={message.id} className="flex justify-end">
                    <div className="max-w-[90%] rounded-2xl rounded-br-sm bg-ink px-3 py-2 text-xs text-canvas">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-canvas/70">
                        You
                      </p>
                      <p className="mt-1 whitespace-pre-wrap leading-relaxed">{message.content}</p>
                    </div>
                  </li>
                ) : (
                  <li key={message.id} data-message-role="assistant" className="max-w-[96%]">
                    <div className="rounded-2xl rounded-bl-sm border border-line bg-surface px-3 py-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                          Design agent
                        </p>
                        {agentRunStatusLabel(message.status) ? (
                          <span className="rounded-full border border-line bg-canvas px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
                            {agentRunStatusLabel(message.status)}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 whitespace-pre-wrap leading-relaxed text-ink">
                        {message.content}
                      </p>
                      <ToolTrace toolCalls={message.toolCalls} />
                      {message.preview || message.proposal ? (
                        <ProposalCard
                          messageId={message.id}
                          preview={message.preview}
                          proposal={message.proposal}
                          currentProductId={productId}
                          currentSchemaVersion={schemaVersion}
                          applied={
                            appliedMessageId === message.id &&
                            sameSelections(
                              selections,
                              message.preview?.configuration.selections ??
                                message.proposal?.configuration.selections ??
                                {},
                            )
                          }
                          onApply={handleApply}
                        />
                      ) : null}
                    </div>
                  </li>
                ),
              )}
            </ol>
          ) : null}

          {pending ? (
            <div
              role="status"
              className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs text-muted"
            >
              <span className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="size-3 animate-spin rounded-full border-2 border-line border-t-bronze"
                />
                Checking the catalogue and pricing...
              </span>
              <button
                type="button"
                onClick={cancelPending}
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-line px-3 text-[11px] font-medium text-ink transition-colors hover:border-bronze"
              >
                Cancel request
              </button>
            </div>
          ) : null}

          {unavailable ? (
            <p
              role="status"
              className="mt-3 rounded-xl border border-line bg-surface px-3 py-2 text-xs leading-relaxed text-muted"
            >
              {unavailable}
            </p>
          ) : null}

          {notice ? (
            <p
              role="status"
              className="mt-3 rounded-xl border border-line bg-surface px-3 py-2 text-[11px] leading-relaxed text-muted"
            >
              {notice}
            </p>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-danger/40 bg-surface px-3 py-2 text-xs leading-relaxed text-danger"
            >
              <p>{error.message}</p>
              {error.retryable && lastAttemptRef.current && !pending ? (
                <button
                  type="button"
                  onClick={retryLast}
                  className="mt-2 inline-flex min-h-11 items-center justify-center rounded-full border border-danger/50 px-3 text-[11px] font-semibold text-danger transition-colors hover:bg-danger hover:text-canvas"
                >
                  Retry
                </button>
              ) : null}
            </div>
          ) : null}

          {messages.length === 0 && !pending && !unavailable ? (
            <div className="mt-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                Try a brief
              </p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {EXAMPLE_BRIEFS.map((brief) => (
                  <button
                    key={brief}
                    type="button"
                    onClick={() => {
                      setInput(brief);
                      inputRef.current?.focus();
                    }}
                    className="inline-flex min-h-11 max-w-full items-center justify-center rounded-full border border-line bg-surface px-3 py-1 text-left text-[11px] text-muted transition-colors hover:border-bronze hover:text-ink"
                  >
                    {brief}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-3">
            <label htmlFor="agent-message" className="sr-only">
              Message to the design agent
            </label>
            <textarea
              ref={inputRef}
              id="agent-message"
              rows={2}
              maxLength={2000}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              disabled={pending || Boolean(unavailable)}
              aria-describedby="agent-panel-help"
              placeholder="e.g. Walnut desk with seven drawers under PKR 170,000"
              className="w-full resize-y rounded-xl border border-line bg-surface px-3 py-2 text-xs leading-relaxed text-ink outline-none placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-muted">
                Ctrl/Cmd + Enter sends. Guests can ask too - nothing is charged or saved.
              </p>
              <button
                type="submit"
                disabled={pending || Boolean(unavailable) || input.trim().length === 0}
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-4 text-xs font-semibold text-white transition-colors hover:bg-terracotta-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                {pending ? "Asking..." : "Ask agent"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </section>
  );
}

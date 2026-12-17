/**
 * The provider boundary for the FurniGrid Design Agent.
 *
 * Everything above this file (the run loop, the six read-only tools) sees only
 * these types. GroqProvider is the live implementation; MockProvider is the
 * deterministic one used by tests and offline demos.
 */

export type ProviderRole = "system" | "user" | "assistant" | "tool";

export interface ProviderToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface ProviderMessage {
  role: ProviderRole;
  content: string;
  /** Set on assistant turns that requested one or more tools. */
  toolCalls?: ProviderToolCall[];
  /** Set on `tool` messages: the call this result answers. */
  toolCallId?: string;
  /** Set on `tool` messages: the tool name. */
  name?: string;
}

export interface ProviderToolDefinition {
  name: string;
  description: string;
  /** JSON Schema describing the tool's argument object. */
  parameters: Record<string, unknown>;
}

export interface ProviderUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export type ProviderResponse =
  | { type: "message"; content: string; usage?: ProviderUsage }
  | {
      type: "tool_calls";
      calls: ProviderToolCall[];
      /** Optional assistant text that accompanied the tool calls. */
      content?: string;
      usage?: ProviderUsage;
    };

export interface ProviderChatInput {
  messages: ProviderMessage[];
  tools: ProviderToolDefinition[];
  /** Caller cancellation; combined with the provider timeout. */
  signal?: AbortSignal;
  maxOutputTokens?: number;
  temperature?: number;
}

export interface ModelProvider {
  readonly name: string;
  readonly model: string;
  chat(input: ProviderChatInput): Promise<ProviderResponse>;
}

export type ProviderErrorKind =
  "aborted" | "auth" | "malformed" | "network" | "rate_limit" | "server" | "timeout";

/**
 * A normalized provider failure.
 *
 * Messages are safe to log and to show: they never contain the API key,
 * request headers, or the raw upstream response body.
 */
export class ProviderError extends Error {
  readonly kind: ProviderErrorKind;
  readonly status?: number;
  readonly retryAfterMs?: number;

  constructor(
    kind: ProviderErrorKind,
    message: string,
    options: { status?: number; retryAfterMs?: number } = {},
  ) {
    super(message);
    this.name = "ProviderError";
    this.kind = kind;
    if (options.status !== undefined) this.status = options.status;
    if (options.retryAfterMs !== undefined) this.retryAfterMs = options.retryAfterMs;
  }
}

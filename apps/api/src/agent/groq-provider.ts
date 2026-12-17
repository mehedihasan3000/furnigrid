import { z } from "zod";

import {
  ProviderError,
  type ModelProvider,
  type ProviderChatInput,
  type ProviderMessage,
  type ProviderResponse,
  type ProviderToolDefinition,
  type ProviderUsage,
} from "./provider.js";

export const DEFAULT_GROQ_BASE_URL = "https://api.groq.com/openai/v1";
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";
export const DEFAULT_GROQ_TIMEOUT_MS = 20_000;
export const DEFAULT_MAX_OUTPUT_TOKENS = 1024;
export const MAX_OUTPUT_TOKENS_LIMIT = 4096;
export const DEFAULT_TEMPERATURE = 0.2;

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface GroqProviderOptions {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  timeoutMs?: number;
  maxOutputTokens?: number;
  /** Injectable for tests; defaults to the global fetch. */
  fetchImpl?: FetchLike;
}

const groqToolCallSchema = z.object({
  id: z.string().min(1),
  type: z.literal("function").optional(),
  function: z.object({
    name: z.string().min(1),
    arguments: z.string(),
  }),
});

const groqCompletionSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullable().optional(),
          tool_calls: z.array(groqToolCallSchema).optional(),
        }),
      }),
    )
    .min(1),
  usage: z
    .object({
      prompt_tokens: z.number().int().nonnegative().optional(),
      completion_tokens: z.number().int().nonnegative().optional(),
      total_tokens: z.number().int().nonnegative().optional(),
    })
    .optional(),
});

type GroqCompletion = z.infer<typeof groqCompletionSchema>;

/**
 * OpenAI-compatible adapter for Groq's free tier.
 *
 * The API key lives only in this instance. It is sent in the Authorization
 * header and is never logged, echoed, or attached to an error.
 */
export class GroqProvider implements ModelProvider {
  readonly name = "groq";
  readonly model: string;

  readonly #apiKey: string;
  readonly #baseUrl: string;
  readonly #timeoutMs: number;
  readonly #maxOutputTokens: number;
  readonly #fetch: FetchLike;

  constructor(options: GroqProviderOptions) {
    const apiKey = options.apiKey.trim();
    if (apiKey.length === 0) {
      throw new TypeError("GroqProvider needs a non-empty API key.");
    }

    const baseUrl = (options.baseUrl ?? DEFAULT_GROQ_BASE_URL).trim().replace(/\/+$/, "");
    let parsedBaseUrl: URL;
    try {
      parsedBaseUrl = new URL(baseUrl);
    } catch {
      throw new TypeError("GroqProvider base URL must be an absolute http(s) URL.");
    }
    if (parsedBaseUrl.protocol !== "http:" && parsedBaseUrl.protocol !== "https:") {
      throw new TypeError("GroqProvider base URL must be an absolute http(s) URL.");
    }

    this.#apiKey = apiKey;
    this.#baseUrl = baseUrl;
    this.model = options.model?.trim() || DEFAULT_GROQ_MODEL;
    this.#timeoutMs =
      options.timeoutMs !== undefined && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
        ? Math.trunc(options.timeoutMs)
        : DEFAULT_GROQ_TIMEOUT_MS;
    this.#maxOutputTokens =
      options.maxOutputTokens !== undefined
        ? clampMaxTokens(options.maxOutputTokens)
        : DEFAULT_MAX_OUTPUT_TOKENS;
    this.#fetch = options.fetchImpl ?? ((url, init) => fetch(url, init));
  }

  async chat(input: ProviderChatInput): Promise<ProviderResponse> {
    const timeout = createTimeoutSignal(this.#timeoutMs, input.signal);

    try {
      const body: Record<string, unknown> = {
        model: this.model,
        messages: input.messages.map(toGroqMessage),
        temperature: clampTemperature(input.temperature),
        max_tokens: clampMaxTokens(input.maxOutputTokens ?? this.#maxOutputTokens),
      };
      if (input.tools.length > 0) {
        body.tools = input.tools.map(toGroqTool);
        body.tool_choice = "auto";
      }

      let response: Response;
      try {
        response = await this.#fetch(`${this.#baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.#apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
          signal: timeout.signal,
        });
      } catch (error) {
        throw normalizeFetchError(error, input.signal, timeout.timedOut());
      }

      if (!response.ok) {
        throw errorForStatus(response);
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch (error) {
        throw normalizeFetchError(error, input.signal, timeout.timedOut(), "malformed");
      }

      const parsed = groqCompletionSchema.safeParse(payload);
      if (!parsed.success) {
        throw new ProviderError("malformed", "The AI provider returned an unexpected response.");
      }

      return toProviderResponse(parsed.data);
    } finally {
      timeout.cleanup();
    }
  }
}

function toProviderResponse(completion: GroqCompletion): ProviderResponse {
  const message = completion.choices[0]?.message;
  if (!message) {
    throw new ProviderError("malformed", "The AI provider returned an empty response.");
  }

  const usage = toUsage(completion.usage);
  const calls = message.tool_calls ?? [];

  if (calls.length > 0) {
    const response: ProviderResponse = {
      type: "tool_calls",
      calls: calls.map((call) => ({
        id: call.id,
        name: call.function.name,
        arguments: parseToolArguments(call.function.arguments),
      })),
    };
    const content = message.content?.trim();
    if (content) response.content = content;
    if (usage) response.usage = usage;
    return response;
  }

  const content = message.content?.trim();
  if (!content) {
    throw new ProviderError("malformed", "The AI provider returned an empty message.");
  }

  const response: ProviderResponse = { type: "message", content };
  if (usage) response.usage = usage;
  return response;
}

function parseToolArguments(raw: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ProviderError(
      "malformed",
      "The AI provider returned tool arguments that are not valid JSON.",
    );
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new ProviderError(
      "malformed",
      "The AI provider returned tool arguments that are not an object.",
    );
  }

  return parsed as Record<string, unknown>;
}

function toGroqMessage(message: ProviderMessage): Record<string, unknown> {
  if (message.role === "tool") {
    if (!message.toolCallId) {
      throw new TypeError("A tool message needs the id of the call it answers.");
    }
    return {
      role: "tool",
      tool_call_id: message.toolCallId,
      content: message.content,
    };
  }

  if (message.role === "assistant" && message.toolCalls && message.toolCalls.length > 0) {
    return {
      role: "assistant",
      content: message.content,
      tool_calls: message.toolCalls.map((call) => ({
        id: call.id,
        type: "function",
        function: {
          name: call.name,
          arguments: JSON.stringify(call.arguments),
        },
      })),
    };
  }

  return { role: message.role, content: message.content };
}

function toGroqTool(tool: ProviderToolDefinition): Record<string, unknown> {
  return {
    type: "function",
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  };
}

function toUsage(usage: GroqCompletion["usage"]): ProviderUsage | undefined {
  if (!usage) return undefined;

  const mapped: ProviderUsage = {};
  if (usage.prompt_tokens !== undefined) mapped.promptTokens = usage.prompt_tokens;
  if (usage.completion_tokens !== undefined) mapped.completionTokens = usage.completion_tokens;
  if (usage.total_tokens !== undefined) mapped.totalTokens = usage.total_tokens;
  return Object.keys(mapped).length > 0 ? mapped : undefined;
}

function errorForStatus(response: Response): ProviderError {
  const status = response.status;

  if (status === 429) {
    return new ProviderError("rate_limit", "The AI provider is rate limiting requests.", {
      status,
      retryAfterMs: parseRetryAfter(response.headers.get("retry-after")) ?? 30_000,
    });
  }

  if (status === 401 || status === 403) {
    return new ProviderError("auth", "The AI provider rejected the server credentials.", {
      status,
    });
  }

  if (status >= 500) {
    return new ProviderError("server", "The AI provider is unavailable right now.", { status });
  }

  return new ProviderError("server", `The AI provider rejected the request (HTTP ${status}).`, {
    status,
  });
}

/** Parses both Retry-After forms: delay seconds and an HTTP date. */
export function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;

  const trimmed = value.trim();
  if (trimmed.length === 0) return undefined;

  const seconds = Number(trimmed);
  if (Number.isFinite(seconds)) {
    return seconds >= 0 ? Math.round(seconds * 1000) : undefined;
  }

  const timestamp = Date.parse(trimmed);
  if (Number.isFinite(timestamp)) {
    return Math.max(0, timestamp - Date.now());
  }

  return undefined;
}

function normalizeFetchError(
  error: unknown,
  callerSignal: AbortSignal | undefined,
  timedOut: boolean,
  fallback: "network" | "malformed" = "network",
): ProviderError {
  if (callerSignal?.aborted) {
    return new ProviderError("aborted", "The AI request was cancelled.");
  }
  if (timedOut) {
    return new ProviderError("timeout", "The AI provider did not respond in time.");
  }
  if (error instanceof ProviderError) {
    return error;
  }
  return fallback === "network"
    ? new ProviderError("network", "Could not reach the AI provider.")
    : new ProviderError("malformed", "The AI provider returned an unreadable response.");
}

function clampMaxTokens(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_MAX_OUTPUT_TOKENS;
  return Math.min(Math.max(Math.trunc(value), 1), MAX_OUTPUT_TOKENS_LIMIT);
}

function clampTemperature(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return DEFAULT_TEMPERATURE;
  return Math.min(Math.max(value, 0), 1);
}

function createTimeoutSignal(timeoutMs: number, callerSignal?: AbortSignal) {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  timer.unref?.();

  const onAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) controller.abort();
    else callerSignal.addEventListener("abort", onAbort, { once: true });
  }

  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      callerSignal?.removeEventListener("abort", onAbort);
    },
  };
}

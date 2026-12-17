import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DEFAULT_GROQ_BASE_URL,
  DEFAULT_GROQ_MODEL,
  GroqProvider,
  MAX_OUTPUT_TOKENS_LIMIT,
  ProviderError,
  parseRetryAfter,
  type GroqProviderOptions,
  type ProviderChatInput,
} from "./index.js";

const API_KEY = "gsk_test_key_never_logged";

const INPUT: ProviderChatInput = {
  messages: [{ role: "user", content: "I need a walnut desk under PKR 170,000." }],
  tools: [],
};

interface CapturedRequest {
  url: string;
  init: RequestInit;
}

interface WireBody {
  model: string;
  messages: Array<Record<string, unknown>>;
  temperature: number;
  max_tokens: number;
  tools?: Array<{
    type: string;
    function: { name: string; description: string; parameters: unknown };
  }>;
  tool_choice?: string;
}

function completion(message: Record<string, unknown>, usage?: Record<string, number>): Response {
  return new Response(
    JSON.stringify({
      id: "chatcmpl-test",
      choices: [{ index: 0, message, finish_reason: "stop" }],
      usage,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

function setup(
  responseFactory: (url: string, init: RequestInit) => Response | Promise<Response>,
  overrides: Partial<GroqProviderOptions> = {},
) {
  const requests: CapturedRequest[] = [];
  const provider = new GroqProvider({
    apiKey: API_KEY,
    model: DEFAULT_GROQ_MODEL,
    fetchImpl: async (url, init) => {
      requests.push({ url, init });
      return responseFactory(url, init);
    },
    ...overrides,
  });
  return { provider, requests };
}

function bodyOf(request: CapturedRequest): WireBody {
  return JSON.parse(String(request.init.body)) as WireBody;
}

async function expectProviderError(
  promise: Promise<unknown>,
  kind: ProviderError["kind"],
): Promise<ProviderError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof ProviderError, "expected a ProviderError");
    assert.equal(error.kind, kind);
    assert.ok(!error.message.includes(API_KEY), "the API key must never appear in an error");
    return error;
  }
  assert.fail(`expected a ${kind} ProviderError`);
}

describe("GroqProvider", () => {
  it("sends an OpenAI-compatible chat request with tools", async () => {
    const { provider, requests } = setup(() =>
      completion({ role: "assistant", content: "Hello." }),
    );

    const response = await provider.chat({
      ...INPUT,
      tools: [
        {
          name: "search_products",
          description: "Search the published catalogue.",
          parameters: {
            type: "object",
            properties: { query: { type: "string" } },
            additionalProperties: false,
          },
        },
      ],
    });

    assert.deepEqual(response, { type: "message", content: "Hello." });
    assert.equal(requests.length, 1);

    const request = requests[0];
    assert.ok(request);
    assert.equal(request.url, `${DEFAULT_GROQ_BASE_URL}/chat/completions`);
    assert.equal(request.init.method, "POST");

    const headers = new Headers(request.init.headers);
    assert.equal(headers.get("authorization"), `Bearer ${API_KEY}`);
    assert.equal(headers.get("content-type"), "application/json");

    const body = bodyOf(request);
    assert.equal(body.model, DEFAULT_GROQ_MODEL);
    assert.equal(body.temperature, 0.2);
    assert.equal(body.max_tokens, 1024);
    assert.equal(body.tool_choice, "auto");
    assert.deepEqual(body.messages, [
      { role: "user", content: "I need a walnut desk under PKR 170,000." },
    ]);
    assert.equal(body.tools?.length, 1);
    assert.equal(body.tools?.[0]?.type, "function");
    assert.equal(body.tools?.[0]?.function.name, "search_products");
    assert.deepEqual(body.tools?.[0]?.function.parameters, {
      type: "object",
      properties: { query: { type: "string" } },
      additionalProperties: false,
    });
  });

  it("omits the tools field when no tools are supplied", async () => {
    const { provider, requests } = setup(() =>
      completion({ role: "assistant", content: "Which room is it for?" }),
    );

    await provider.chat(INPUT);

    const body = bodyOf(requests[0]!);
    assert.equal(body.tools, undefined);
    assert.equal(body.tool_choice, undefined);
  });

  it("normalizes a plain message and maps usage", async () => {
    const { provider } = setup(() =>
      completion(
        { role: "assistant", content: "  PKR 162,000.  " },
        {
          prompt_tokens: 120,
          completion_tokens: 30,
          total_tokens: 150,
        },
      ),
    );

    const response = await provider.chat(INPUT);

    assert.deepEqual(response, {
      type: "message",
      content: "PKR 162,000.",
      usage: { promptTokens: 120, completionTokens: 30, totalTokens: 150 },
    });
  });

  it("normalizes tool calls and parses their JSON arguments", async () => {
    const { provider } = setup(() =>
      completion({
        role: "assistant",
        content: "Let me check the catalogue.",
        tool_calls: [
          {
            id: "call_1",
            type: "function",
            function: {
              name: "search_products",
              arguments: '{"query":"desk","maxPriceMinor":17000000}',
            },
          },
          {
            id: "call_2",
            type: "function",
            function: { name: "get_option_details", arguments: "{}" },
          },
        ],
      }),
    );

    const response = await provider.chat(INPUT);

    assert.deepEqual(response, {
      type: "tool_calls",
      content: "Let me check the catalogue.",
      calls: [
        {
          id: "call_1",
          name: "search_products",
          arguments: { query: "desk", maxPriceMinor: 17000000 },
        },
        { id: "call_2", name: "get_option_details", arguments: {} },
      ],
    });
  });

  it("serializes assistant tool calls and tool results back to the wire format", async () => {
    const { provider, requests } = setup(() => completion({ role: "assistant", content: "Done." }));

    await provider.chat({
      messages: [
        { role: "system", content: "You are the FurniGrid design assistant." },
        { role: "user", content: "Find a desk." },
        {
          role: "assistant",
          content: "",
          toolCalls: [{ id: "call_1", name: "search_products", arguments: { query: "desk" } }],
        },
        {
          role: "tool",
          content: '{"products":[]}',
          toolCallId: "call_1",
          name: "search_products",
        },
      ],
      tools: [],
    });

    const messages = bodyOf(requests[0]!).messages;
    assert.deepEqual(messages[2], {
      role: "assistant",
      content: "",
      tool_calls: [
        {
          id: "call_1",
          type: "function",
          function: { name: "search_products", arguments: '{"query":"desk"}' },
        },
      ],
    });
    assert.deepEqual(messages[3], {
      role: "tool",
      tool_call_id: "call_1",
      content: '{"products":[]}',
    });
  });

  it("maps 429 to rate_limit with the Retry-After delay", async () => {
    const { provider } = setup(
      () => new Response("slow down", { status: 429, headers: { "Retry-After": "12" } }),
    );

    const error = await expectProviderError(provider.chat(INPUT), "rate_limit");

    assert.equal(error.status, 429);
    assert.equal(error.retryAfterMs, 12_000);
  });

  it("maps an HTTP-date Retry-After to a millisecond delay", async () => {
    const { provider } = setup(
      () =>
        new Response("slow down", {
          status: 429,
          headers: { "Retry-After": new Date(Date.now() + 5_000).toUTCString() },
        }),
    );

    const error = await expectProviderError(provider.chat(INPUT), "rate_limit");

    assert.ok(error.retryAfterMs !== undefined);
    assert.ok(error.retryAfterMs > 0 && error.retryAfterMs <= 5_000);
  });

  it("maps 401 and 403 to auth", async () => {
    for (const status of [401, 403]) {
      const { provider } = setup(() => new Response("nope", { status }));
      const error = await expectProviderError(provider.chat(INPUT), "auth");
      assert.equal(error.status, status);
    }
  });

  it("maps 5xx to server", async () => {
    const { provider } = setup(() => new Response("upstream down", { status: 503 }));

    const error = await expectProviderError(provider.chat(INPUT), "server");

    assert.equal(error.status, 503);
  });

  it("maps a timeout to timeout", async () => {
    const { provider } = setup(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        }),
      { timeoutMs: 5 },
    );

    await expectProviderError(provider.chat(INPUT), "timeout");
  });

  it("maps caller cancellation to aborted", async () => {
    const controller = new AbortController();
    const { provider } = setup(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          );
        }),
    );

    const pending = provider.chat({ ...INPUT, signal: controller.signal });
    controller.abort();

    await expectProviderError(pending, "aborted");
  });

  it("maps a network failure to network", async () => {
    const { provider } = setup(() => {
      throw new TypeError("fetch failed");
    });

    await expectProviderError(provider.chat(INPUT), "network");
  });

  it("rejects unreadable bodies and unexpected shapes as malformed", async () => {
    const unreadable = setup(() => new Response("not json", { status: 200 }));
    await expectProviderError(unreadable.provider.chat(INPUT), "malformed");

    const empty = setup(() => new Response(JSON.stringify({ choices: [] }), { status: 200 }));
    await expectProviderError(empty.provider.chat(INPUT), "malformed");
  });

  it("rejects malformed tool arguments and empty messages as malformed", async () => {
    const badArguments = setup(() =>
      completion({
        role: "assistant",
        tool_calls: [
          {
            id: "call_1",
            type: "function",
            function: { name: "search_products", arguments: "{not json" },
          },
        ],
      }),
    );
    await expectProviderError(badArguments.provider.chat(INPUT), "malformed");

    const arrayArguments = setup(() =>
      completion({
        role: "assistant",
        tool_calls: [
          {
            id: "call_1",
            type: "function",
            function: { name: "search_products", arguments: "[]" },
          },
        ],
      }),
    );
    await expectProviderError(arrayArguments.provider.chat(INPUT), "malformed");

    const emptyMessage = setup(() => completion({ role: "assistant", content: "   " }));
    await expectProviderError(emptyMessage.provider.chat(INPUT), "malformed");
  });

  it("clamps output tokens and temperature", async () => {
    const { provider, requests } = setup(() => completion({ role: "assistant", content: "ok" }));

    await provider.chat({ ...INPUT, maxOutputTokens: 99_999, temperature: 5 });
    await provider.chat({ ...INPUT, maxOutputTokens: 0, temperature: -1 });

    const first = bodyOf(requests[0]!);
    assert.equal(first.max_tokens, MAX_OUTPUT_TOKENS_LIMIT);
    assert.equal(first.temperature, 1);

    const second = bodyOf(requests[1]!);
    assert.equal(second.max_tokens, 1);
    assert.equal(second.temperature, 0);
  });

  it("normalizes the base URL and uses a custom model", async () => {
    const { provider, requests } = setup(() => completion({ role: "assistant", content: "ok" }), {
      baseUrl: "https://example.test/openai/v1///",
      model: " openai/gpt-oss-20b ",
    });

    assert.equal(provider.model, "openai/gpt-oss-20b");
    await provider.chat(INPUT);

    assert.equal(requests[0]?.url, "https://example.test/openai/v1/chat/completions");
    assert.equal(bodyOf(requests[0]!).model, "openai/gpt-oss-20b");
  });

  it("rejects an empty key or a non-http base URL", () => {
    assert.throws(() => new GroqProvider({ apiKey: "   " }), /non-empty API key/);
    assert.throws(
      () => new GroqProvider({ apiKey: API_KEY, baseUrl: "file:///etc/passwd" }),
      /absolute http\(s\) URL/,
    );
    assert.throws(
      () => new GroqProvider({ apiKey: API_KEY, baseUrl: "not a url" }),
      /absolute http\(s\) URL/,
    );
  });
});

describe("parseRetryAfter", () => {
  it("accepts seconds, HTTP dates, and rejects junk", () => {
    assert.equal(parseRetryAfter("30"), 30_000);
    assert.equal(parseRetryAfter("0"), 0);
    assert.equal(parseRetryAfter(null), undefined);
    assert.equal(parseRetryAfter("soon"), undefined);
    assert.equal(parseRetryAfter("-5"), undefined);

    const delay = parseRetryAfter(new Date(Date.now() + 10_000).toUTCString());
    assert.ok(delay !== undefined && delay > 0 && delay <= 10_000);
  });
});

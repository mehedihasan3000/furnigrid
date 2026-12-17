import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { AgentToolErrorCode } from "@furnigrid/contracts";

import {
  CANCELLED_MESSAGE,
  INVALID_RETRIES_MESSAGE,
  MAX_TOOL_RESULT_CHARS,
  PROVIDER_ERROR_MESSAGE,
  RATE_LIMIT_MESSAGE,
  TIMEOUT_MESSAGE,
  TOOL_LIMIT_MESSAGE,
  runAgentLoop,
  serializeToolResult,
  type AgentToolCallRecord,
} from "./run-loop.js";
import { MockProvider } from "./mock-provider.js";
import { ProviderError } from "./provider.js";
import type { AgentToolOutcome } from "./tool-definitions.js";

const PRODUCT_ID = "44444444-4444-4444-8444-444444444444";
const CONFIGURATION = {
  selections: { finish: "walnut", hardware: "brass", storage: "seven_drawers" },
};

const PREVIEW = {
  productId: PRODUCT_ID,
  productName: "Executive Desk",
  productSlug: "executive-desk",
  schemaVersion: 1,
  configuration: CONFIGURATION,
  selections: [
    {
      group: "finish",
      groupLabel: "Wood finish",
      option: "walnut",
      optionLabel: "Walnut",
      priceAdjustmentMinor: 1_800_000,
    },
    {
      group: "hardware",
      groupLabel: "Hardware",
      option: "brass",
      optionLabel: "Brass",
      priceAdjustmentMinor: 0,
    },
    {
      group: "storage",
      groupLabel: "Storage",
      option: "seven_drawers",
      optionLabel: "Seven drawers",
      priceAdjustmentMinor: 2_400_000,
    },
  ],
  estimate: {
    currency: "PKR",
    basePriceMinor: 12_000_000,
    adjustments: [
      { label: "Wood finish: Walnut", amountMinor: 1_800_000 },
      { label: "Storage: Seven drawers", amountMinor: 2_400_000 },
    ],
    totalMinor: 16_200_000,
    pricedAt: "2026-12-17T10:00:00.000Z",
    priceRuleVersion: 1,
  },
  requiresUserApproval: true,
};

function ok(tool: string, result: Record<string, unknown>): AgentToolOutcome {
  return { status: "ok", tool, result, summary: `${tool} ok` };
}

function failed(
  tool: string,
  status: "error" | "denied",
  code: AgentToolErrorCode,
): AgentToolOutcome {
  return {
    status,
    tool,
    error: { code, message: "Invalid input." },
    summary: `${status}:${code}`,
  };
}

function toolCalls(
  calls: Array<{ id: string; name: string; arguments?: Record<string, unknown> }>,
) {
  return {
    type: "tool_calls" as const,
    calls: calls.map((call) => ({ ...call, arguments: call.arguments ?? {} })),
  };
}

const USER_MESSAGE = "I need a walnut desk under PKR 170,000.";

describe("agent run loop", () => {
  it("returns a proposal only from a valid preview result and logs tool calls", async () => {
    const provider = new MockProvider({
      script: [
        {
          ...toolCalls([{ id: "call_1", name: "search_products", arguments: { query: "desk" } }]),
          usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
        },
        {
          ...toolCalls([
            {
              id: "call_2",
              name: "prepare_configuration_preview",
              arguments: { productId: PRODUCT_ID, configuration: CONFIGURATION },
            },
          ]),
          usage: { promptTokens: 20, completionTokens: 5, totalTokens: 25 },
        },
        { type: "message", content: "Walnut desk with seven drawers: PKR 162,000." },
      ],
    });
    const records: AgentToolCallRecord[] = [];
    const result = await runAgentLoop({
      provider,
      history: [{ role: "assistant", content: "Hello, how can I help?" }],
      userMessage: USER_MESSAGE,
      executeTool: async (name) => {
        if (name === "search_products") {
          return ok("search_products", {
            products: [{ id: PRODUCT_ID, slug: "executive-desk", name: "Executive Desk" }],
            count: 1,
            limit: 10,
          });
        }
        return ok("prepare_configuration_preview", { valid: true, preview: PREVIEW });
      },
      recordToolCall: (record) => {
        records.push(record);
      },
      turnTimeoutMs: 2_000,
    });

    assert.equal(result.status, "COMPLETED");
    assert.equal(result.message, "Walnut desk with seven drawers: PKR 162,000.");
    assert.equal(result.proposal?.productId, PRODUCT_ID);
    assert.equal(result.proposal?.estimatedTotalMinor, 16_200_000);
    assert.equal(result.proposal?.currency, "PKR");
    assert.equal(result.proposal?.requiresUserApproval, true);
    assert.deepEqual(result.proposal?.configuration, CONFIGURATION);
    assert.equal(result.preview?.productSlug, "executive-desk");
    assert.deepEqual(result.toolCalls, [
      { tool: "search_products", status: "ok", durationMs: result.toolCalls[0]!.durationMs },
      {
        tool: "prepare_configuration_preview",
        status: "ok",
        durationMs: result.toolCalls[1]!.durationMs,
      },
    ]);
    assert.deepEqual(
      records.map((record) => [record.toolName, record.status]),
      [
        ["search_products", "ok"],
        ["prepare_configuration_preview", "ok"],
      ],
    );
    for (const record of records) {
      assert.match(record.inputHash, /^[0-9a-f]{64}$/);
      assert.ok(record.durationMs >= 0);
      assert.ok(record.resultSummary.length <= 200);
      assert.equal(record.resultSummary.includes("productId"), false);
    }
    assert.deepEqual(result.usage, { promptTokens: 30, completionTokens: 10, totalTokens: 40 });

    assert.equal(provider.requests.length, 3);
    const firstRequest = provider.requests[0]!;
    assert.equal(firstRequest.messages[0]!.role, "system");
    assert.match(firstRequest.messages[0]!.content, /FurniGrid design assistant/);
    assert.match(firstRequest.messages[0]!.content, /prepare_configuration_preview/);
    assert.match(firstRequest.messages[0]!.content, /paisa/i);
    assert.deepEqual(
      firstRequest.messages.slice(1).map((message) => message.role),
      ["assistant", "user"],
    );
    assert.equal(firstRequest.messages[2]!.content, USER_MESSAGE);
    assert.deepEqual(
      firstRequest.tools.map((tool) => tool.name),
      [
        "search_products",
        "get_product_configuration_schema",
        "get_option_details",
        "validate_configuration",
        "calculate_estimate",
        "prepare_configuration_preview",
      ],
    );
    // The request recorded earlier must not be mutated by later loop steps.
    assert.equal(firstRequest.messages.length, 3);

    const secondRequest = provider.requests[1]!;
    const toolReply = secondRequest.messages.at(-1)!;
    assert.equal(toolReply.role, "tool");
    assert.equal(toolReply.toolCallId, "call_1");
    assert.equal(toolReply.name, "search_products");
    assert.equal(JSON.parse(toolReply.content).ok, true);
    assert.equal(JSON.parse(toolReply.content).result.count, 1);
  });

  it("does not build a proposal when the preview reports an invalid configuration", async () => {
    const provider = new MockProvider({
      script: [
        toolCalls([
          {
            id: "call_1",
            name: "prepare_configuration_preview",
            arguments: { productId: PRODUCT_ID, configuration: CONFIGURATION },
          },
        ]),
        { type: "message", content: "Marble is not available for this desk." },
      ],
    });
    const result = await runAgentLoop({
      provider,
      history: [],
      userMessage: "Use marble.",
      executeTool: async () =>
        ok("prepare_configuration_preview", {
          valid: false,
          violations: [
            {
              group: "finish",
              option: "marble",
              code: "OPTION_NOT_AVAILABLE",
              message: "marble is not available for Wood finish.",
            },
          ],
        }),
      turnTimeoutMs: 2_000,
    });

    assert.equal(result.status, "COMPLETED");
    assert.equal(result.proposal, null);
    assert.equal(result.preview, null);
    assert.equal(result.toolCalls.length, 1);
    assert.equal(result.toolCalls[0]!.status, "ok");
  });

  it("returns a direct clarifying message with no tool calls", async () => {
    const provider = new MockProvider({
      script: [{ type: "message", content: "Which product are you considering?" }],
    });
    const records: AgentToolCallRecord[] = [];
    const result = await runAgentLoop({
      provider,
      history: [],
      userMessage: "I need something for my office.",
      executeTool: async () => {
        throw new Error("should not execute a tool");
      },
      recordToolCall: (record) => {
        records.push(record);
      },
      turnTimeoutMs: 2_000,
    });

    assert.equal(result.status, "COMPLETED");
    assert.equal(result.message, "Which product are you considering?");
    assert.equal(result.proposal, null);
    assert.deepEqual(result.toolCalls, []);
    assert.deepEqual(records, []);
    assert.equal(provider.requests.length, 1);
  });

  it("allows two retries after invalid tool requests, then succeeds", async () => {
    const invalidCall = (id: string) =>
      toolCalls([{ id, name: "search_products", arguments: { maxPriceMinor: "bad" } }]);
    const provider = new MockProvider({
      script: [
        invalidCall("bad_1"),
        invalidCall("bad_2"),
        toolCalls([{ id: "good", name: "search_products", arguments: { query: "desk" } }]),
        { type: "message", content: "Found the Executive Desk." },
      ],
    });
    const records: AgentToolCallRecord[] = [];
    const result = await runAgentLoop({
      provider,
      history: [],
      userMessage: USER_MESSAGE,
      executeTool: async (name, args) => {
        if ((args as { maxPriceMinor?: unknown }).maxPriceMinor === "bad") {
          return failed("search_products", "error", "INVALID_ARGUMENTS");
        }
        return ok(name, { products: [], count: 0, limit: 10 });
      },
      recordToolCall: (record) => {
        records.push(record);
      },
      turnTimeoutMs: 2_000,
    });

    assert.equal(result.status, "COMPLETED");
    assert.equal(result.message, "Found the Executive Desk.");
    assert.deepEqual(
      result.toolCalls.map((call) => call.status),
      ["error", "error", "ok"],
    );
    assert.deepEqual(
      records.map((record) => record.status),
      ["error", "error", "ok"],
    );
    assert.equal(provider.requests.length, 4);
  });

  it("stops with LIMIT_REACHED after exceeding the invalid-request retry budget", async () => {
    const invalidCall = (id: string) =>
      toolCalls([{ id, name: "search_products", arguments: { maxPriceMinor: "bad" } }]);
    const provider = new MockProvider({
      script: [invalidCall("bad_1"), invalidCall("bad_2"), invalidCall("bad_3")],
    });
    const result = await runAgentLoop({
      provider,
      history: [],
      userMessage: USER_MESSAGE,
      executeTool: async () => failed("search_products", "error", "INVALID_ARGUMENTS"),
      turnTimeoutMs: 2_000,
    });

    assert.equal(result.status, "LIMIT_REACHED");
    assert.equal(result.errorCode, "INVALID_TOOL_RETRIES");
    assert.equal(result.message, INVALID_RETRIES_MESSAGE);
    assert.equal(result.toolCalls.length, 3);
    assert.equal(provider.requests.length, 3);
  });

  it("logs denied tool attempts and returns the stable code to the model", async () => {
    const provider = new MockProvider({
      script: [
        toolCalls([{ id: "call_1", name: "save_design", arguments: { productId: PRODUCT_ID } }]),
        { type: "message", content: "I cannot save designs; use the Save button." },
      ],
    });
    const records: AgentToolCallRecord[] = [];
    const result = await runAgentLoop({
      provider,
      history: [],
      userMessage: "Save this design for me.",
      executeTool: async (name) => ({
        status: "denied",
        tool: name,
        error: { code: "TOOL_NOT_ALLOWED", message: "That tool is not available." },
        summary: "denied:TOOL_NOT_ALLOWED",
      }),
      recordToolCall: (record) => {
        records.push(record);
      },
      turnTimeoutMs: 2_000,
    });

    assert.equal(result.status, "COMPLETED");
    assert.equal(result.message, "I cannot save designs; use the Save button.");
    assert.deepEqual(
      result.toolCalls.map((call) => [call.tool, call.status]),
      [["save_design", "denied"]],
    );
    assert.equal(records[0]!.status, "denied");
    const toolReply = provider.requests[1]!.messages.at(-1)!;
    assert.equal(toolReply.role, "tool");
    assert.equal(JSON.parse(toolReply.content).error.code, "TOOL_NOT_ALLOWED");
  });

  it("enforces the six-tool-call cap per turn", async () => {
    const provider = new MockProvider({
      script: [
        toolCalls(
          Array.from({ length: 7 }, (_, index) => ({
            id: `call_${index + 1}`,
            name: "search_products",
            arguments: { query: `desk ${index + 1}` },
          })),
        ),
      ],
    });
    let executions = 0;
    const result = await runAgentLoop({
      provider,
      history: [],
      userMessage: USER_MESSAGE,
      executeTool: async (name) => {
        executions += 1;
        return ok(name, { products: [], count: 0, limit: 10 });
      },
      turnTimeoutMs: 2_000,
    });

    assert.equal(executions, 6);
    assert.equal(result.status, "LIMIT_REACHED");
    assert.equal(result.errorCode, "TOOL_LIMIT");
    assert.equal(result.message, TOOL_LIMIT_MESSAGE);
    assert.equal(result.toolCalls.length, 6);
  });

  it("catches unexpected tool execution failures as TOOL_FAILED", async () => {
    const provider = new MockProvider({
      script: [
        toolCalls([{ id: "call_1", name: "search_products" }]),
        { type: "message", content: "That lookup failed." },
      ],
    });
    const records: AgentToolCallRecord[] = [];
    const result = await runAgentLoop({
      provider,
      history: [],
      userMessage: USER_MESSAGE,
      executeTool: async () => {
        throw new Error("database exploded with secrets");
      },
      recordToolCall: (record) => {
        records.push(record);
      },
      turnTimeoutMs: 2_000,
    });

    assert.equal(result.status, "COMPLETED");
    assert.equal(records[0]!.status, "error");
    assert.equal(records[0]!.resultSummary, "error:TOOL_FAILED");
    const toolReply = provider.requests[1]!.messages.at(-1)!;
    assert.equal(toolReply.content.includes("secrets"), false);
    assert.equal(JSON.parse(toolReply.content).error.code, "TOOL_FAILED");
  });

  it("maps provider failures to a safe FAILED result", async () => {
    const rateLimited = await runAgentLoop({
      provider: new MockProvider({
        script: [
          () => {
            throw new ProviderError("rate_limit", "upstream body with details", { status: 429 });
          },
        ],
      }),
      history: [],
      userMessage: USER_MESSAGE,
      executeTool: async () => ok("search_products", {}),
      turnTimeoutMs: 2_000,
    });
    assert.equal(rateLimited.status, "FAILED");
    assert.equal(rateLimited.errorCode, "PROVIDER_ERROR");
    assert.equal(rateLimited.message, RATE_LIMIT_MESSAGE);
    assert.equal(rateLimited.message.includes("upstream"), false);
    assert.equal(rateLimited.message.includes("details"), false);

    const serverDown = await runAgentLoop({
      provider: new MockProvider({
        script: [
          () => {
            throw new ProviderError("server", "raw upstream", { status: 500 });
          },
        ],
      }),
      history: [],
      userMessage: USER_MESSAGE,
      executeTool: async () => ok("search_products", {}),
      turnTimeoutMs: 2_000,
    });
    assert.equal(serverDown.status, "FAILED");
    assert.equal(serverDown.errorCode, "PROVIDER_ERROR");
    assert.equal(serverDown.message, PROVIDER_ERROR_MESSAGE);

    const unknownError = await runAgentLoop({
      provider: new MockProvider({
        script: [
          () => {
            throw new TypeError("unexpected");
          },
        ],
      }),
      history: [],
      userMessage: USER_MESSAGE,
      executeTool: async () => ok("search_products", {}),
      turnTimeoutMs: 2_000,
    });
    assert.equal(unknownError.status, "FAILED");
    assert.equal(unknownError.message, PROVIDER_ERROR_MESSAGE);
  });

  it("stops a slow provider call as LIMIT_REACHED on turn timeout", async () => {
    const provider = new MockProvider({
      script: [
        (input) =>
          new Promise((_resolve, reject) => {
            const signal = input.signal;
            if (!signal) return;
            if (signal.aborted) {
              reject(new ProviderError("aborted", "aborted"));
              return;
            }
            signal.addEventListener(
              "abort",
              () => reject(new ProviderError("aborted", "aborted")),
              { once: true },
            );
          }),
      ],
    });
    const result = await runAgentLoop({
      provider,
      history: [],
      userMessage: USER_MESSAGE,
      executeTool: async () => ok("search_products", {}),
      turnTimeoutMs: 20,
    });

    assert.equal(result.status, "LIMIT_REACHED");
    assert.equal(result.errorCode, "TURN_TIMEOUT");
    assert.equal(result.message, TIMEOUT_MESSAGE);
  });

  it("returns CANCELLED when the caller aborts", async () => {
    const controller = new AbortController();
    const provider = new MockProvider({
      script: [
        (input) =>
          new Promise((_resolve, reject) => {
            const signal = input.signal;
            if (!signal) return;
            signal.addEventListener(
              "abort",
              () => reject(new ProviderError("aborted", "aborted")),
              { once: true },
            );
            setTimeout(() => controller.abort(), 5);
            if (signal.aborted) reject(new ProviderError("aborted", "aborted"));
          }),
      ],
    });
    const result = await runAgentLoop({
      provider,
      history: [],
      userMessage: USER_MESSAGE,
      executeTool: async () => ok("search_products", {}),
      signal: controller.signal,
      turnTimeoutMs: 2_000,
    });

    assert.equal(result.status, "CANCELLED");
    assert.equal(result.errorCode, "CANCELLED");
    assert.equal(result.message, CANCELLED_MESSAGE);
    assert.equal(result.proposal, null);
  });

  it("bounds oversized tool results before they reach the model", async () => {
    const provider = new MockProvider({
      script: [
        toolCalls([{ id: "call_1", name: "search_products" }]),
        { type: "message", content: "Done." },
      ],
    });
    const result = await runAgentLoop({
      provider,
      history: [],
      userMessage: USER_MESSAGE,
      executeTool: async (name) => ok(name, { blob: "x".repeat(20_000) }),
      turnTimeoutMs: 2_000,
    });

    assert.equal(result.status, "COMPLETED");
    const content = provider.requests[1]!.messages.at(-1)!.content;
    assert.ok(content.length < MAX_TOOL_RESULT_CHARS);
    const parsed = JSON.parse(content) as { truncated?: boolean; result?: unknown };
    assert.equal(parsed.truncated, true);
    assert.equal(parsed.result, undefined);
  });

  it("sanitizes and caps assistant answers", async () => {
    const provider = new MockProvider({
      script: [{ type: "message", content: `Hello\u0000\n\n${"a".repeat(5_000)}` }],
    });
    const result = await runAgentLoop({
      provider,
      history: [],
      userMessage: USER_MESSAGE,
      executeTool: async () => ok("search_products", {}),
      turnTimeoutMs: 2_000,
    });

    assert.equal(result.status, "COMPLETED");
    assert.ok(result.message.startsWith("Hello a"));
    assert.equal(result.message.length, 4_000);
    assert.ok(result.message.endsWith("..."));

    const empty = await runAgentLoop({
      provider: new MockProvider({ script: [{ type: "message", content: "   " }] }),
      history: [],
      userMessage: USER_MESSAGE,
      executeTool: async () => ok("search_products", {}),
      turnTimeoutMs: 2_000,
    });
    assert.equal(empty.status, "COMPLETED");
    assert.match(empty.message, /could not produce a response/i);
  });

  it("serializes errors without raw internal detail", () => {
    const serialized = serializeToolResult({
      status: "error",
      tool: "search_products",
      error: { code: "INVALID_ARGUMENTS", message: "The tool arguments are invalid." },
      summary: "error:INVALID_ARGUMENTS",
    });
    assert.deepEqual(JSON.parse(serialized), {
      ok: false,
      tool: "search_products",
      error: { code: "INVALID_ARGUMENTS", message: "The tool arguments are invalid." },
    });
  });
});

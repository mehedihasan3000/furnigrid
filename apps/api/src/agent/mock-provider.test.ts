import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { MockProvider, type ProviderChatInput } from "./index.js";

const INPUT: ProviderChatInput = {
  messages: [{ role: "user", content: "I need a desk." }],
  tools: [],
};

describe("MockProvider", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("returns scripted responses in order, then the default", async () => {
    const provider = new MockProvider({
      script: [
        {
          type: "tool_calls",
          calls: [{ id: "call_1", name: "search_products", arguments: { query: "desk" } }],
        },
        { type: "message", content: "PKR 162,000." },
      ],
    });

    assert.equal(provider.name, "mock");
    assert.equal(provider.model, "mock-1");
    assert.equal(provider.remaining, 2);

    assert.deepEqual(await provider.chat(INPUT), {
      type: "tool_calls",
      calls: [{ id: "call_1", name: "search_products", arguments: { query: "desk" } }],
    });
    assert.equal(provider.remaining, 1);

    assert.deepEqual(await provider.chat(INPUT), { type: "message", content: "PKR 162,000." });
    assert.deepEqual(await provider.chat(INPUT), { type: "message", content: "Mock response." });
    assert.equal(provider.remaining, 0);
    assert.equal(provider.requests.length, 3);
  });

  it("evaluates function entries with the incoming request", async () => {
    const provider = new MockProvider({
      script: [
        (input) => ({
          type: "message",
          content: `Saw ${input.messages.length} message(s).`,
        }),
      ],
      defaultResponse: { type: "message", content: "Fallback." },
    });

    assert.deepEqual(await provider.chat(INPUT), {
      type: "message",
      content: "Saw 1 message(s).",
    });
    assert.deepEqual(await provider.chat(INPUT), { type: "message", content: "Fallback." });
  });

  it("records requests without mutating the caller's input", async () => {
    const provider = new MockProvider();
    const messages = [{ role: "user" as const, content: "hello" }];
    const input: ProviderChatInput = { messages, tools: [] };

    await provider.chat(input);

    assert.equal(provider.requests.length, 1);
    assert.equal(provider.requests[0], input);
    assert.deepEqual(input.messages, [{ role: "user", content: "hello" }]);
  });

  it("never touches the network, even when a Groq key is present", async () => {
    const previousKey = process.env.GROQ_API_KEY;
    process.env.GROQ_API_KEY = "gsk_present_but_unused";
    globalThis.fetch = (() => {
      throw new Error("MockProvider must not call fetch");
    }) as typeof fetch;

    try {
      const provider = new MockProvider();
      assert.deepEqual(await provider.chat(INPUT), { type: "message", content: "Mock response." });
    } finally {
      if (previousKey === undefined) delete process.env.GROQ_API_KEY;
      else process.env.GROQ_API_KEY = previousKey;
    }
  });

  it("does not share its script between instances", async () => {
    const script = [{ type: "message" as const, content: "One." }];
    const first = new MockProvider({ script });
    const second = new MockProvider({ script });

    assert.deepEqual(await first.chat(INPUT), { type: "message", content: "One." });
    assert.deepEqual(await second.chat(INPUT), { type: "message", content: "One." });
    assert.equal(script.length, 1);
  });
});

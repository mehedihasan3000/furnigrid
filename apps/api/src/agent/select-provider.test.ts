import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DEFAULT_GROQ_BASE_URL,
  DEFAULT_GROQ_MODEL,
  GroqProvider,
  MockProvider,
  selectProvider,
} from "./index.js";

describe("selectProvider", () => {
  it("uses MockProvider for AI_PROVIDER=mock, with or without a key", () => {
    for (const groqApiKey of [null, "", "gsk_should_be_ignored"]) {
      const selection = selectProvider({ mode: "mock", groqApiKey });
      assert.equal(selection.enabled, true);
      if (!selection.enabled) return;
      assert.ok(selection.provider instanceof MockProvider);
    }
  });

  it("uses GroqProvider when a key is configured", () => {
    const selection = selectProvider({ mode: "groq", groqApiKey: "  gsk_live_key  " });

    assert.equal(selection.enabled, true);
    if (!selection.enabled) return;
    assert.ok(selection.provider instanceof GroqProvider);
    assert.equal(selection.provider.name, "groq");
    assert.equal(selection.provider.model, DEFAULT_GROQ_MODEL);
  });

  it("defaults to Groq when AI_PROVIDER is unset or blank", () => {
    for (const mode of [undefined, null, "", "  "]) {
      const selection = selectProvider({ mode, groqApiKey: "gsk_live_key" });
      assert.equal(selection.enabled, true);
      if (!selection.enabled) return;
      assert.ok(selection.provider instanceof GroqProvider);
    }
  });

  it("passes the model through and accepts provider limits", () => {
    const selection = selectProvider({
      mode: "GROQ",
      groqApiKey: "gsk_live_key",
      groqModel: " openai/gpt-oss-20b ",
      groqBaseUrl: " https://groq.example.test/openai/v1 ",
      timeoutMs: 5_000,
      maxOutputTokens: 256,
    });

    assert.equal(selection.enabled, true);
    if (!selection.enabled) return;
    assert.ok(selection.provider instanceof GroqProvider);
    assert.equal(selection.provider.model, "openai/gpt-oss-20b");
  });

  it("disables the agent when the key is missing", () => {
    for (const groqApiKey of [undefined, null, "", "   "]) {
      const selection = selectProvider({ mode: "groq", groqApiKey });
      assert.deepEqual(selection, { enabled: false, reason: "missing_key" });
    }
  });

  it("disables the agent for an unrecognized AI_PROVIDER value", () => {
    for (const mode of ["disabled", "none", "openai", "grok"]) {
      const selection = selectProvider({ mode, groqApiKey: "gsk_live_key" });
      assert.deepEqual(selection, { enabled: false, reason: "disabled" });
    }
  });

  it("does not require a key to build the mock provider", () => {
    const selection = selectProvider({ mode: "mock" });
    assert.equal(selection.enabled, true);
    if (!selection.enabled) return;
    assert.equal(selection.provider.name, "mock");
  });

  it("exposes the documented defaults", () => {
    assert.equal(DEFAULT_GROQ_BASE_URL, "https://api.groq.com/openai/v1");
    assert.equal(DEFAULT_GROQ_MODEL, "openai/gpt-oss-120b");
  });
});

import type { ModelProvider, ProviderChatInput, ProviderResponse } from "./provider.js";

export type MockScriptEntry =
  ProviderResponse | ((input: ProviderChatInput) => ProviderResponse | Promise<ProviderResponse>);

export interface MockProviderOptions {
  /** Responses returned in order; a function entry is evaluated per call. */
  script?: MockScriptEntry[];
  name?: string;
  model?: string;
  /** Returned once the script is exhausted. */
  defaultResponse?: ProviderResponse;
}

const FALLBACK_RESPONSE: ProviderResponse = { type: "message", content: "Mock response." };

/**
 * Deterministic provider for tests and offline demos.
 *
 * It makes no network call of any kind, even when GROQ_API_KEY is set in the
 * environment, and records every request so tests can assert on the loop.
 */
export class MockProvider implements ModelProvider {
  readonly name: string;
  readonly model: string;
  readonly requests: ProviderChatInput[] = [];

  readonly #script: MockScriptEntry[];
  readonly #defaultResponse: ProviderResponse;

  constructor(options: MockProviderOptions = {}) {
    this.name = options.name ?? "mock";
    this.model = options.model ?? "mock-1";
    this.#script = [...(options.script ?? [])];
    this.#defaultResponse = options.defaultResponse ?? FALLBACK_RESPONSE;
  }

  get remaining(): number {
    return this.#script.length;
  }

  async chat(input: ProviderChatInput): Promise<ProviderResponse> {
    this.requests.push(input);

    const entry = this.#script.shift();
    if (!entry) return this.#defaultResponse;
    return typeof entry === "function" ? entry(input) : entry;
  }
}

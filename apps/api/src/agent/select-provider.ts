import {
  DEFAULT_GROQ_BASE_URL,
  DEFAULT_GROQ_MODEL,
  DEFAULT_GROQ_TIMEOUT_MS,
  GroqProvider,
} from "./groq-provider.js";
import { MockProvider } from "./mock-provider.js";
import type { ModelProvider } from "./provider.js";

export interface AgentProviderConfig {
  /** `AI_PROVIDER`: "groq" (default) or "mock"; anything else disables the agent. */
  mode?: string | null;
  groqApiKey?: string | null;
  groqModel?: string | null;
  groqBaseUrl?: string | null;
  timeoutMs?: number;
  maxOutputTokens?: number;
}

export type ProviderSelection =
  | { enabled: true; provider: ModelProvider }
  | { enabled: false; reason: "disabled" | "missing_key" };

/**
 * Chooses the provider without touching the network or reading process.env.
 *
 * Missing credentials degrade to a disabled agent instead of crashing the API;
 * the manual configurator must keep working when the provider is unavailable.
 */
export function selectProvider(config: AgentProviderConfig = {}): ProviderSelection {
  const mode = (config.mode ?? "groq").trim().toLowerCase();

  if (mode === "mock") {
    return { enabled: true, provider: new MockProvider() };
  }

  if (mode !== "" && mode !== "groq") {
    return { enabled: false, reason: "disabled" };
  }

  const apiKey = config.groqApiKey?.trim();
  if (!apiKey) {
    return { enabled: false, reason: "missing_key" };
  }

  return {
    enabled: true,
    provider: new GroqProvider({
      apiKey,
      model: config.groqModel?.trim() || DEFAULT_GROQ_MODEL,
      baseUrl: config.groqBaseUrl?.trim() || DEFAULT_GROQ_BASE_URL,
      timeoutMs: config.timeoutMs ?? DEFAULT_GROQ_TIMEOUT_MS,
      maxOutputTokens: config.maxOutputTokens,
    }),
  };
}

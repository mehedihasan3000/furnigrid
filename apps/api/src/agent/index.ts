import { env } from "../env.js";
import { logger } from "../lib/logger.js";
import { selectProvider, type ProviderSelection } from "./select-provider.js";

let cached: ProviderSelection | undefined;

/**
 * Resolves the configured provider once per process from the API environment.
 *
 * `AI_PROVIDER=mock` always yields the offline MockProvider, `AI_PROVIDER=groq`
 * (the default) uses Groq when `GROQ_API_KEY` is set, and any other value or a
 * missing key returns `{ enabled: false }` so callers can show a clear
 * "AI unavailable" state. Only the provider name and model are logged.
 */
export function resolveAgentProvider(): ProviderSelection {
  if (cached) return cached;

  const selection = selectProvider({
    mode: env.aiProvider,
    groqApiKey: env.groqApiKey,
    groqModel: env.groqModel,
    groqBaseUrl: env.groqBaseUrl,
    timeoutMs: env.agentTimeoutMs,
    maxOutputTokens: env.agentMaxOutputTokens,
  });

  if (selection.enabled) {
    logger.info(
      { provider: selection.provider.name, model: selection.provider.model },
      "AI provider ready",
    );
  } else {
    logger.warn({ reason: selection.reason }, "AI provider unavailable");
  }

  cached = selection;
  return selection;
}

/** Test-only: forget the memoized selection. */
export function resetAgentProvider(): void {
  cached = undefined;
}

export * from "./groq-provider.js";
export * from "./mock-provider.js";
export * from "./provider.js";
export * from "./select-provider.js";

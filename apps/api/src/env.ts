import { fileURLToPath } from "node:url";

import { config as loadEnv } from "dotenv";

import { resolveTrustProxyHops } from "./lib/trust-proxy.js";

const repoRoot = new URL("../../../", import.meta.url);

// Local development reads the repo-root env files. On Render these are real
// environment variables, and missing files are ignored.
loadEnv({
  path: [fileURLToPath(new URL(".env.local", repoRoot)), fileURLToPath(new URL(".env", repoRoot))],
  quiet: true,
});

function readInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000";

/**
 * Better Auth compares the browser's Origin against this allowlist, so the
 * same site must be reachable under both loopback spellings during local
 * development. Production adds exactly the Vercel origin.
 */
function trustedOriginsFor(origin: string): string[] {
  const origins = new Set([origin]);
  try {
    const url = new URL(origin);
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
      for (const hostname of ["localhost", "127.0.0.1"]) {
        const alias = new URL(origin);
        alias.hostname = hostname;
        origins.add(alias.origin);
      }
    }
  } catch {
    // A malformed origin is reported by Better Auth itself.
  }
  return [...origins];
}

const betterAuthSecret = process.env.BETTER_AUTH_SECRET ?? "";
if (betterAuthSecret.length < 32) {
  throw new Error(
    "BETTER_AUTH_SECRET must be set to at least 32 characters (openssl rand -base64 32).",
  );
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  isProduction: process.env.NODE_ENV === "production",
  port: readInt("PORT", 4000),
  // Reverse-proxy hops trusted for X-Forwarded-For (see lib/trust-proxy.ts).
  trustProxy: resolveTrustProxyHops(process.env.TRUST_PROXY, process.env.NODE_ENV),
  webOrigin,
  trustedOrigins: trustedOriginsFor(webOrigin),
  betterAuthUrl: process.env.BETTER_AUTH_URL ?? webOrigin,
  betterAuthSecret,
  logLevel: process.env.LOG_LEVEL ?? "info",
  version: process.env.APP_VERSION ?? "0.1.0",
  rateLimitWindowMs: readInt("RATE_LIMIT_WINDOW_MS", 60_000),
  rateLimitMax: readInt("RATE_LIMIT_MAX", 60),
  authRateLimitWindowMs: readInt("AUTH_RATE_LIMIT_WINDOW_MS", 5 * 60 * 1000),
  authRateLimitMax: readInt("AUTH_RATE_LIMIT_MAX", 20),
  // The AI provider is server-only. A missing key disables the agent without
  // affecting the rest of the API (the manual configurator stays usable).
  aiProvider: (process.env.AI_PROVIDER ?? "groq").trim().toLowerCase(),
  groqApiKey: process.env.GROQ_API_KEY?.trim() || null,
  groqModel: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b",
  groqBaseUrl: process.env.GROQ_BASE_URL?.trim() || "https://api.groq.com/openai/v1",
  agentTimeoutMs: readInt("AGENT_TIMEOUT_MS", 20_000),
  agentMaxOutputTokens: readInt("AGENT_MAX_OUTPUT_TOKENS", 1024),
  agentTurnTimeoutMs: readInt("AGENT_TURN_TIMEOUT_MS", 30_000),
  agentRateLimitWindowMs: readInt("AGENT_RATE_LIMIT_WINDOW_MS", 5 * 60 * 1000),
  agentRateLimitMax: readInt("AGENT_RATE_LIMIT_MAX", 10),
  agentRateLimitIpMax: readInt("AGENT_RATE_LIMIT_IP_MAX", 20),
  // Server-only credentials for one-click demo sign-in; absent values disable
  // the demo buttons without affecting normal sign-in.
  seedDemoPassword: process.env.SEED_DEMO_PASSWORD ?? "",
  seedAdminPassword: process.env.SEED_ADMIN_PASSWORD ?? "",
} as const;

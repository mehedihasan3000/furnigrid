/**
 * How many reverse-proxy hops Express should trust when deriving `req.ip`
 * from `X-Forwarded-For`.
 *
 * - Local development: the browser calls Next, which rewrites `/api/v1/*` to
 *   the API, so there is one hop (the Next dev server).
 * - Production: the browser calls the Vercel origin, which rewrites to the
 *   Render service, so there are two hops (Vercel and Render's edge proxy).
 *   Trusting only one hop would make every visitor share the Vercel egress
 *   address, collapsing the per-IP rate-limit buckets into one.
 *
 * `TRUST_PROXY` overrides the default when a deployment's proxy chain differs;
 * invalid values fall back to the environment default instead of throwing.
 */
export const DEFAULT_DEV_TRUST_PROXY_HOPS = 1;
export const DEFAULT_PRODUCTION_TRUST_PROXY_HOPS = 2;
const MAX_TRUST_PROXY_HOPS = 10;

export function resolveTrustProxyHops(
  raw: string | undefined,
  nodeEnv: string | undefined,
): number {
  const fallback =
    nodeEnv === "production" ? DEFAULT_PRODUCTION_TRUST_PROXY_HOPS : DEFAULT_DEV_TRUST_PROXY_HOPS;
  if (raw === undefined) return fallback;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return fallback;
  const value = Number.parseInt(trimmed, 10);
  return Number.isInteger(value) && value >= 0 && value <= MAX_TRUST_PROXY_HOPS ? value : fallback;
}

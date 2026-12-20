import type { NextConfig } from "next";

/**
 * The browser only talks to the web origin. `/api/v1/*` is proxied to the
 * Express API so session cookies stay first-party and no CORS is needed.
 */
const apiOrigin = process.env.API_ORIGIN ?? "http://localhost:4000";
const isProduction = process.env.NODE_ENV === "production";

/**
 * Day 18 security headers (SRS A§12.1, Deployment A§11).
 *
 * The production policy allows only same-origin scripts/styles/fetches,
 * ImgBB images, bundled fallback SVGs, and the self-hosted next/font files.
 * Next.js inlines its hydration bootstrap and style attributes, so
 * `'unsafe-inline'` is required for script/style in the App Router; no
 * third-party script or connect origin is allowed. `'wasm-unsafe-eval'`
 * permits WebAssembly compilation only (no JavaScript eval) for the 3D
 * loader's bundled Meshopt decoder. Development additionally permits the
 * Turbopack HMR websocket and eval for hot reloading.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isProduction ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://i.ibb.co",
  "font-src 'self' data:",
  `connect-src 'self'${isProduction ? "" : " ws: wss:"}`,
  "worker-src 'self' blob:",
  "media-src 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "manifest-src 'self'",
  ...(isProduction ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  ...(isProduction
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains; preload",
        },
      ]
    : []),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ["@furnigrid/contracts"],
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiOrigin}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;

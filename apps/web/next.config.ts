import type { NextConfig } from "next";

/**
 * The browser only talks to the web origin. `/api/v1/*` is proxied to the
 * Express API so session cookies stay first-party and no CORS is needed.
 */
const apiOrigin = process.env.API_ORIGIN ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@furnigrid/contracts"],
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

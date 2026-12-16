import { config as loadEnv } from "dotenv";
import { fileURLToPath } from "node:url";
import { defineConfig } from "prisma/config";

const repoRoot = new URL("../../", import.meta.url);

loadEnv({
  path: [fileURLToPath(new URL(".env.local", repoRoot)), fileURLToPath(new URL(".env", repoRoot))],
  quiet: true,
});

/**
 * Prisma 7 reads the connection URL from this file, not from schema.prisma.
 * The placeholder keeps `prisma generate` working on a fresh clone with no
 * database configured; commands that actually connect still need a real URL.
 */
const datasourceUrl =
  process.env.DIRECT_URL ??
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/furnigrid";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: datasourceUrl,
    // Neon does not allow Prisma to create a shadow database automatically.
    // Point this at a second empty database in the same project before
    // running `prisma migrate dev` against Neon. `migrate deploy` ignores it,
    // but Prisma rejects an empty string, so normalize that to undefined.
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL || undefined,
  },
});

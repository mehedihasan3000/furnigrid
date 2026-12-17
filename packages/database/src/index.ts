import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../generated/client.js";
import { normalizePgConnectionString } from "./connection.js";

declare global {
  // Reuse one client across dev hot reloads instead of leaking pools.
  var __furnigridPrisma: PrismaClient | undefined;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function getPrisma(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured");
  }
  if (!globalThis.__furnigridPrisma) {
    globalThis.__furnigridPrisma = new PrismaClient({
      adapter: new PrismaPg({ connectionString: normalizePgConnectionString(connectionString) }),
    });
  }
  return globalThis.__furnigridPrisma;
}

export async function disconnectPrisma(): Promise<void> {
  if (globalThis.__furnigridPrisma) {
    await globalThis.__furnigridPrisma.$disconnect();
    globalThis.__furnigridPrisma = undefined;
  }
}

export type { Prisma, PrismaClient } from "../generated/client.js";
export { normalizePgConnectionString } from "./connection.js";

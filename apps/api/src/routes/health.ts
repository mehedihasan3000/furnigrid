import { Router } from "express";

import { getPrisma, isDatabaseConfigured } from "@furnigrid/database";

import { env } from "../env.js";

export const healthRouter = Router();

type DbState = "up" | "down" | "unconfigured";

async function checkDatabase(): Promise<DbState> {
  if (!isDatabaseConfigured()) return "unconfigured";

  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      getPrisma().$queryRaw`SELECT 1`,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error("database ping timed out")), 3_000);
        timer.unref();
      }),
    ]);
    return "up";
  } catch {
    return "down";
  } finally {
    if (timer) clearTimeout(timer);
  }
}

healthRouter.get("/health", async (_req, res) => {
  const startedAt = Date.now();
  const db = await checkDatabase();

  res.status(db === "up" ? 200 : 503).json({
    status: db === "up" ? "ok" : "degraded",
    db,
    version: env.version,
    uptimeSeconds: Math.round(process.uptime()),
    checkedInMs: Date.now() - startedAt,
  });
});

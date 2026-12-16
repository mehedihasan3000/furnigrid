import { randomUUID } from "node:crypto";

import { getPrisma } from "@furnigrid/database";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { customSession } from "better-auth/plugins";

import { env } from "../env.js";
import { logger } from "../lib/logger.js";
import { ensureCustomerMembership, roleForUser } from "./roles.js";

/**
 * Built lazily so the API can still boot (and report a degraded health check)
 * before a database is configured. Better Auth itself needs Prisma at
 * construction time because the adapter is bound to the client.
 */
function createAuth() {
  return betterAuth({
    appName: "FurniGrid",
    baseURL: env.betterAuthUrl,
    // Served through the Next.js proxy, so auth and business routes share one
    // first-party origin and one cookie jar.
    basePath: "/api/v1/auth",
    secret: env.betterAuthSecret,
    trustedOrigins: env.trustedOrigins,
    database: prismaAdapter(getPrisma(), { provider: "postgresql" }),
    advanced: {
      // User.id is a Postgres uuid; Better Auth's default ids are not.
      database: { generateId: () => randomUUID() },
      useSecureCookies: env.isProduction,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        secure: env.isProduction,
        path: "/",
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      // Email delivery is P1; the MVP accepts an unverified address but never
      // exposes another user's data.
      requireEmailVerification: false,
      autoSignIn: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            try {
              await ensureCustomerMembership(user.id);
            } catch (error) {
              // A missing membership still resolves to CUSTOMER, so sign-up is
              // never blocked by this bookkeeping step.
              logger.warn({ err: error, userId: user.id }, "could not attach workspace membership");
            }
          },
        },
      },
    },
    plugins: [
      // Adds the workspace role to every session response without storing a
      // duplicate role column on User.
      customSession(async ({ user, session }) => ({
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          emailVerified: user.emailVerified,
          image: user.image ?? null,
          role: await roleForUser(user.id),
        },
        session: { id: session.id, expiresAt: session.expiresAt },
      })),
    ],
  });
}

let cachedAuth: ReturnType<typeof createAuth> | undefined;

export type Auth = ReturnType<typeof createAuth>;

export function getAuth(): Auth {
  cachedAuth ??= createAuth();
  return cachedAuth;
}

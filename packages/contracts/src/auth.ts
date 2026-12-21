import { z } from "zod";

import { isoDateTimeSchema, uuidSchema } from "./common";
import { currencySchema } from "./money";

/**
 * Authorization is derived from workspace membership, not from a column on
 * User: one account can hold different roles per workspace later, and the
 * password itself is owned by Better Auth's Account table.
 */
export const appRoleSchema = z.enum(["CUSTOMER", "ADMIN"]);
export type AppRole = z.infer<typeof appRoleSchema>;

export const sessionUserSchema = z.object({
  id: uuidSchema,
  name: z.string().min(1),
  email: z.email(),
  role: appRoleSchema,
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

export const workspaceSchema = z.object({
  id: uuidSchema,
  name: z.string().min(1),
  slug: z.string().min(1),
  currency: currencySchema,
});
export type WorkspaceSummary = z.infer<typeof workspaceSchema>;

/** `GET /api/v1/me` — the profile the web app renders after sign-in. */
export const meResponseSchema = z.object({
  user: sessionUserSchema,
  workspace: workspaceSchema,
  session: z.object({ expiresAt: isoDateTimeSchema }),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

/**
 * Better Auth owns the sign-in request shape, but the web app uses the same
 * schema client-side so an empty field never reaches the API.
 */
export const signInInputSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(8, "Passwords are at least 8 characters."),
});
export type SignInInput = z.infer<typeof signInInputSchema>;

/**
 * Better Auth `sign-up/email` request shape. Public registration always
 * provisions a CUSTOMER in the demo workspace; there is no role or workspace
 * field the browser can supply.
 */
export const signUpInputSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80, "Keep your name under 80 characters."),
  email: z.email("Enter a valid email address."),
  password: z
    .string()
    .min(8, "Passwords are at least 8 characters.")
    .max(128, "Passwords are at most 128 characters."),
});
export type SignUpInput = z.infer<typeof signUpInputSchema>;

/**
 * One-click demo access. The browser only chooses which seeded account to
 * open; the API resolves its password server-side, so no demo credential is
 * ever bundled or rendered in the web app.
 */
export const demoSignInInputSchema = z.object({
  account: z.enum(["customer", "admin"]),
});
export type DemoSignInInput = z.infer<typeof demoSignInInputSchema>;

/** Admin dashboard counters used by the Day 3 role check and Day 12 screens. */
export const adminOverviewSchema = z.object({
  products: z.number().int().nonnegative(),
  publishedProducts: z.number().int().nonnegative(),
  designs: z.number().int().nonnegative(),
  quoteRequests: z.number().int().nonnegative(),
  openQuoteRequests: z.number().int().nonnegative(),
  customers: z.number().int().nonnegative(),
});
export type AdminOverview = z.infer<typeof adminOverviewSchema>;

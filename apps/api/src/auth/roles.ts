import { getPrisma } from "@furnigrid/database";
import type { AppRole } from "@furnigrid/contracts";

import { DEFAULT_WORKSPACE_SLUG } from "../lib/workspace.js";

/**
 * The demo ships one workspace. Sign-up attaches new accounts to it rather
 * than creating an empty tenant, so a fresh customer can immediately save
 * designs and request quotes.
 */
export type MembershipSummary = {
  role: AppRole;
  workspace: { id: string; name: string; slug: string; currency: string } | null;
};

export async function findMembership(userId: string): Promise<MembershipSummary | null> {
  const membership = await getPrisma().membership.findFirst({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      role: true,
      workspace: { select: { id: true, name: true, slug: true, currency: true } },
    },
  });

  if (!membership) return null;

  return {
    role: membership.role === "ADMIN" ? "ADMIN" : "CUSTOMER",
    workspace: membership.workspace,
  };
}

/** Missing membership is treated as the least privileged role, never admin. */
export async function roleForUser(userId: string): Promise<AppRole> {
  const membership = await findMembership(userId);
  return membership?.role ?? "CUSTOMER";
}

/**
 * Best effort: sign-up must not fail if the workspace has not been seeded yet.
 * A missing membership still behaves as CUSTOMER, so authorization stays safe.
 */
export async function ensureCustomerMembership(userId: string): Promise<void> {
  const prisma = getPrisma();
  const workspace = await prisma.workspace.findUnique({
    where: { slug: DEFAULT_WORKSPACE_SLUG },
    select: { id: true },
  });
  if (!workspace) return;

  await prisma.membership.upsert({
    where: { userId_workspaceId: { userId, workspaceId: workspace.id } },
    update: {},
    create: { userId, workspaceId: workspace.id, role: "CUSTOMER" },
  });
}

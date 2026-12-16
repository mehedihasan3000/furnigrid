import { getPrisma } from "@furnigrid/database";

/**
 * The MVP ships a single workspace. Public catalogue reads resolve it by slug
 * so the seed and the API agree on one source of truth.
 */
export const DEFAULT_WORKSPACE_SLUG = "furnigrid";

export async function getDefaultWorkspaceId(): Promise<string | null> {
  const workspace = await getPrisma().workspace.findUnique({
    where: { slug: DEFAULT_WORKSPACE_SLUG },
    select: { id: true },
  });
  return workspace?.id ?? null;
}

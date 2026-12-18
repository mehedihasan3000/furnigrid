import { getPrisma } from "@furnigrid/database";

/**
 * The MVP ships a single workspace. Public catalogue reads resolve it by slug
 * so the seed and the API agree on one source of truth.
 */
export const DEFAULT_WORKSPACE_SLUG = "furnigrid";

// The seeded workspace is effectively static; a short in-memory cache removes
// one database round trip from every public catalogue, validation and pricing
// request (SRS NFR-PERF-03/04). A missing workspace is never cached.
const WORKSPACE_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedWorkspace: { id: string; expiresAt: number } | null = null;

export async function getDefaultWorkspaceId(): Promise<string | null> {
  const now = Date.now();
  if (cachedWorkspace && cachedWorkspace.expiresAt > now) {
    return cachedWorkspace.id;
  }

  const workspace = await getPrisma().workspace.findUnique({
    where: { slug: DEFAULT_WORKSPACE_SLUG },
    select: { id: true },
  });
  if (!workspace) return null;

  cachedWorkspace = { id: workspace.id, expiresAt: now + WORKSPACE_CACHE_TTL_MS };
  return workspace.id;
}

/** Test/verification hook: forgets the cached workspace id. */
export function resetWorkspaceCache(): void {
  cachedWorkspace = null;
}

import type { AppRole } from "@furnigrid/contracts";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: AppRole;
};

/** Where a signed-in user belongs when they have no pending destination. */
export function dashboardFor(
  user: Pick<AuthUser, "role"> | null | undefined,
): "/admin" | "/account" {
  return user?.role === "ADMIN" ? "/admin" : "/account";
}

/**
 * Only same-origin absolute paths are accepted. Protocol-relative URLs
 * (`//host`) and backslashes (normalized to slashes by browsers) are rejected
 * so `?next=` can never become an open redirect.
 */
export function safeNextPath(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!/^\/(?!\/)[^\s\\]*$/.test(value)) return null;
  const pathname = value.split("?")[0];
  if (pathname === "/login" || pathname === "/register") return null;
  return value;
}

/**
 * Resolve where to send a user after sign-in, or when an authenticated user
 * opens /login: the originally requested route when it is safe and their role
 * can open it, otherwise their role's dashboard.
 */
export function resolveAuthDestination(
  next: string | null | undefined,
  user: Pick<AuthUser, "role"> | null | undefined,
): string {
  const target = safeNextPath(next);
  if (!target) return dashboardFor(user);

  const pathname = target.split("?")[0];
  const adminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  if (adminRoute && user?.role !== "ADMIN") return "/account";

  return target;
}

/** Login URL that remembers the protected route the visitor wanted. */
export function loginHref(pathname: string): string {
  return `/login?next=${encodeURIComponent(pathname)}`;
}

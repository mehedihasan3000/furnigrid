"use client";

import type { MeResponse } from "@furnigrid/contracts";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { apiFetch } from "@/lib/api";
import type { AuthUser } from "@/lib/auth-routes";

export type AuthStatus = "loading" | "authenticated" | "anonymous";

type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  /** Re-read GET /api/v1/me (after sign-in or sign-up) and update the UI. */
  refresh: () => Promise<AuthUser | null>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * One shared session read for the whole app: the storefront header, the
 * /account and /admin guards, and the /login redirect all consume the same
 * status instead of racing separate /me requests.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);

  const refresh = useCallback(async () => {
    const result = await apiFetch<MeResponse>("/api/v1/me");
    if (!result.ok) {
      setUser(null);
      setStatus("anonymous");
      return null;
    }

    const nextUser: AuthUser = {
      id: result.data.user.id,
      name: result.data.user.name,
      email: result.data.user.email,
      role: result.data.user.role,
    };
    setUser(nextUser);
    setStatus("authenticated");
    return nextUser;
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(() => ({ status, user, refresh }), [status, user, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}

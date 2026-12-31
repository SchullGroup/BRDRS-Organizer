import {
  useCallback,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { authService } from "@/services/auth";
import { getSession, setSession, subscribeSession } from "@/services/session";
import { AuthContext, type AuthContextValue } from "./auth-context";

export function AuthProvider({ children }: { children: ReactNode }) {
  // The API client also changes the session: it refreshes tokens, and signs
  // out when a refresh fails.
  const session = useSyncExternalStore(subscribeSession, getSession);

  const login = useCallback<AuthContextValue["login"]>(async (credentials) => {
    setSession(await authService.login(credentials));
  }, []);

  const enter = useCallback<AuthContextValue["enter"]>(async (email, code) => {
    setSession(await authService.enterCode(email, code));
  }, []);

  const logout = useCallback(() => setSession(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      isAuthenticated: !!session,
      login,
      enter,
      logout,
    }),
    [session, login, enter, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

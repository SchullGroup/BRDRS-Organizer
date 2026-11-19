import { useCallback, useMemo, useState, type ReactNode } from "react";
import { authService, type AuthUser } from "@/services/auth";
import { AuthContext, type AuthContextValue } from "./auth-context";

const STORAGE_KEY = "brdrs-organizer-session";

interface Session {
  user: AuthUser;
  token: string;
}

/** Storage can be blocked or full; the session then lasts until reload. */
function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

function writeSession(session: Session | null) {
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore: the in-memory session still works.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(readSession);

  const login = useCallback<AuthContextValue["login"]>(async (credentials) => {
    const next = await authService.login(credentials);
    writeSession(next);
    setSession(next);
  }, []);

  const logout = useCallback(() => {
    writeSession(null);
    setSession(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      isAuthenticated: !!session,
      login,
      logout,
    }),
    [session, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

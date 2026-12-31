import { createContext, useContext } from "react";
import type { AuthUser, LoginCredentials } from "@/services/auth";

export interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  /** Throws an ApiError when the details are wrong or the server fails. */
  login: (credentials: LoginCredentials) => Promise<void>;
  /** The same, with the six numbers they were emailed. */
  enter: (email: string, code: string) => Promise<void>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}

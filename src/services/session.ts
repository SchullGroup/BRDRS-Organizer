/**
 * The signed-in organizer and their tokens. It lives outside React so the API
 * client can read the token and swap in refreshed ones; AuthProvider
 * subscribes to it.
 */

export interface AuthUser {
  id: string;
  firstName: string;
  lastName: string;
  /** First and last name, or the email when the account has neither. */
  name: string;
  email: string;
  photoUrl: string | null;
  /**
   * Whether they've set the PIN that payments from their BRDRS Wallet need.
   * Missing from sessions saved before it was read.
   */
  hasTransactionPin?: boolean;
}

export interface Session {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
}

/** The user fields we use from BRDRS-BACKEND's buildNonSensitiveUser. */
export interface BackendUser {
  id: string;
  firstName: string | null;
  lastName: string | null;
  email: string;
  photoUrl: string | null;
  hasTransactionPin?: boolean;
}

/** What /auth/login and /auth/refresh-token return in `data`. */
export interface AuthResponse {
  user: BackendUser;
  accessToken: string;
  refreshToken: string;
}

export function toSession(response: AuthResponse): Session {
  const { user } = response;
  const firstName = user.firstName?.trim() ?? "";
  const lastName = user.lastName?.trim() ?? "";
  return {
    user: {
      id: user.id,
      firstName,
      lastName,
      name: `${firstName} ${lastName}`.trim() || user.email,
      email: user.email,
      photoUrl: user.photoUrl,
      hasTransactionPin: user.hasTransactionPin,
    },
    accessToken: response.accessToken,
    refreshToken: response.refreshToken,
  };
}

const STORAGE_KEY = "brdrs-organizer-session";

/** Anything else in storage, like a session from the mock sign-in, is dropped. */
function isSession(value: unknown): value is Session {
  if (!value || typeof value !== "object") return false;
  const s = value as Partial<Session>;
  return (
    typeof s.accessToken === "string" &&
    typeof s.refreshToken === "string" &&
    typeof s.user?.id === "string" &&
    typeof s.user?.email === "string"
  );
}

/** Storage can be blocked or full; the session then lasts until reload. */
function readStored(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return isSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeStored(session: Session | null) {
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore: the in-memory session still works.
  }
}

let current = readStored();
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

export const getSession = () => current;

export function setSession(session: Session | null) {
  current = session;
  writeStored(session);
  notify();
}

/** Calls `listener` whenever the session changes here or in another tab. */
export function subscribeSession(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// Signing in or out in one tab does the same in the others.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    current = readStored();
    notify();
  });
}

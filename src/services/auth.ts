/**
 * Organizer sign-in against BRDRS-BACKEND's /auth routes. Organizers use the
 * same BRDRS account as the app; there's no separate organizer role.
 */
import { ApiError, api } from "@/services/api/client";
import {
  toSession,
  type AuthResponse,
  type BackendUser,
  type Session,
} from "@/services/session";

export type { AuthUser } from "@/services/session";

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface ResetPasswordRequest {
  email: string;
  otp: string;
  newPassword: string;
  confirmPassword: string;
}

export const authService = {
  /**
   * Fails with a 401 for a wrong email or password, and for an unverified
   * email (code EMAIL_NOT_VERIFIED; the backend emails a new code).
   */
  login: async (credentials: LoginCredentials): Promise<Session> =>
    toSession(
      await api.post<AuthResponse>("/auth/login", credentials, { auth: false }),
    ),

  /**
   * Emails six numbers to sign in with. A `name` makes an account if there isn't one. It succeeds either way, so emails
   * can't be probed.
   */
  sendCode: async (to: string, name?: string) => {
    await api.post(
      "/account/sign-in/code",
      { to, ...(name && { join: { name } }) },
      { auth: false },
    );
  },

  /** Fails with CODE_WRONG, CODE_EXPIRED or CODE_LOCKED, in words for the person. */
  enterCode: async (to: string, code: string): Promise<Session> => {
    const { account, ...tokens } = await api.post<
      Omit<AuthResponse, "user"> & {
        account: BackendUser & { hasPin?: boolean };
      }
    >("/account/sign-in", { to, code }, { auth: false });
    return toSession({
      ...tokens,
      user: { ...account, hasTransactionPin: account.hasPin },
    });
  },

  /** Succeeds whether or not the account exists, so emails can't be probed. */
  requestPasswordReset: async ({ email }: { email: string }) => {
    await api.post("/auth/forgot-password", { email }, { auth: false });
  },

  resetPasswordWithOtp: async (data: ResetPasswordRequest) => {
    await api.post("/auth/reset-password", data, { auth: false });
  },

  verifyEmail: async (data: { email: string; otp: string }) => {
    await api.post("/auth/verify-email", data, { auth: false });
  },

  resendVerificationCode: async (email: string) => {
    await api.post(
      "/auth/resend-otp",
      { email, type: "EMAIL_VERIFICATION" },
      { auth: false },
    );
  },
};

/**
 * Login refuses an unverified email with a 401, like a wrong password, but
 * says which with its code. It also emails a new verification code.
 */
export const isUnverifiedEmailError = (error: unknown) =>
  error instanceof ApiError &&
  error.status === 401 &&
  error.code === "EMAIL_NOT_VERIFIED";

/**
 * Organizer sign-in against BRDRS-BACKEND's /auth routes. Organizers use the
 * same BRDRS account as the app; there's no separate organizer role.
 */
import { ApiError, api } from "@/services/api/client";
import { toSession, type AuthResponse, type Session } from "@/services/session";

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
   * email (the backend emails a new code and says so in the message).
   */
  login: async (credentials: LoginCredentials): Promise<Session> =>
    toSession(
      await api.post<AuthResponse>("/auth/login", credentials, { auth: false }),
    ),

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
 * Login refuses unverified accounts with a 401 and emails them a new code.
 * The backend sends no error code for this, so the message is all there is
 * to tell it apart from a wrong password.
 */
export const isUnverifiedEmailError = (error: unknown) =>
  error instanceof ApiError &&
  error.status === 401 &&
  /verify your email/i.test(error.message);

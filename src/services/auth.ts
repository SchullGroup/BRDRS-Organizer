/**
 * Sign-in for organizers, mocked until the organizer API is wired up. It has
 * the same calls as borders-admin's authService (POST /auth/login,
 * /auth/forgot-password and /auth/reset-password), so swapping in the real
 * requests only changes this file.
 *
 * Sample account: tolu.a@mail.com / organizer123. Reset codes are 123456.
 */
import { CURRENT_USER } from "@/data/mockTrips";

export interface AuthUser {
  name: string;
  email: string;
  title: string;
}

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

/** A failed request, with a message that can be shown as is. */
export class AuthError extends Error {}

const MOCK_OTP = "123456";

/** Email → password. Resets change it until the page reloads. */
const passwords = new Map([[CURRENT_USER.email, "organizer123"]]);

const wait = () => new Promise((resolve) => setTimeout(resolve, 600));
const normalize = (email: string) => email.trim().toLowerCase();

export const authService = {
  login: async ({ email, password }: LoginCredentials) => {
    await wait();
    if (passwords.get(normalize(email)) !== password) {
      throw new AuthError("That email and password don't match. Try again.");
    }
    const user: AuthUser = {
      name: CURRENT_USER.name,
      email: CURRENT_USER.email,
      title: CURRENT_USER.title,
    };
    return { user, token: `mock_${Date.now()}` };
  },

  requestPasswordReset: async ({ email }: { email: string }) => {
    await wait();
    // Same answer whether or not the account exists, so emails can't be probed.
    return {
      message: `If ${email.trim()} has an account, we've sent it a 6-digit code.`,
    };
  },

  resetPasswordWithOtp: async (data: ResetPasswordRequest) => {
    await wait();
    const email = normalize(data.email);
    if (!passwords.has(email) || data.otp !== MOCK_OTP) {
      throw new AuthError(
        "That code isn't right or has expired. Check the email, or ask for a new code.",
      );
    }
    passwords.set(email, data.newPassword);
    return { message: "Password changed. Sign in with your new password." };
  },
};

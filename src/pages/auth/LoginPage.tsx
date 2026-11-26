import { useState, type FormEvent } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import type { AuthLocationState } from "@/components/auth/ProtectedRoute";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { useZodForm } from "@/hooks/useZodForm";
import { loginSchema } from "@/lib/schemas/auth";
import { errorMessage } from "@/services/api/client";
import { isUnverifiedEmailError } from "@/services/auth";
import { useAuth } from "@/stores/auth-context";
import { AuthCard, PasswordInput } from "./AuthCard";
import type { VerifyLocationState } from "./VerifyEmailPage";

export const LoginPage = () => {
  const { login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as AuthLocationState | null;
  const notice = state?.notice;
  const { values, errors, setValue, validate } = useZodForm({
    email: state?.email ?? "",
    password: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [failure, setFailure] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const data = validate(loginSchema);
    if (!data) return;
    setFailure("");
    setIsLoading(true);
    try {
      // Once signed in, GuestRoute sends them on to where they were going.
      await login(data);
    } catch (error) {
      if (isUnverifiedEmailError(error)) {
        const next: VerifyLocationState = {
          message: `Verify your email to sign in. We've sent a new 6-digit code to ${data.email}.`,
          from: state?.from,
        };
        navigate(`/verify-email?email=${encodeURIComponent(data.email)}`, {
          state: next,
        });
        return;
      }
      setFailure(
        errorMessage(error, "We couldn't sign you in. Try again in a moment."),
      );
      setIsLoading(false);
    }
  };

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Please enter your details to sign in"
    >
      <form className="mt-8 space-y-6" noValidate onSubmit={handleSubmit}>
        {notice && !failure && (
          <p
            role="status"
            className="rounded-lg bg-green-50 px-3.5 py-2.5 text-sm text-green-800"
          >
            {notice}
          </p>
        )}
        <FormAlert message={failure} />
        <div className="space-y-4">
          <Input
            id="email"
            data-field="email"
            label="Email Address"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={values.email}
            onChange={(e) => setValue("email", e.target.value)}
            error={errors.email}
            required
          />
          <PasswordInput
            id="password"
            data-field="password"
            label="Password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={values.password}
            onChange={(e) => setValue("password", e.target.value)}
            error={errors.password}
            required
          />
        </div>

        <div className="flex items-center justify-end">
          <NavLink
            to="/forgot-password"
            className="text-xs font-medium text-blue-600 hover:text-blue-500"
          >
            Forgot your password?
          </NavLink>
        </div>

        <Button type="submit" className="w-full" isLoading={isLoading}>
          Sign in
        </Button>
      </form>
    </AuthCard>
  );
};

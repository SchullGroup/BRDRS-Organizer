import { useState, type FormEvent } from "react";
import { Lock, Mail, Users } from "lucide-react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import type { AuthLocationState } from "@/components/auth/ProtectedRoute";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { useZodForm } from "@/hooks/useZodForm";
import { loginSchema } from "@/lib/schemas/auth";
import { errorMessage } from "@/services/api/client";
import { isUnverifiedEmailError } from "@/services/auth";
import { useAuth } from "@/stores/auth-context";
import { PasswordInput } from "./AuthCard";
import { AuthHeading, BackLink, PartnerAuthLayout } from "./PartnerAuthLayout";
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
    <PartnerAuthLayout>
      <BackLink to="/choose-account" state={state}>
        Change account type
      </BackLink>
      <Badge tone="violet" className="mt-8 w-fit gap-1.5 px-3 py-1 text-sm">
        <Users aria-hidden className="size-4" />
        Signing in as Group Trip Admin
      </Badge>
      <AuthHeading
        className="mt-3"
        title="Sign in to your account"
        subtitle="Manage your group trips, members, rooms and wallets."
      />

      <form className="mt-8 space-y-5" noValidate onSubmit={handleSubmit}>
        {notice && !failure && (
          <p
            role="status"
            className="rounded-lg bg-green-50 px-3.5 py-2.5 text-sm text-green-800"
          >
            {notice}
          </p>
        )}
        <FormAlert message={failure} />
        <Input
          id="email"
          data-field="email"
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          icon={<Mail />}
          className="h-12"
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
          icon={<Lock />}
          className="h-12"
          value={values.password}
          onChange={(e) => setValue("password", e.target.value)}
          error={errors.password}
          required
        />

        <div className="flex justify-end">
          <NavLink
            to="/forgot-password"
            className="rounded text-sm font-semibold text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            Forgot password?
          </NavLink>
        </div>

        <Button
          type="submit"
          className="h-12 w-full text-base"
          isLoading={isLoading}
        >
          Sign in
        </Button>
      </form>
    </PartnerAuthLayout>
  );
};

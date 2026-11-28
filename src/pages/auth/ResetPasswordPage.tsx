import { useState, type FormEvent } from "react";
import { KeyRound, Lock, Mail } from "lucide-react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import type { AuthLocationState } from "@/components/auth/ProtectedRoute";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { useZodForm } from "@/hooks/useZodForm";
import { MIN_PASSWORD, resetPasswordSchema } from "@/lib/schemas/auth";
import { errorMessage } from "@/services/api/client";
import { authService } from "@/services/auth";
import { PasswordInput } from "./AuthCard";
import { AuthHeading, BackLink, PartnerAuthLayout } from "./PartnerAuthLayout";
import type { ResetLocationState } from "./ForgotPasswordPage";

export const ResetPasswordPage = () => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const sent = (location.state as ResetLocationState | null)?.message;
  const navigate = useNavigate();
  const { values, errors, setValue, validate } = useZodForm({
    email: searchParams.get("email") ?? "",
    otp: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [failure, setFailure] = useState("");

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const data = validate(resetPasswordSchema);
    if (!data) return;
    setFailure("");
    setIsSubmitting(true);
    try {
      await authService.resetPasswordWithOtp(data);
      const state: AuthLocationState = {
        notice: "Password changed. Sign in with your new password.",
      };
      navigate("/login", { replace: true, state });
    } catch (error) {
      setFailure(
        errorMessage(
          error,
          "We couldn't reset your password. Try again in a moment.",
        ),
      );
      setIsSubmitting(false);
    }
  };

  return (
    <PartnerAuthLayout>
      <BackLink to="/login">Back to sign in</BackLink>
      <AuthHeading
        className="mt-8"
        title="Reset your password"
        subtitle="Enter the code we emailed you and choose a new password."
      />
      <form className="mt-8 space-y-5" noValidate onSubmit={onSubmit}>
        {sent && !failure && (
          <p
            role="status"
            className="rounded-lg bg-blue-50 px-3.5 py-2.5 text-sm text-blue-800"
          >
            {sent}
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
        <Input
          id="otp"
          data-field="otp"
          label="Code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="6-digit code"
          icon={<KeyRound />}
          className="h-12"
          value={values.otp}
          onChange={(e) => setValue("otp", e.target.value.replace(/\D/g, ""))}
          error={errors.otp}
          required
        />
        <PasswordInput
          id="newPassword"
          data-field="newPassword"
          label="New password"
          autoComplete="new-password"
          placeholder={`At least ${MIN_PASSWORD} characters`}
          icon={<Lock />}
          className="h-12"
          value={values.newPassword}
          onChange={(e) => setValue("newPassword", e.target.value)}
          error={errors.newPassword}
          required
        />
        <PasswordInput
          id="confirmPassword"
          data-field="confirmPassword"
          label="Confirm new password"
          autoComplete="new-password"
          placeholder="Type it again"
          icon={<Lock />}
          className="h-12"
          value={values.confirmPassword}
          onChange={(e) => setValue("confirmPassword", e.target.value)}
          error={errors.confirmPassword}
          required
        />
        <Button
          type="submit"
          className="h-12 w-full text-base"
          isLoading={isSubmitting}
        >
          Reset password
        </Button>
      </form>
    </PartnerAuthLayout>
  );
};

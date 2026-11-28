import { useState, type FormEvent } from "react";
import { KeyRound, Mail } from "lucide-react";
import {
  useLocation,
  useNavigate,
  useSearchParams,
  type Location,
} from "react-router-dom";
import type { AuthLocationState } from "@/components/auth/ProtectedRoute";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { useZodForm } from "@/hooks/useZodForm";
import { verifyEmailSchema } from "@/lib/schemas/auth";
import { errorMessage } from "@/services/api/client";
import { authService } from "@/services/auth";
import { AuthHeading, BackLink, PartnerAuthLayout } from "./PartnerAuthLayout";

export interface VerifyLocationState {
  /** Shown above the form, like "We've sent a code to …". */
  message?: string;
  /** Where they were going before login, kept for after they sign in. */
  from?: Location;
}

/**
 * For accounts that signed up in the BRDRS app but never verified their
 * email. Login sends them here after the backend emails them a new code.
 */
export const VerifyEmailPage = () => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const state = location.state as VerifyLocationState | null;
  const navigate = useNavigate();
  const { values, errors, setValue, validate } = useZodForm({
    email: searchParams.get("email") ?? "",
    otp: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [status, setStatus] = useState(state?.message ?? "");
  const [failure, setFailure] = useState("");

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const data = validate(verifyEmailSchema);
    if (!data) return;
    setFailure("");
    setIsSubmitting(true);
    try {
      await authService.verifyEmail(data);
      const next: AuthLocationState = {
        notice: "Email verified. Sign in to continue.",
        email: data.email,
        from: state?.from,
      };
      navigate("/login", { replace: true, state: next });
    } catch (error) {
      setFailure(
        errorMessage(
          error,
          "We couldn't verify your email. Try again in a moment.",
        ),
      );
      setIsSubmitting(false);
    }
  };

  const resend = async () => {
    // Only the email is needed to send a code; the code field can be empty.
    const data = validate(verifyEmailSchema.pick({ email: true }));
    if (!data) return;
    setFailure("");
    setStatus("");
    setIsResending(true);
    try {
      await authService.resendVerificationCode(data.email);
      setStatus(`We've sent a new 6-digit code to ${data.email}.`);
    } catch (error) {
      setFailure(
        errorMessage(
          error,
          "We couldn't send a new code. Try again in a moment.",
        ),
      );
    } finally {
      setIsResending(false);
    }
  };

  return (
    <PartnerAuthLayout>
      <BackLink to="/login">Back to sign in</BackLink>
      <AuthHeading
        className="mt-8"
        title="Verify your email"
        subtitle="Enter the code we emailed you to finish setting up your account."
      />
      <form className="mt-8 space-y-5" noValidate onSubmit={onSubmit}>
        {status && !failure && (
          <p
            role="status"
            className="rounded-lg bg-blue-50 px-3.5 py-2.5 text-sm text-blue-800"
          >
            {status}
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
        <div className="space-y-3">
          <Button
            type="submit"
            className="h-12 w-full text-base"
            isLoading={isSubmitting}
          >
            Verify email
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-12 w-full text-base"
            isLoading={isResending}
            onClick={resend}
          >
            Send a new code
          </Button>
        </div>
      </form>
    </PartnerAuthLayout>
  );
};

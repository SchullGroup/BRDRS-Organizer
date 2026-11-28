import { useState, type FormEvent } from "react";
import { Mail } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { useZodForm } from "@/hooks/useZodForm";
import { forgotPasswordSchema } from "@/lib/schemas/auth";
import { errorMessage } from "@/services/api/client";
import { authService } from "@/services/auth";
import { AuthHeading, BackLink, PartnerAuthLayout } from "./PartnerAuthLayout";

export interface ResetLocationState {
  /** What the forgot-password request said, shown above the reset form. */
  message?: string;
}

export const ForgotPasswordPage = () => {
  const navigate = useNavigate();
  const { values, errors, setValue, validate } = useZodForm({ email: "" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [failure, setFailure] = useState("");

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const data = validate(forgotPasswordSchema);
    if (!data) return;
    setFailure("");
    setIsSubmitting(true);
    try {
      await authService.requestPasswordReset(data);
      const state: ResetLocationState = {
        message: `If ${data.email} has an account, we've sent it a 6-digit code.`,
      };
      navigate(`/reset-password?email=${encodeURIComponent(data.email)}`, {
        state,
      });
    } catch (error) {
      setFailure(
        errorMessage(
          error,
          "We couldn't send the code. Try again in a moment.",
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
        title="Forgot your password?"
        subtitle="Enter your email and we'll send you a code to reset it."
      />
      <form className="mt-8 space-y-5" noValidate onSubmit={onSubmit}>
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
        <Button
          type="submit"
          className="h-12 w-full text-base"
          isLoading={isSubmitting}
        >
          Send code
        </Button>
      </form>
    </PartnerAuthLayout>
  );
};

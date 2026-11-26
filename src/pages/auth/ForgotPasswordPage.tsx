import { useState, type FormEvent } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { useZodForm } from "@/hooks/useZodForm";
import { forgotPasswordSchema } from "@/lib/schemas/auth";
import { errorMessage } from "@/services/api/client";
import { authService } from "@/services/auth";
import { AuthCard } from "./AuthCard";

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
    <AuthCard
      title="Forgot password"
      subtitle="Enter your email and we'll send you a code to reset it"
      footer={
        <>
          Back to{" "}
          <NavLink
            to="/login"
            className="font-medium text-blue-600 hover:text-blue-500"
          >
            Login
          </NavLink>
        </>
      }
    >
      <form className="mt-8 space-y-6" noValidate onSubmit={onSubmit}>
        <FormAlert message={failure} />
        <div className="grid grid-cols-1 gap-4">
          <Input
            id="email"
            data-field="email"
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={values.email}
            onChange={(e) => setValue("email", e.target.value)}
            error={errors.email}
            required
          />
          <Button type="submit" className="w-full" isLoading={isSubmitting}>
            Submit
          </Button>
        </div>
      </form>
    </AuthCard>
  );
};

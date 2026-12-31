import { useState, type FormEvent } from "react";
import { Lock, Mail } from "lucide-react";
import {
  Link,
  NavLink,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import type { AuthLocationState } from "@/components/auth/ProtectedRoute";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { LIVE } from "@/config/env";
import { useZodForm } from "@/hooks/useZodForm";
import { loginSchema } from "@/lib/schemas/auth";
import { errorMessage } from "@/services/api/client";
import { isUnverifiedEmailError } from "@/services/auth";
import { useAuth } from "@/stores/auth-context";
import { LinkButton, PasswordInput } from "./AuthCard";
import { CodeSignIn } from "./CodeSignIn";
import { AuthHeading, PartnerAuthLayout } from "./PartnerAuthLayout";
import type { VerifyLocationState } from "./VerifyEmailPage";

export const LoginPage = () => {
  const { login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const state = location.state as AuthLocationState | null;
  // Someone signed out while working on an event comes back to it.
  const isEvents =
    params.get("as") === "events" ||
    Boolean(state?.from?.pathname.startsWith("/events"));
  const notice = state?.notice;
  const { values, errors, setValue, validate } = useZodForm({
    email: state?.email ?? "",
    password: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [failure, setFailure] = useState("");
  // Someone who has just changed their password means to type it.
  const [byCode, setByCode] = useState(LIVE && !notice);
  const subtitle = isEvents
    ? "Sign in to run your events."
    : "Sign in to run your group trips.";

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
          message: `Verify your email to sign in. We’ve sent a new 6-digit code to ${data.email}.`,
          from: state?.from,
        };
        navigate(`/verify-email?email=${encodeURIComponent(data.email)}`, {
          state: next,
        });
        return;
      }
      setFailure(
        errorMessage(error, "We couldn’t sign you in. Try again in a moment."),
      );
      setIsLoading(false);
    }
  };

  const elsewhere = (
    <p className="mt-6 text-center text-[15px] text-(--soft)">
      Not {isEvents ? "events" : "group trips"}?{" "}
      <Link
        to="/choose-account"
        state={state}
        viewTransition
        className="rounded font-semibold text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        Sign in to something else
      </Link>
    </p>
  );
  if (byCode)
    return (
      <PartnerAuthLayout>
        <CodeSignIn
          subtitle={subtitle}
          email={values.email}
          onPassword={() => setByCode(false)}
        />
        {elsewhere}
      </PartnerAuthLayout>
    );

  return (
    <PartnerAuthLayout
      mood={failure ? "oops" : isLoading ? "loading" : undefined}
    >
      <AuthHeading title="Good to see you" subtitle={subtitle} />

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
      {LIVE && (
        <p className="mt-6 text-center text-[15px]">
          <LinkButton onClick={() => setByCode(true)}>
            Email me a code instead
          </LinkButton>
        </p>
      )}
      {elsewhere}
    </PartnerAuthLayout>
  );
};

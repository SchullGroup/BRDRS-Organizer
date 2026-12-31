import { useState, type FormEvent } from "react";
import { KeyRound, Mail, User } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import { askCodeSchema, codeSchema, joinSchema } from "@/lib/schemas/auth";
import { authService } from "@/services/auth";
import { useAuth } from "@/stores/auth-context";
import { LinkButton } from "./AuthCard";
import { AuthHeading } from "./PartnerAuthLayout";

/** Signing in with six numbers from an email, the way the website and app do it. New accounts have no password. */
export const CodeSignIn = ({
  subtitle,
  email = "",
  onPassword,
}: {
  subtitle: string;
  email?: string;
  onPassword: () => void;
}) => {
  const { enter } = useAuth();
  const [step, setStep] = useState<"ask" | "code">("ask");
  const [isNew, setIsNew] = useState(false);
  const [again, setAgain] = useState(false);
  const { pending, error, run } = useAction();
  const { values, errors, setValue, validate } = useZodForm({
    email,
    name: "",
    code: "",
  });

  const send = async () => {
    const data = validate(isNew ? joinSchema : askCodeSchema);
    if (!data) return false;
    return run(
      () =>
        authService.sendCode(
          data.email,
          isNew ? values.name.trim() : undefined,
        ),
      "We couldn’t send a code. Try again in a moment.",
    );
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (step === "ask") {
      if (await send()) setStep("code");
      return;
    }
    const data = validate(codeSchema);
    if (!data) return;
    // Once signed in, GuestRoute sends them on to where they were going.
    await run(
      () => enter(values.email.trim(), data.code),
      "We couldn’t sign you in. Try again in a moment.",
    );
  };

  if (step === "code")
    return (
      <>
        <AuthHeading
          title="Check your email"
          subtitle={
            isNew
              ? `We’ve sent six numbers to ${values.email.trim()}.`
              : `If ${values.email.trim()} has a BRDRS account, six numbers are on their way.`
          }
        />
        <form className="mt-8 space-y-5" noValidate onSubmit={submit}>
          {again && !error && (
            <p role="status" className="text-[15px] text-(--soft)">
              We’ve sent new numbers. The old ones no longer work.
            </p>
          )}
          <FormAlert message={error} />
          <Input
            id="code"
            data-field="code"
            label="Six numbers"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            icon={<KeyRound />}
            className="h-12"
            value={values.code}
            onChange={(e) =>
              setValue("code", e.target.value.replace(/\D/g, ""))
            }
            error={errors.code}
            autoFocus
            required
          />
          <Button
            type="submit"
            className="h-12 w-full text-base"
            isLoading={pending}
          >
            Sign in
          </Button>
        </form>
        <div className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-[15px]">
          <LinkButton onClick={async () => setAgain(await send())}>
            Send new numbers
          </LinkButton>
          <LinkButton
            onClick={() => {
              setValue("code", "");
              setAgain(false);
              setStep("ask");
            }}
          >
            Use another email
          </LinkButton>
        </div>
      </>
    );

  return (
    <>
      <AuthHeading
        title={isNew ? "Welcome to BRDRS" : "Good to see you"}
        subtitle={isNew ? "Make an account to get started." : subtitle}
      />
      <form className="mt-8 space-y-5" noValidate onSubmit={submit}>
        <FormAlert message={error} />
        {isNew && (
          <Input
            id="name"
            data-field="name"
            label="Your name"
            autoComplete="name"
            icon={<User />}
            className="h-12"
            value={values.name}
            onChange={(e) => setValue("name", e.target.value)}
            error={errors.name}
            required
          />
        )}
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
          isLoading={pending}
        >
          Email me a code
        </Button>
      </form>
      <div className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-[15px]">
        <LinkButton onClick={() => setIsNew(!isNew)}>
          {isNew ? "I have an account" : "I’m new to BRDRS"}
        </LinkButton>
        <LinkButton onClick={onPassword}>Use a password</LinkButton>
      </div>
    </>
  );
};

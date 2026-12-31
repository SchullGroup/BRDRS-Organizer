import { useState, type ReactNode } from "react";
import { Eye, EyeClosed } from "lucide-react";
import { Input, type InputProps } from "@/components/ui/Input";
import { SignInFrame } from "@/kit/SignIn";

/** A titled page in the sign-in frame, for invitations. */
export const AuthCard = ({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) => (
  <SignInFrame door="trips">
    <h1>{title}</h1>
    <p className="mt-3 text-[17px] text-(--soft)">{subtitle}</p>
    <div className="mt-8 space-y-6">{children}</div>
    {footer && (
      <p className="mt-6 text-center text-[15px] text-slate-500">{footer}</p>
    )}
  </SignInFrame>
);

/** A password input with a button to show or hide what's typed. */
export const PasswordInput = (props: Omit<InputProps, "type">) => {
  const [shown, setShown] = useState(false);
  return (
    <Input
      {...props}
      type={shown ? "text" : "password"}
      trailing={
        <button
          type="button"
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
          onClick={() => setShown((v) => !v)}
          className="cursor-pointer rounded p-0.5 text-slate-500 hover:text-slate-800 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {shown ? (
            <Eye className="size-5" />
          ) : (
            <EyeClosed className="size-5" />
          )}
        </button>
      }
    />
  );
};

/** A step that looks like a link but stays on the page. */
export const LinkButton = ({
  onClick,
  children,
}: {
  onClick: () => void;
  children: ReactNode;
}) => (
  <button
    type="button"
    onClick={onClick}
    className="cursor-pointer rounded font-semibold text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
  >
    {children}
  </button>
);

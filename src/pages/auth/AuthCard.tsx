import { useState, type ReactNode } from "react";
import { Eye, EyeClosed } from "lucide-react";
import { Input, type InputProps } from "@/components/ui/Input";

/** The centered card the login and password pages share. */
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
  <main className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-10">
    <div className="w-full max-w-md space-y-8 rounded-2xl border border-slate-100 bg-white p-6 shadow-lg sm:p-10">
      <div className="text-center">
        <div
          aria-hidden
          className="mx-auto flex size-20 items-center justify-center rounded-full bg-blue-600 text-xl font-bold italic text-white"
        >
          BRDRS
        </div>
        <h1 className="mt-6 text-3xl font-extrabold tracking-tight text-slate-900">
          {title}
        </h1>
        <p className="mt-2 text-sm text-slate-500">{subtitle}</p>
      </div>
      {children}
      {footer && <p className="text-center text-xs text-slate-500">{footer}</p>}
    </div>
  </main>
);

/** A password input with a button to show or hide what's typed. */
export const PasswordInput = (props: Omit<InputProps, "type">) => {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={shown ? "text" : "password"} className="pr-10" />
      <button
        type="button"
        aria-label={shown ? "Hide password" : "Show password"}
        aria-pressed={shown}
        onClick={() => setShown((v) => !v)}
        className="absolute right-2 top-8.5 cursor-pointer rounded p-0.5 text-slate-500 hover:text-slate-800 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        {shown ? <Eye className="size-5" /> : <EyeClosed className="size-5" />}
      </button>
    </div>
  );
};

/** A request failure, read out as soon as it appears. */
export const FormAlert = ({ message }: { message: string }) =>
  message ? (
    <p
      role="alert"
      className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
    >
      {message}
    </p>
  ) : null;

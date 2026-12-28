import React from "react";
import { cn } from "../../lib/utils";
import "../portal.css";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: string;
  label?: string;
  /** Inside the field before the text, like a mail icon. */
  icon?: React.ReactNode;
  /** Inside the field after the text, like a show-password button. */
  trailing?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    { className, type = "text", error, label, icon, trailing, id, ...props },
    ref,
  ) => {
    const inputId = id ?? props.name;
    const errorId = error && inputId ? `${inputId}-error` : undefined;

    return (
      <div className="flex w-full flex-col gap-2 text-left">
        {label && (
          <label htmlFor={inputId} className="o-label">
            {label}
          </label>
        )}
        <div className="relative">
          {icon && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-(--faint) [&_svg]:size-5"
            >
              {icon}
            </span>
          )}
          <input
            id={inputId}
            type={type}
            className={cn(
              "o-input",
              icon && "pl-12",
              trailing && "pr-12",
              className,
            )}
            ref={ref}
            aria-invalid={error ? true : undefined}
            aria-describedby={errorId}
            {...props}
          />
          {trailing && (
            <div className="absolute inset-y-0 right-3 flex items-center">
              {trailing}
            </div>
          )}
        </div>
        {error && (
          <p id={errorId} className="o-err">
            {error}
          </p>
        )}
      </div>
    );
  },
);

Input.displayName = "Input";

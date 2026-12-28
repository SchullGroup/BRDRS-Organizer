import React from "react";
import { cn } from "../../lib/utils";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    "primary" | "secondary" | "outline" | "ghost" | "link" | "destructive";
  size?: "sm" | "md" | "lg" | "icon";
  isLoading?: boolean;
}

const variants = {
  primary: "k-btn fill",
  secondary: "k-btn soft",
  outline: "k-btn soft",
  ghost: "k-btn ghost",
  link: "k-link cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
  destructive: "k-btn danger",
};

const sizes = {
  sm: "sm",
  md: "",
  lg: "min-h-13 px-7 text-base",
  icon: "size-11.5 p-0",
};

/** The kit's button, with the props the older pages already use. */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      isLoading,
      disabled,
      ...props
    },
    ref,
  ) => (
    <button
      ref={ref}
      className={cn(
        variants[variant],
        variant !== "link" && sizes[size],
        className,
      )}
      aria-busy={isLoading || undefined}
      disabled={isLoading || disabled}
      {...props}
    />
  ),
);

Button.displayName = "Button";

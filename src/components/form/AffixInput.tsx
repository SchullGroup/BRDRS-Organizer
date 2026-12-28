import type { InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { inputClass } from "./Field";

interface AffixInputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "onChange" | "prefix" | "value"
> {
  "data-field"?: string;
  prefix?: string;
  suffix?: string;
  value: string;
  onChange: (value: string) => void;
}

/** A text input with fixed text before or after, like ₦ or "people". */
export const AffixInput = ({
  prefix,
  suffix,
  onChange,
  className,
  ...props
}: AffixInputProps) => (
  <div className="relative">
    {prefix && (
      <span
        aria-hidden
        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-semibold text-(--soft)"
      >
        {prefix}
      </span>
    )}
    <input
      {...props}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        inputClass,
        prefix && "pl-8.5",
        suffix && "pr-20",
        className,
      )}
    />
    {suffix && (
      <span
        aria-hidden
        className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[15px] text-(--soft)"
      >
        {suffix}
      </span>
    )}
  </div>
);

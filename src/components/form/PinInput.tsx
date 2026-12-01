import type { InputHTMLAttributes } from "react";
import { onlyDigits } from "@/lib/format";
import { cn } from "@/lib/utils";
import { inputClass } from "./Field";

interface PinInputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "onChange" | "value" | "type"
> {
  "data-field"?: string;
  value: string;
  onChange: (value: string) => void;
}

/**
 * The transaction PIN that payments from a BRDRS Wallet need: 4 to 6
 * digits, hidden as they're typed, and never saved by the browser.
 */
export const PinInput = ({ onChange, className, ...props }: PinInputProps) => (
  <input
    {...props}
    type="password"
    inputMode="numeric"
    autoComplete="off"
    maxLength={6}
    placeholder="••••"
    onChange={(e) => onChange(onlyDigits(e.target.value).slice(0, 6))}
    className={cn(inputClass, "tracking-[0.3em] tabular-nums", className)}
  />
);

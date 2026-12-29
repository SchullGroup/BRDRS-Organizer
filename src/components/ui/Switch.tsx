import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

interface SwitchProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "onChange"
> {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

export const Switch = ({
  checked,
  onCheckedChange,
  className,
  ...props
}: SwitchProps) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onCheckedChange(!checked)}
    className={cn(
      "tap shrink-0 cursor-pointer rounded-full focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-(--ink) disabled:cursor-not-allowed disabled:opacity-45",
      className,
    )}
    {...props}
  >
    <span className="k-sw block">
      <i />
    </span>
  </button>
);

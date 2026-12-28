import { useId } from "react";
import { Switch } from "@/components/ui/Switch";
import { cn } from "@/lib/utils";

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

/** A setting's name and explanation, with its switch at the end. */
export const ToggleRow = ({
  label,
  description,
  checked,
  onChange,
  disabled,
  className,
}: ToggleRowProps) => {
  const id = useId();
  return (
    <div className={cn("flex items-center justify-between gap-5", className)}>
      <div className="min-w-0">
        <p id={`${id}-label`} className="font-semibold leading-snug">
          {label}
        </p>
        <p id={`${id}-desc`} className="o-hint mt-0.5">
          {description}
        </p>
      </div>
      <Switch
        checked={checked}
        disabled={disabled}
        onCheckedChange={(next) => onChange?.(next)}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-desc`}
      />
    </div>
  );
};

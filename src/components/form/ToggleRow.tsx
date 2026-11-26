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
    <div className={cn("flex items-center justify-between gap-4", className)}>
      <div className="min-w-0">
        <p id={`${id}-label`} className="text-[15px] text-slate-900">
          {label}
        </p>
        <p id={`${id}-desc`} className="text-xs text-slate-500">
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

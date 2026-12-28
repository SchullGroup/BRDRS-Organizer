import { cn } from "@/lib/utils";

interface SegmentedTabsProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** A row of filter buttons; one is always selected. */
export function SegmentedTabs<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: SegmentedTabsProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("k-bar gap-2", className)}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="k-pill"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

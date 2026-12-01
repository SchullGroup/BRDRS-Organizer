import { cn } from "@/lib/utils";

interface RadioOptionProps {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

/** A radio button with a label and a line of explanation under it. */
export const RadioOption = ({
  name,
  value,
  checked,
  onChange,
  label,
  description,
  disabled,
}: RadioOptionProps) => (
  <label
    className={cn(
      "flex cursor-pointer items-start gap-3",
      disabled && "cursor-not-allowed opacity-50",
    )}
  >
    <input
      type="radio"
      name={name}
      value={value}
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      className="peer sr-only"
    />
    <span
      aria-hidden
      className={cn(
        "mt-0.5 size-5 shrink-0 rounded-full border bg-white transition-[border] peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 peer-focus-visible:ring-offset-2",
        checked ? "border-[6px] border-blue-500" : "border-slate-300",
      )}
    />
    <span className="min-w-0">
      <span className="block text-[15px] text-slate-900">{label}</span>
      {description && (
        <span className="block text-xs text-slate-500">{description}</span>
      )}
    </span>
  </label>
);

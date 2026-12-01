import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const inputClass =
  "h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-[15px] text-slate-900 placeholder:text-slate-400 transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 aria-invalid:border-red-500 aria-invalid:focus-visible:ring-red-500";

export interface ControlProps {
  id: string;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
}

interface FieldProps {
  label: string;
  hint?: ReactNode;
  error?: string;
  className?: string;
  /** Use a fieldset and legend, for a group of buttons or checkboxes. */
  group?: boolean;
  children: (control: ControlProps) => ReactNode;
}

/** A label, the control, then its hint or error. */
export const Field = ({
  label,
  hint,
  error,
  className,
  group,
  children,
}: FieldProps) => {
  const id = useId();
  const messageId = `${id}-message`;
  const control: ControlProps = {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error || hint ? messageId : undefined,
  };
  const message = (error || hint) && (
    <p
      id={messageId}
      className={cn("text-xs", error ? "text-red-600" : "text-slate-500")}
    >
      {error ?? hint}
    </p>
  );

  if (group) {
    return (
      <fieldset
        aria-describedby={control["aria-describedby"]}
        className={cn("flex min-w-0 flex-col gap-1.5", className)}
      >
        <legend className="mb-1.5 text-sm text-slate-700">{label}</legend>
        {children(control)}
        {message}
      </fieldset>
    );
  }

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm text-slate-700">
        {label}
      </label>
      {children(control)}
      {message}
    </div>
  );
};

interface ChipProps {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
  title?: string;
  "data-field"?: string;
}

/** A toggle button styled as a pill, for picking from a short list. */
export const Chip = ({ selected, children, ...props }: ChipProps) => (
  <button
    type="button"
    aria-pressed={selected}
    className={cn(
      "h-9 cursor-pointer rounded-lg border px-3.5 text-sm transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50",
      selected
        ? "border-blue-500 bg-blue-50 text-blue-600"
        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300",
    )}
    {...props}
  >
    {children}
  </button>
);

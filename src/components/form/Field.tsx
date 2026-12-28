import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import "../portal.css";

export const inputClass = "o-input";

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
    <p id={messageId} className={error ? "o-err" : "o-hint"}>
      {error ?? hint}
    </p>
  );

  if (group) {
    return (
      <fieldset
        aria-describedby={control["aria-describedby"]}
        className={cn("flex min-w-0 flex-col gap-2", className)}
      >
        <legend className="o-label mb-2">{label}</legend>
        {children(control)}
        {message}
      </fieldset>
    );
  }

  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <label htmlFor={id} className="o-label">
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
    className="k-pill disabled:cursor-not-allowed disabled:opacity-50"
    {...props}
  >
    {children}
  </button>
);

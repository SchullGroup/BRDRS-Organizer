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
  <label className="o-choice">
    <input
      type="radio"
      name={name}
      value={value}
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      className="sr-only"
    />
    <span aria-hidden className="dot" />
    <span className="min-w-0">
      <span className="block font-semibold">{label}</span>
      {description && <span className="o-hint block">{description}</span>}
    </span>
  </label>
);

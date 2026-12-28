import {
  useEffect,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
} from "react";

/** Words you change where they sit. Without `onChange` they're plain text. */
export function Editable({
  value,
  onChange,
  label,
  hint,
  block,
  lines,
  className,
  style,
}: {
  value: string;
  onChange?: (text: string) => void;
  label: string;
  hint?: string;
  block?: boolean;
  lines?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    // While it's being typed in, the page already has the right words, and writing them again would move the cursor.
    const el = ref.current;
    if (el && el !== document.activeElement && el.textContent !== value)
      el.textContent = value;
  }, [value]);
  if (!onChange)
    return (
      <span
        className={className}
        style={{
          display: block ? "block" : undefined,
          whiteSpace: lines ? "pre-line" : undefined,
          ...style,
        }}
      >
        {value}
      </span>
    );
  const keys = (e: KeyboardEvent<HTMLSpanElement>) => {
    if ((e.key === "Enter" && !lines) || e.key === "Escape") {
      e.preventDefault();
      e.currentTarget.blur();
    }
    e.stopPropagation();
  };
  return (
    <span
      ref={ref}
      role="textbox"
      tabIndex={0}
      aria-label={label}
      aria-multiline={lines || undefined}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck
      data-hint={hint}
      data-blank={value ? undefined : ""}
      className={`ev-edit ${className ?? ""}`}
      style={{
        display: block ? "block" : undefined,
        whiteSpace: lines ? "pre-line" : undefined,
        ...style,
      }}
      onInput={(e) => onChange(e.currentTarget.innerText.replace(/\n$/, ""))}
      onKeyDown={keys}
    />
  );
}

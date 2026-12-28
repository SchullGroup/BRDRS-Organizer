import { useRef, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

interface UnderlineTabsProps<T extends string> {
  label: string;
  /** Prefix for tab and panel ids: `${idBase}-tab-${value}`, `${idBase}-panel`. */
  idBase: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** Page-level tabs with an underline; arrow keys move between them. */
export function UnderlineTabs<T extends string>({
  label,
  idBase,
  options,
  value,
  onChange,
  className,
}: UnderlineTabsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: KeyboardEvent, index: number) => {
    const last = options.length - 1;
    const next =
      e.key === "ArrowRight"
        ? index === last
          ? 0
          : index + 1
        : e.key === "ArrowLeft"
          ? index === 0
            ? last
            : index - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : null;
    if (next === null) return;
    e.preventDefault();
    onChange(options[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div role="tablist" aria-label={label} className={cn("k-tabs", className)}>
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="tab"
            id={`${idBase}-tab-${option.value}`}
            aria-selected={selected}
            aria-controls={`${idBase}-panel`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(e) => onKeyDown(e, index)}
            className="k-tab"
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

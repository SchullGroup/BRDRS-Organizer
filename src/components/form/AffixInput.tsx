import { useState, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import { inputClass } from "./Field";

interface AffixInputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "onChange" | "prefix" | "value"
> {
  "data-field"?: string;
  prefix?: string;
  suffix?: string;
  value: string;
  onChange: (value: string) => void;
}

/** A text input with fixed text before or after, like ₦ or "people". */
export const AffixInput = ({
  prefix,
  suffix,
  onChange,
  className,
  ...props
}: AffixInputProps) => {
  // Room for the text in front: ₦ is narrow, a web address isn't.
  const [room, setRoom] = useState(0);
  return (
    <div className="relative">
      {prefix && (
        <span
          ref={(el) => {
            if (el) setRoom(el.offsetWidth);
          }}
          aria-hidden
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-semibold text-(--soft)"
        >
          {prefix}
        </span>
      )}
      <input
        {...props}
        onChange={(e) => onChange(e.target.value)}
        style={prefix ? { paddingLeft: room + 22 } : undefined}
        className={cn(inputClass, suffix && "pr-20", className)}
      />
      {suffix && (
        <span
          aria-hidden
          className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[15px] text-(--soft)"
        >
          {suffix}
        </span>
      )}
    </div>
  );
};

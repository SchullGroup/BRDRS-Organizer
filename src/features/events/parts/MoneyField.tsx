import { useState, type ComponentProps } from "react";
import { Field } from "@/kit/kit";
import type { Currency } from "../types";
import { num, sign } from "../lib";

const tidy = (s: string) => {
  const [whole, ...rest] = s.replace(/[^\d.]/g, "").split(".");
  return rest.length ? `${whole}.${rest.join("").slice(0, 2)}` : whole;
};
/**
 * An amount in the event's currency. Takes cents, so "25.50" is never read as 2,550, and puts the commas in once
 * you leave the box. Null means nothing typed, which isn't the same as free.
 */
export function MoneyField({
  label,
  currency,
  value,
  onValue,
  ...rest
}: Omit<ComponentProps<typeof Field>, "value" | "onChange"> & {
  label: string;
  currency: Currency;
  value: number | null;
  onValue: (n: number | null) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  return (
    <Field
      {...rest}
      label={`${label} (${sign(currency)})`}
      inputMode="decimal"
      autoComplete="off"
      value={text ?? (value === null ? "" : num(value))}
      onFocus={() => setText(value === null ? "" : String(value))}
      onChange={(x) => {
        const t = tidy(x.target.value);
        setText(t);
        onValue(t === "" || t === "." ? null : Number(t));
      }}
      onBlur={() => setText(null)}
    />
  );
}

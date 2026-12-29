/** Fields shared by the create-trip form and a trip's settings. */
import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { ImagePlus, X } from "lucide-react";
import { Field, inputClass } from "@/components/form/Field";
import { Select } from "@/components/form/Select";
import { textLinkClass } from "@/components/ui/link-styles";
import { COVER_TYPES } from "@/lib/schemas/trip";
import { CURRENCY_NAMES, CURRENCY_SYMBOLS } from "@/components/format";
import { cn } from "@/lib/utils";
import { CURRENCIES, type Currency } from "@/types/trip";

/** Anywhere at all: groups go to places we don't list. */
export const DestinationField = ({
  value,
  error,
  onChange,
}: {
  value: string;
  error?: string;
  onChange: (place: string) => void;
}) => (
  <Field
    label="Where to?"
    hint="A city, an island or a whole country"
    error={error}
  >
    {(control) => (
      <input
        {...control}
        data-field="destination"
        value={value}
        maxLength={80}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Zanzibar"
        autoComplete="off"
        className={inputClass}
      />
    )}
  </Field>
);

const nameOf = (currency: Currency) =>
  `${CURRENCY_NAMES[currency]} (${CURRENCY_SYMBOLS[currency]})`;

/** What the trip's amounts are in. */
export const CurrencyField = ({
  value,
  disabled,
  hint,
  onChange,
}: {
  value: Currency;
  disabled?: boolean;
  hint?: ReactNode;
  onChange: (currency: Currency) => void;
}) => (
  <Field label="Prices are in" hint={hint}>
    {(control) => (
      <Select
        {...control}
        data-field="currency"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as Currency)}
      >
        {CURRENCIES.map((currency) => (
          <option key={currency} value={currency}>
            {nameOf(currency)}
          </option>
        ))}
      </Select>
    )}
  </Field>
);

/** What people can pay in. The trip's own currency always counts. */
export const PayInField = ({
  own,
  value,
  error,
  disabled,
  onChange,
}: {
  own: Currency;
  value: Currency[];
  error?: string;
  disabled?: boolean;
  onChange: (currencies: Currency[]) => void;
}) => {
  const others = value.filter((c) => c !== own),
    left = CURRENCIES.filter((c) => c !== own && !value.includes(c));
  return (
    <Field
      group
      label="What else can people pay in?"
      hint={
        others.length
          ? `We turn it into ${CURRENCY_NAMES[own]} for the group wallet.`
          : `Only ${CURRENCY_NAMES[own]} for now. Add one if people live somewhere else.`
      }
      error={error}
    >
      {() => (
        <div className="flex flex-wrap items-center gap-2">
          {others.map((currency) => (
            <button
              key={currency}
              type="button"
              disabled={disabled}
              onClick={() => onChange(value.filter((c) => c !== currency))}
              className="k-pill inline-flex items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {nameOf(currency)}
              <X aria-hidden className="size-4" />
              <span className="sr-only">, take it off</span>
            </button>
          ))}
          {left.length > 0 && (
            <Select
              aria-label="Add a currency people can pay in"
              className="small w-auto"
              data-field="currencies"
              value=""
              disabled={disabled}
              onChange={(e) => onChange([...value, e.target.value as Currency])}
            >
              <option value="" disabled>
                Add a currency
              </option>
              {left.map((currency) => (
                <option key={currency} value={currency}>
                  {nameOf(currency)}
                </option>
              ))}
            </Select>
          )}
        </div>
      )}
    </Field>
  );
};

export const CoverUpload = ({
  file,
  preview,
  error,
  disabled,
  onChange,
}: {
  file: File | null;
  preview: string | null;
  error?: string;
  /** Buttons are also disabled by a disabled fieldset; this stops drops. */
  disabled?: boolean;
  onChange: (file: File | null) => void;
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    const dropped = e.dataTransfer.files[0];
    if (dropped) onChange(dropped);
  };

  return (
    <Field group label="Cover photo (optional)" error={error}>
      {(control) => (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            "relative flex flex-col items-center justify-center gap-1.5 overflow-hidden rounded-(--r) p-5 text-center transition-colors",
            preview
              ? "isolate min-h-52 justify-end text-white"
              : "min-h-36 border-[1.5px] border-dashed border-(--line-2)",
            dragging && "border-(--ink) bg-(--tint)",
            control["aria-invalid"] && "border-(--bad)",
          )}
        >
          {preview && (
            <>
              <img
                src={preview}
                alt=""
                className="absolute inset-0 -z-10 size-full object-cover"
              />
              <span
                aria-hidden
                className="absolute inset-0 -z-10 bg-linear-to-t from-black/80 to-black/5"
              />
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            accept={COVER_TYPES.join(",")}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              onChange(e.target.files?.[0] ?? null);
              e.target.value = "";
            }}
          />
          {!preview && (
            <ImagePlus aria-hidden className="mb-1 size-7 text-(--ink)" />
          )}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              data-field="coverImage"
              aria-describedby={control["aria-describedby"]}
              onClick={() => inputRef.current?.click()}
              className={
                preview ? "k-btn white sm" : cn(textLinkClass, "text-base")
              }
            >
              {file || preview ? "Swap the photo" : "Choose a photo"}
            </button>
            {(file || preview) && (
              <button
                type="button"
                onClick={() => onChange(null)}
                className={
                  preview ? "k-btn sm bg-black/60 text-white" : "k-btn ghost sm"
                }
              >
                Take it off
              </button>
            )}
          </div>
          <p
            className={cn(
              "text-[14px]",
              preview ? "text-white/90" : "text-(--soft)",
            )}
          >
            {file ? file.name : preview ? null : "PNG or JPG, up to 5 MB"}
          </p>
        </div>
      )}
    </Field>
  );
};

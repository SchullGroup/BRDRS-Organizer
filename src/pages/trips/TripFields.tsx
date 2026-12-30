/** Fields shared by the create-trip form and a trip's settings. */
import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { ImagePlus, X } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field, inputClass } from "@/components/form/Field";
import { Select } from "@/components/form/Select";
import { textLinkClass } from "@/components/ui/link-styles";
import {
  COVER_TYPES,
  depositOf,
  type TripFormValues,
} from "@/lib/schemas/trip";
import { requiredMembers, scaleToShare } from "@/lib/trip-stats";
import {
  cleanAmount,
  CURRENCY_NAMES,
  CURRENCY_SYMBOLS,
  daysUntil,
  formatMoney,
  formatWeekdayDate,
  groupAmount,
  startOfToday,
  toISODate,
} from "@/components/format";
import { PickOne } from "@/kit/kit";
import { cn } from "@/lib/utils";
import { CURRENCIES, type Currency, type Trip } from "@/types/trip";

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

const people = (n: number) => (n === 1 ? "1 person" : `${n} people`);

/** What a new deposit means for people who've already paid towards the trip. */
function depositHints(trip: Trip | undefined, amount: number, due: string) {
  const was = trip && depositOf(trip);
  if (!trip || !was) return {};
  const payers = requiredMembers(trip),
    has = (sum: number) => (m: (typeof payers)[number]) =>
      m.paid > 0 && m.paid >= scaleToShare(trip, m, sum),
    paid = payers.filter(has(was.amount)).length,
    short = paid - payers.filter(has(amount)).length,
    owing = payers.length - paid,
    money = formatMoney(amount - was.amount, trip.currency);
  const changed = amount !== was.amount || due !== (was.due ?? "");
  return {
    amount:
      paid && !amount
        ? `${people(paid)} already paid it. It still counts towards their share.`
        : short > 0
          ? `${people(short)} already paid ${formatMoney(was.amount, trip.currency)}. They’ll owe another ${trip.wallet?.mode === "custom" ? "bit, in line with their share" : money}.`
          : paid && amount < was.amount
            ? "What people have already paid still counts."
            : undefined,
    due:
      !changed && was.due && daysUntil(was.due) < 0
        ? owing
          ? `That’s passed, and ${people(owing)} still ${owing === 1 ? "owes" : "owe"} it.`
          : "That’s passed, and everyone has paid it."
        : undefined,
  };
}

/** What people pay to join, by when, and what happens to it if they pull out. */
export const DepositFields = ({
  values,
  errors,
  setValue,
  disabled,
  trip,
}: {
  values: TripFormValues;
  errors: Partial<Record<keyof TripFormValues, string>>;
  setValue: <K extends keyof TripFormValues>(
    key: K,
    value: TripFormValues[K],
  ) => void;
  disabled?: boolean;
  /** The live trip being changed; left out while it's being made. */
  trip?: Trip;
}) => {
  const amount = Number(values.deposit) || 0,
    each = Number(values.budgetPerPerson) || 0,
    hints = depositHints(trip, amount, values.depositDue),
    going = trip?.members.some((m) => !m.isYou && m.rsvp === "going");
  return (
    <div className="@container grid gap-6">
      <div className="grid gap-x-4 gap-y-6 @lg:grid-cols-2">
        <Field
          label="Deposit amount to join the group"
          hint={
            hints.amount ??
            (amount && each
              ? `Part of the ${formatMoney(each, values.currency)}, not on top`
              : "Leave it empty if you don’t want one")
          }
          error={errors.deposit}
        >
          {(control) => (
            <AffixInput
              {...control}
              data-field="deposit"
              prefix={CURRENCY_SYMBOLS[values.currency]}
              inputMode="decimal"
              disabled={disabled}
              value={groupAmount(values.deposit)}
              onChange={(v) => {
                const next = cleanAmount(v);
                setValue("deposit", next);
                // Most people want it with the answer, so that's where the date starts.
                if (Number(next) && !values.depositDue && values.rsvpDeadline)
                  setValue("depositDue", values.rsvpDeadline);
              }}
            />
          )}
        </Field>
        <Field
          label="Deposit deadline"
          hint={
            amount
              ? (hints.due ??
                `The last day to pay it${values.depositDue && !errors.depositDue ? `, ${formatWeekdayDate(values.depositDue)}` : ""}`)
              : "Once there’s a deposit"
          }
          error={amount ? errors.depositDue : undefined}
        >
          {(control) => (
            <input
              {...control}
              data-field="depositDue"
              type="date"
              min={toISODate(startOfToday())}
              max={values.startDate || undefined}
              disabled={disabled || !amount}
              value={amount ? values.depositDue : ""}
              onChange={(e) => setValue("depositDue", e.target.value)}
              className={inputClass}
            />
          )}
        </Field>
      </div>

      {amount > 0 && (
        <div className="grid gap-3">
          <span className="k-legend">If someone pulls out</span>
          <PickOne
            label="What happens to a deposit"
            value={values.depositBack ? "back" : "keep"}
            onPick={(x) => {
              if (!disabled) setValue("depositBack", x === "back");
            }}
            items={[
              {
                id: "back",
                title: "They get their deposit back",
                note: "As long as it’s before the rest is due",
                off: disabled,
              },
              {
                id: "keep",
                title: "The deposit isn’t returned",
                note: "It stays with the trip. Good when you’ve already booked something with it.",
                off: disabled,
              },
            ]}
          />
          <p className="o-hint">
            {going
              ? "People who’ve already said yes keep what they agreed to, unless the new one is kinder."
              : "It’s up to you. Everyone sees this before they pay."}
          </p>
        </div>
      )}
    </div>
  );
};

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

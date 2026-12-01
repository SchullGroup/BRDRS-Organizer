import { useState } from "react";
import { ListPlus } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field, inputClass } from "@/components/form/Field";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import {
  cleanAmount,
  CURRENCY_SYMBOLS,
  formatShortDate,
  groupAmount,
  parseAmount,
} from "@/lib/format";
import { tripDays } from "@/lib/itinerary";
import { useTrips } from "@/stores/trips-context";
import type { Poll, Trip } from "@/types/trip";

/** The longest option the poll form takes. */
const MAX_LABEL = 60;

interface PollOptionDialogProps {
  trip: Trip;
  poll: Poll;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Adds a choice to an open poll. Votes cast so far stay. */
export const PollOptionDialog = ({
  trip,
  poll,
  open,
  onOpenChange,
}: PollOptionDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    icon={<ListPlus className="size-5" />}
    title="Add an option"
    description={`To “${poll.question}”. Votes so far stay.`}
  >
    {/* Mounted only while open, so the form starts fresh each time. */}
    <OptionForm trip={trip} poll={poll} onDone={() => onOpenChange(false)} />
  </Dialog>
);

const OptionForm = ({
  trip,
  poll,
  onDone,
}: {
  trip: Trip;
  poll: Poll;
  onDone: () => void;
}) => {
  const { addPollOption } = useTrips();
  const { pending, error, run } = useAction();
  const [value, setValue] = useState("");
  const [price, setPrice] = useState("");
  const [errors, setErrors] = useState<{ label?: string; price?: string }>({});
  const dates = poll.kind === "dates";
  const places = poll.kind === "places";

  const submit = async () => {
    // Date options are saved the way Start a poll writes them.
    const label = dates ? (value ? formatShortDate(value) : "") : value.trim();
    const amount = price ? parseAmount(price) : undefined;
    const next: typeof errors = {};
    if (!label) next.label = dates ? "Choose a date" : "Write the option";
    else if (label.length > MAX_LABEL) {
      next.label = `Keep it under ${MAX_LABEL} characters`;
    } else if (
      poll.options.some((o) => o.label.toLowerCase() === label.toLowerCase())
    ) {
      next.label = "The poll already has that option";
    }
    if (amount !== undefined && Number.isNaN(amount)) {
      next.price = "Enter numbers only";
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    // If someone added it in the meantime, the backend says so.
    const done = await run(
      () => addPollOption(trip.id, poll, { label, pricePerPerson: amount }),
      "We couldn't add the option. Try again.",
    );
    if (done) onDone();
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="mt-5 flex flex-col gap-5"
    >
      <FormAlert message={error} />
      <Field label={dates ? "Date" : "Option"} error={errors.label}>
        {(control) =>
          dates ? (
            <input
              {...control}
              type="date"
              min={tripDays(trip)[0]}
              max={tripDays(trip).at(-1)}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className={inputClass}
            />
          ) : (
            <input
              {...control}
              maxLength={MAX_LABEL}
              placeholder={places ? "Nok by Alara" : "Your option"}
              autoComplete="off"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className={inputClass}
            />
          )
        }
      </Field>
      {places && (
        <Field
          label="Price per person (optional)"
          hint="If it wins, the plan takes this price"
          error={errors.price}
        >
          {(control) => (
            <AffixInput
              {...control}
              prefix={CURRENCY_SYMBOLS[trip.currency]}
              inputMode="decimal"
              placeholder="25,000"
              value={groupAmount(price)}
              onChange={(v) => setPrice(cleanAmount(v))}
            />
          )}
        </Field>
      )}
      <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-5">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" isLoading={pending}>
          Add option
        </Button>
      </div>
    </form>
  );
};

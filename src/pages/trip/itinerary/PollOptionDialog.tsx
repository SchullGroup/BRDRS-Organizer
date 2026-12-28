import { useState } from "react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field, inputClass } from "@/components/form/Field";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import {
  cleanAmount,
  CURRENCY_SYMBOLS,
  groupAmount,
  parseAmount,
} from "@/components/format";
import { toast } from "@/kit/toast";
import { tripDays } from "@/lib/itinerary";
import { formatShortDate as savedDate } from "@/lib/format";
import { goingMembers } from "@/lib/schemas/itinerary";
import { useTrips } from "@/stores/trips-context";
import type { BrdrsOffering, Poll, Trip } from "@/types/trip";
import { OfferingSearch } from "./OfferingSearch";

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
    title="Add an option"
    description={`For “${poll.question}”. The votes so far stay as they are.`}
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
  const [offering, setOffering] = useState<BrdrsOffering | null>(null);
  const [errors, setErrors] = useState<{ label?: string; price?: string }>({});
  const dates = poll.kind === "dates";
  const places = poll.kind === "places";
  // The plan the poll fills, for when free cancellation ends.
  const plan = trip.plans.find((p) => p.pollId === poll.id);

  /** Fills in the option; picking it again unpicks it. */
  const pick = (next: BrdrsOffering) => {
    if (offering?.key === next.key) {
      setOffering(null);
      setValue("");
      return;
    }
    setOffering(next);
    setValue(next.title.slice(0, MAX_LABEL));
    setPrice("");
  };

  const submit = async () => {
    // Date options are saved the way Start a poll writes them.
    const label = dates ? (value ? savedDate(value) : "") : value.trim();
    const amount = price && !offering ? parseAmount(price) : undefined;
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
      () =>
        addPollOption(trip.id, poll, {
          label,
          pricePerPerson: amount,
          offering: offering ?? undefined,
        }),
      "We couldn’t add the option. Try again.",
    );
    if (!done) return;
    onDone();
    toast("Option added");
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="mt-6 flex flex-col gap-6"
    >
      <FormAlert message={error} />
      {places && (
        <OfferingSearch
          trip={trip}
          label="Find it on BRDRS"
          date={plan?.date ?? poll.date}
          time={plan?.time ?? undefined}
          going={goingMembers(trip).length}
          picked={offering ? [offering.key] : []}
          onPick={pick}
        />
      )}
      <Field
        label={dates ? "Date" : offering ? "What to call it" : "Option"}
        hint={
          places && !offering
            ? "Type in anywhere that isn’t on BRDRS"
            : undefined
        }
        error={errors.label}
      >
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
              placeholder={places ? "The name of a place" : undefined}
              autoComplete="off"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className={inputClass}
            />
          )
        }
      </Field>
      {places && !offering && (
        <Field
          label="Price per person (optional)"
          hint="If it wins, the plan uses this price."
          error={errors.price}
        >
          {(control) => (
            <AffixInput
              {...control}
              prefix={CURRENCY_SYMBOLS[trip.currency]}
              inputMode="decimal"
              placeholder="0"
              value={groupAmount(price)}
              onChange={(v) => setPrice(cleanAmount(v))}
            />
          )}
        </Field>
      )}
      <div className="o-foot">
        <Button type="submit" isLoading={pending}>
          Add the option
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
};

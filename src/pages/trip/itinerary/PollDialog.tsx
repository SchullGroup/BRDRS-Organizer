import { useState } from "react";
import { Plus, X } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field, inputClass } from "@/components/form/Field";
import { Select } from "@/components/form/Select";
import { ToggleRow } from "@/components/form/ToggleRow";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import {
  cleanAmount,
  CURRENCY_SYMBOLS,
  dayLabel,
  formatWeekdayDate,
  groupAmount,
  plural,
  startOfToday,
  timeLabel,
  toISODate,
} from "@/components/format";
import { textLinkClass } from "@/components/ui/link-styles";
import { toast } from "@/kit/toast";
import { tripDays } from "@/lib/itinerary";
import {
  goingMembers,
  MAX_OPTIONS,
  MIN_OPTIONS,
  PLAN_CATEGORIES,
  pollAddsPlan,
  pollSchema,
  type PollFormValues,
  type PollOptionValues,
} from "@/lib/schemas/itinerary";
import { newId } from "@/stores/trip-helpers";
import { useTrips } from "@/stores/trips-context";
import type { BrdrsOffering, PlanCategory, PollKind, Trip } from "@/types/trip";
import { OfferingSearch, PickedOffering } from "./OfferingSearch";

const KINDS: { value: PollKind; label: string }[] = [
  { value: "places", label: "Places" },
  { value: "dates", label: "Dates" },
  { value: "other", label: "Anything else" },
];

const PLACEHOLDERS: Record<PollKind, string> = {
  places: "Jollof Paradise",
  dates: "",
  other: "Matching outfits",
};

interface PollDialogProps {
  trip: Trip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The day the page is showing, for a plan the winner fills. */
  day: string;
}

export const PollDialog = ({
  trip,
  open,
  onOpenChange,
  day,
}: PollDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    title="Start a poll"
    description="Let the group vote. The winner can go straight on the plan."
  >
    {/* Mounted only while open, so the form starts fresh each time. */}
    <PollForm trip={trip} day={day} onDone={() => onOpenChange(false)} />
  </Dialog>
);

const emptyOption = (): PollOptionValues => ({
  key: newId("opt"),
  label: "",
  price: "",
});

/** Three days from now, but by the end of the trip, and not before today. */
function defaultCloses(trip: Trip) {
  const today = startOfToday();
  const soon = new Date(today);
  soon.setDate(soon.getDate() + 3);
  let closes = toISODate(soon);
  if (trip.endDate && closes > trip.endDate) closes = trip.endDate;
  return closes < toISODate(today) ? toISODate(today) : closes;
}

function initialValues(trip: Trip, day: string): PollFormValues {
  return {
    question: "",
    kind: "places",
    options: [emptyOption(), emptyOption()],
    addWinner: true,
    category: "Food",
    date: tripDays(trip).includes(day) ? day : "",
    time: "20:00",
    closesOn: defaultCloses(trip),
  };
}

const PollForm = ({
  trip,
  day,
  onDone,
}: {
  trip: Trip;
  day: string;
  onDone: () => void;
}) => {
  const { startPoll } = useTrips();
  const { pending, error, run } = useAction();
  const { values, errors, setValue, validate } = useZodForm(
    initialValues(trip, day),
  );
  const places = values.kind === "places";
  const [searching, setSearching] = useState(false);
  const picked = values.options.flatMap((o) =>
    o.offering ? [o.offering.key] : [],
  );
  // Those going, or maybe.
  const voters = trip.members.filter(
    (m) => m.rsvp === "going" || m.rsvp === "maybe",
  ).length;
  const today = toISODate(startOfToday());
  // Dates polls decide when the trip is; no plan goes on the itinerary.
  const addsPlan = pollAddsPlan(values.kind);
  const when =
    addsPlan &&
    values.date &&
    (places && values.time
      ? `${dayLabel(trip, values.date)} at ${timeLabel(values.time)}`
      : dayLabel(trip, values.date));

  const setOption = (key: string, patch: Partial<PollOptionValues>) =>
    setValue(
      "options",
      values.options.map((o) => (o.key === key ? { ...o, ...patch } : o)),
    );

  /**
   * Puts an offering in the first empty option, or a new one. Picking one
   * that's there takes it out again.
   */
  const pick = (offering: BrdrsOffering) => {
    const { options } = values;
    if (picked.includes(offering.key)) {
      const rest = options.filter((o) => o.offering?.key !== offering.key);
      setValue(
        "options",
        rest.length < MIN_OPTIONS ? [...rest, emptyOption()] : rest,
      );
      return;
    }
    const option = {
      key: newId("opt"),
      label: offering.title.slice(0, 60),
      price: "",
      offering,
    };
    const empty = options.findIndex((o) => !o.label && !o.price);
    setValue(
      "options",
      empty === -1
        ? [...options, option]
        : options.map((o, i) => (i === empty ? option : o)),
    );
  };
  const full =
    values.options.length >= MAX_OPTIONS &&
    values.options.every((o) => o.label || o.price);

  const submit = async () => {
    const data = validate(pollSchema(trip));
    if (!data) return;
    const done = await run(
      () => startPoll(trip.id, data),
      "We couldn’t start the poll. Try again.",
    );
    if (!done) return;
    onDone();
    toast("Poll started. We’ve told everyone who can vote");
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

      <Field label="Question" error={errors.question}>
        {(control) => (
          <input
            {...control}
            data-field="question"
            maxLength={120}
            placeholder="Where shall we eat on the second night?"
            autoComplete="off"
            value={values.question}
            onChange={(e) => setValue("question", e.target.value)}
            className={inputClass}
          />
        )}
      </Field>

      <div className="flex flex-col gap-2">
        <p aria-hidden className="o-label">
          What are they choosing between?
        </p>
        <SegmentedTabs
          label="People vote on"
          options={KINDS}
          value={values.kind}
          onChange={(kind) => {
            setValue("kind", kind);
            // Names and dates don't carry over between the two, and only
            // places come from BRDRS.
            if ((kind === "dates") !== (values.kind === "dates")) {
              setValue("options", [emptyOption(), emptyOption()]);
            } else if (kind !== "places" && picked.length) {
              setValue(
                "options",
                values.options.map((o) => ({ ...o, offering: undefined })),
              );
            }
            if (kind !== "places") setSearching(false);
          }}
          className="self-start"
        />
      </div>

      <fieldset
        aria-describedby={errors.options ? "poll-options-error" : undefined}
        className="min-w-0 flex flex-col gap-2"
      >
        <legend className="o-label mb-3 flex w-full items-center justify-between gap-3">
          Options
          {places && (
            <button
              type="button"
              aria-expanded={searching}
              onClick={() => setSearching((on) => !on)}
              className={textLinkClass}
            >
              {searching ? "Done searching" : "Search BRDRS"}
            </button>
          )}
        </legend>
        {places && searching && (
          <div className="mb-2 rounded-(--r) p-4 shadow-[inset_0_0_0_1.5px_var(--line)]">
            <OfferingSearch
              trip={trip}
              label="Add places from BRDRS"
              date={values.date}
              time={values.time}
              going={goingMembers(trip).length}
              picked={picked}
              onPick={pick}
              multiple
              full={full}
            />
          </div>
        )}
        <ul className="flex flex-col gap-2">
          {values.options.map((option, index) => (
            <li key={option.key} className="flex items-center gap-2">
              {places && option.offering ? (
                <PickedOffering trip={trip} offering={option.offering} />
              ) : values.kind === "dates" ? (
                <input
                  data-field={index === 0 ? "options" : undefined}
                  aria-label={`Option ${index + 1}`}
                  aria-invalid={errors.options ? true : undefined}
                  type="date"
                  min={today}
                  value={option.label}
                  onChange={(e) =>
                    setOption(option.key, { label: e.target.value })
                  }
                  className={inputClass}
                />
              ) : (
                <input
                  data-field={index === 0 ? "options" : undefined}
                  aria-label={`Option ${index + 1}`}
                  aria-invalid={errors.options ? true : undefined}
                  maxLength={60}
                  placeholder={index === 0 ? PLACEHOLDERS[values.kind] : ""}
                  autoComplete="off"
                  value={option.label}
                  onChange={(e) =>
                    setOption(option.key, { label: e.target.value })
                  }
                  className={inputClass}
                />
              )}
              {places && !option.offering && (
                <AffixInput
                  aria-label={`Option ${index + 1} price per person (optional)`}
                  prefix={CURRENCY_SYMBOLS[trip.currency]}
                  inputMode="decimal"
                  placeholder="Price"
                  value={groupAmount(option.price)}
                  onChange={(v) =>
                    setOption(option.key, { price: cleanAmount(v) })
                  }
                  className="w-32 sm:w-36"
                />
              )}
              <button
                type="button"
                aria-label={`Remove option ${index + 1}`}
                disabled={values.options.length <= MIN_OPTIONS}
                onClick={() =>
                  setValue(
                    "options",
                    values.options.filter((o) => o.key !== option.key),
                  )
                }
                className="o-icon"
              >
                <X aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        {values.options.length < MAX_OPTIONS && (
          <button
            type="button"
            onClick={() =>
              setValue("options", [...values.options, emptyOption()])
            }
            className="k-btn ghost sm self-start"
          >
            <Plus aria-hidden /> Add an option
          </button>
        )}
        <p
          id="poll-options-error"
          className={errors.options ? "o-err" : "o-hint"}
        >
          {errors.options ??
            (places
              ? `${MIN_OPTIONS} to ${MAX_OPTIONS} options. A price is per person, and you can leave it out.`
              : `${MIN_OPTIONS} to ${MAX_OPTIONS} options.`)}
        </p>
      </fieldset>

      <ToggleRow
        className="rounded-(--r) bg-(--raise) p-5"
        label={
          addsPlan
            ? "Add the winner when voting closes"
            : "Pick the winner when voting closes"
        }
        description={
          !addsPlan
            ? values.addWinner
              ? "The top choice wins. If it’s a tie, you pick. Nothing goes on the plan."
              : "You close the poll yourself. Nothing goes on the plan."
            : values.addWinner
              ? `The top choice goes on the plan${when ? ` for ${when}` : ""}. If it’s a tie, you pick.`
              : "You close the poll yourself, and the winner goes on the plan then."
        }
        checked={values.addWinner}
        onChange={(on) => setValue("addWinner", on)}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        {addsPlan && (
          <Field label="Which day is it for?" error={errors.date}>
            {(control) => (
              <Select
                {...control}
                data-field="date"
                value={values.date}
                onChange={(e) => setValue("date", e.target.value)}
              >
                <option value="">Choose a day</option>
                {tripDays(trip).map((date) => (
                  <option key={date} value={date}>
                    {dayLabel(trip, date)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        {places && (
          <Field label="What time?" error={errors.time}>
            {(control) => (
              <input
                {...control}
                data-field="time"
                type="time"
                value={values.time}
                onChange={(e) => setValue("time", e.target.value)}
                className={inputClass}
              />
            )}
          </Field>
        )}
        {places && (
          <Field label="What kind of thing is it?" error={errors.category}>
            {(control) => (
              <Select
                {...control}
                data-field="category"
                value={values.category}
                onChange={(e) =>
                  setValue("category", e.target.value as PlanCategory)
                }
              >
                {PLAN_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="Voting closes" error={errors.closesOn}>
          {(control) => (
            <input
              {...control}
              data-field="closesOn"
              type="date"
              min={today}
              max={(addsPlan && values.date) || undefined}
              value={values.closesOn}
              onChange={(e) => setValue("closesOn", e.target.value)}
              className={inputClass}
            />
          )}
        </Field>
      </div>

      <div className="flex flex-col gap-4">
        <p className="o-hint">
          {voters
            ? `The ${plural(voters, "person", "people")} going or maybe can vote`
            : "People can vote once they say they’re going"}
          {values.closesOn && ` until ${formatWeekdayDate(values.closesOn)}`}.
        </p>
        <div className="o-foot">
          <Button type="submit" isLoading={pending}>
            Start the poll
          </Button>
          <Button type="button" variant="outline" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </div>
    </form>
  );
};

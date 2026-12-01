import { CalendarPlus, PencilLine } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Chip, Field, inputClass } from "@/components/form/Field";
import { Select } from "@/components/form/Select";
import { ToggleRow } from "@/components/form/ToggleRow";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import {
  cleanAmount,
  CURRENCY_SYMBOLS,
  formatMoney,
  formatMoneyShort,
  groupAmount,
  parseAmount,
  plural,
} from "@/lib/format";
import { dayLabel, daysAhead, tripDays } from "@/lib/itinerary";
import {
  goingMembers,
  PLAN_CATEGORIES,
  planSchema,
  type PlanFormValues,
} from "@/lib/schemas/itinerary";
import { useTrips } from "@/stores/trips-context";
import type { Plan, PlanCategory, Trip } from "@/types/trip";

interface PlanDialogProps {
  trip: Trip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The plan to change; without one, it adds a new plan. */
  plan?: Plan;
  /** The day the page is showing, to start on. */
  day: string;
  /** Called with the day the plan went on, to show it. */
  onSaved: (date: string) => void;
}

export const PlanDialog = ({
  trip,
  open,
  onOpenChange,
  plan,
  day,
  onSaved,
}: PlanDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    icon={
      plan ? (
        <PencilLine className="size-5" />
      ) : (
        <CalendarPlus className="size-5" />
      )
    }
    title={plan ? "Edit plan" : "Add a plan"}
    description={
      plan
        ? "Changes show on the shared itinerary straight away."
        : "Something to do, eat or book. It goes on the shared itinerary."
    }
  >
    {/* Mounted only while open, so the form starts fresh each time. */}
    <PlanForm
      trip={trip}
      plan={plan}
      day={day}
      onDone={() => onOpenChange(false)}
      onSaved={onSaved}
    />
  </Dialog>
);

/** At most two decimals, as typed: a fixed price shared out may have more. */
const amountText = (amount: number) => String(Math.round(amount * 100) / 100);

function initialValues(trip: Trip, day: string, plan?: Plan): PlanFormValues {
  if (plan) {
    return {
      title: plan.title,
      category: plan.category,
      date: plan.date,
      time: plan.time ?? "",
      pricePerPerson: amountText(plan.pricePerPerson),
      // Who's going is changed per person, so it isn't edited here.
      everyone: true,
      memberIds: [],
    };
  }
  return {
    title: "",
    category: "Experience",
    date: tripDays(trip).includes(day) ? day : (daysAhead(trip)[0] ?? ""),
    time: "10:00",
    pricePerPerson: "",
    everyone: true,
    memberIds: goingMembers(trip).map((m) => m.id),
  };
}

const PlanForm = ({
  trip,
  plan,
  day,
  onDone,
  onSaved,
}: {
  trip: Trip;
  plan?: Plan;
  day: string;
  onDone: () => void;
  onSaved: (date: string) => void;
}) => {
  const { addPlan, updatePlan } = useTrips();
  const { pending, error, run } = useAction();
  const { values, errors, setValue, validate } = useZodForm(
    initialValues(trip, day, plan),
  );
  const going = goingMembers(trip);
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const people = plan
    ? plan.going
    : values.everyone
      ? going.length
      : values.memberIds.length;
  const price = parseAmount(values.pricePerPerson);
  const total = Number.isNaN(price) ? null : price * people;
  // Only co-organizers need approval, for plans that cost more in all.
  const overLimit =
    trip.myRole !== "organizer" &&
    !!trip.approvalThreshold &&
    total !== null &&
    total > trip.approvalThreshold;
  const dayNumber = tripDays(trip).indexOf(values.date) + 1;
  // An imported plan can be a kind the form doesn't offer, like a flight.
  const offered: readonly PlanCategory[] = PLAN_CATEGORIES;
  const categories =
    plan && !offered.includes(plan.category)
      ? [...offered, plan.category]
      : offered;

  const submit = async () => {
    // Editing leaves who's going as it is, so nobody is needed for it.
    const data = validate(planSchema(trip, { keepGoing: !!plan }));
    if (!data) return;
    const done = await run(
      () => (plan ? updatePlan(trip.id, plan, data) : addPlan(trip.id, data)),
      plan
        ? "We couldn't save your changes. Try again."
        : "We couldn't add the plan. Try again.",
    );
    if (!done) return;
    onDone();
    onSaved(data.date);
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

      <Field label="What's the plan" error={errors.title}>
        {(control) => (
          <input
            {...control}
            data-field="title"
            maxLength={80}
            placeholder="Tarkwa Bay beach day"
            autoComplete="off"
            value={values.title}
            onChange={(e) => setValue("title", e.target.value)}
            className={inputClass}
          />
        )}
      </Field>

      <Field group label="Kind of plan" error={errors.category}>
        {() => (
          <div className="flex flex-wrap gap-2">
            {categories.map((category, index) => (
              <Chip
                key={category}
                data-field={index === 0 ? "category" : undefined}
                selected={values.category === category}
                onClick={() => setValue("category", category)}
              >
                {category}
              </Chip>
            ))}
          </div>
        )}
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Day" error={errors.date}>
          {(control) => (
            <Select
              {...control}
              data-field="date"
              value={values.date}
              onChange={(e) => setValue("date", e.target.value)}
            >
              {tripDays(trip).map((date) => (
                <option key={date} value={date}>
                  {dayLabel(trip, date)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Time" hint="Leave empty for all day" error={errors.time}>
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
        <Field
          label="Price per person"
          hint={
            overLimit
              ? `Over the ${formatMoneyShort(trip.approvalThreshold ?? 0, trip.currency)} approval limit in all, so the organizer has to approve it`
              : "0 if it's free"
          }
          error={errors.pricePerPerson}
        >
          {(control) => (
            <AffixInput
              {...control}
              data-field="pricePerPerson"
              prefix={CURRENCY_SYMBOLS[trip.currency]}
              inputMode="decimal"
              placeholder="25,000"
              value={groupAmount(values.pricePerPerson)}
              onChange={(v) => setValue("pricePerPerson", cleanAmount(v))}
            />
          )}
        </Field>
      </div>

      {!plan && (
        <>
          <WhosGoing
            trip={trip}
            everyone={values.everyone}
            memberIds={values.memberIds}
            error={errors.memberIds}
            onEveryone={(everyone) => setValue("everyone", everyone)}
            onMembers={(ids) => setValue("memberIds", ids)}
          />

          {/* The backend can't add a plan as locked without charging for it. */}
          <div className="rounded-xl border border-slate-200 p-4">
            <ToggleRow
              label="Already booked"
              description="Coming soon. For now it's added as held: nothing is charged until you lock it, then the group wallet pays."
              checked={false}
              disabled
            />
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        <p
          aria-live="polite"
          className="mr-auto min-w-0 text-xs text-slate-500"
        >
          <span className="block">
            Total for {plural(people, "person", "people")}
          </span>
          <span className="block text-[15px] font-semibold text-slate-900">
            {total === null ? "—" : money(total)}
          </span>
        </p>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" isLoading={pending}>
          {plan
            ? "Save changes"
            : dayNumber
              ? `Add to Day ${dayNumber}`
              : "Add plan"}
        </Button>
      </div>
    </form>
  );
};

const WhosGoing = ({
  trip,
  everyone,
  memberIds,
  error,
  onEveryone,
  onMembers,
}: {
  trip: Trip;
  everyone: boolean;
  memberIds: string[];
  error?: string;
  onEveryone: (everyone: boolean) => void;
  onMembers: (ids: string[]) => void;
}) => {
  const going = goingMembers(trip);
  return (
    <fieldset
      aria-describedby={error ? "plan-going-error" : undefined}
      className="flex flex-col gap-2"
    >
      <legend className="mb-1.5 text-sm text-slate-700">Who's going</legend>
      <SegmentedTabs
        label="Who's going"
        options={[
          { value: "everyone", label: `Everyone going (${going.length})` },
          { value: "some", label: "Only some people" },
        ]}
        value={everyone ? "everyone" : "some"}
        onChange={(value) => onEveryone(value === "everyone")}
        className="self-start"
      />
      {!everyone &&
        (going.length ? (
          <ul
            data-field="memberIds"
            tabIndex={-1}
            className="flex max-h-52 flex-col divide-y divide-slate-200 overflow-y-auto rounded-xl border border-slate-200 focus:outline-none"
          >
            {going.map((member) => {
              const id = `plan-${member.id}`;
              const checked = memberIds.includes(member.id);
              return (
                <li
                  key={member.id}
                  className="flex items-center gap-3 px-3 py-2.5"
                >
                  <input
                    id={id}
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      onMembers(
                        checked
                          ? memberIds.filter((m) => m !== member.id)
                          : [...memberIds, member.id],
                      )
                    }
                    className="size-4.5 shrink-0 cursor-pointer accent-blue-500"
                  />
                  <Avatar name={member.name} single className="size-7" />
                  <label
                    htmlFor={id}
                    className="min-w-0 flex-1 cursor-pointer truncate text-[15px] text-slate-900"
                  >
                    {member.isYou ? `${member.name} (you)` : member.name}
                  </label>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">
            Nobody has said they're going yet.
          </p>
        ))}
      {error && (
        <p id="plan-going-error" className="text-xs text-red-600">
          {error}
        </p>
      )}
    </fieldset>
  );
};

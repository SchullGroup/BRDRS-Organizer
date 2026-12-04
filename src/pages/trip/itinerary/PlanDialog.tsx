import { CalendarPlus, PencilLine } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Chip, Field, inputClass } from "@/components/form/Field";
import { RadioOption } from "@/components/form/RadioOption";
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
  type PlanGoing,
} from "@/lib/schemas/itinerary";
import { useTrips } from "@/stores/trips-context";
import type { BrdrsOffering, Plan, PlanCategory, Trip } from "@/types/trip";
import { OfferingSearch } from "./OfferingSearch";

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
        : "Book it on BRDRS or type it in. It goes on the shared itinerary."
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

/** Everyone going on the trip is going to it. */
const everyoneOn = (trip: Trip, plan: Plan) => {
  const on = new Set(plan.attendees.map((a) => a.id));
  return goingMembers(trip).every((m) => on.has(m.id));
};

function initialValues(trip: Trip, day: string, plan?: Plan): PlanFormValues {
  const everyone = goingMembers(trip).map((m) => m.id);
  if (plan) {
    const all = everyoneOn(trip, plan);
    return {
      title: plan.title,
      category: plan.category,
      date: plan.date,
      time: plan.time ?? "",
      pricePerPerson: amountText(plan.pricePerPerson),
      going: all ? "everyone" : "some",
      // Only people still going on the trip can be picked.
      memberIds: plan.attendees
        .map((a) => a.id)
        .filter((id) => everyone.includes(id)),
      offering: null,
      holdSpots: false,
      alreadyBooked: false,
      bookingRef: "",
      eachPays: plan.eachPays,
    };
  }
  return {
    title: "",
    category: "Experience",
    date: tripDays(trip).includes(day) ? day : (daysAhead(trip)[0] ?? ""),
    time: "10:00",
    pricePerPerson: "",
    going: "everyone",
    memberIds: everyone,
    offering: null,
    holdSpots: true,
    alreadyBooked: false,
    bookingRef: "",
    eachPays: false,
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
  const people =
    values.going === "everyone" ? going.length : values.memberIds.length;
  const { offering } = values;
  // Booked and paid elsewhere: nothing is held, approved or charged.
  const bookedElsewhere = !plan && !offering && values.alreadyBooked;
  const price = parseAmount(values.pricePerPerson);
  // A fixed price, like a room's, is the same however many go.
  const total =
    offering && !offering.perPerson
      ? offering.price
      : Number.isNaN(price)
        ? null
        : price * people;
  // Its price is the supplier's, from BRDRS.
  const supplier = offering?.supplier ?? plan?.supplier;
  // Only co-organizers need approval, for plans that cost more in all.
  const overLimit =
    !bookedElsewhere &&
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

  /** Fills in the plan from what was picked; picking it again unpicks it. */
  const pick = (next: BrdrsOffering) => {
    if (offering?.key === next.key) {
      setValue("offering", null);
      return;
    }
    setValue("offering", next);
    setValue("title", next.title.slice(0, 80));
    setValue("category", next.category);
    setValue("pricePerPerson", amountText(next.price));
  };

  const submit = async () => {
    const data = validate(planSchema(trip));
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

      {!plan && (
        <OfferingSearch
          trip={trip}
          label="Find something to book on BRDRS"
          date={values.date}
          time={values.time}
          going={people}
          picked={offering ? [offering.key] : []}
          onPick={pick}
        />
      )}

      <Field
        label={offering ? "Name it on the itinerary" : "What's the plan"}
        hint={
          plan || offering ? undefined : "Or type in something not on BRDRS"
        }
        error={errors.title}
      >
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

      {/* What's picked from BRDRS is its own kind. */}
      {!offering && (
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
      )}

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
          label={offering && !offering.perPerson ? "Price" : "Price per person"}
          hint={
            overLimit
              ? `Over the ${formatMoneyShort(trip.approvalThreshold ?? 0, trip.currency)} approval limit in all, so the organizer has to approve it`
              : offering
                ? `${offering.unit}, set by ${offering.supplier}`
                : supplier
                  ? `Set by ${supplier}`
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
              disabled={!!supplier}
              value={groupAmount(values.pricePerPerson)}
              onChange={(v) => setValue("pricePerPerson", cleanAmount(v))}
            />
          )}
        </Field>
      </div>

      <WhosGoing
        trip={trip}
        plan={plan}
        going={values.going}
        memberIds={values.memberIds}
        error={errors.memberIds}
        onGoing={(next) => setValue("going", next)}
        onMembers={(ids) => setValue("memberIds", ids)}
      />

      {!bookedElsewhere && (
        <HowItsPaid
          trip={trip}
          total={total}
          people={people}
          eachPays={values.eachPays}
          onChange={(each) => setValue("eachPays", each)}
        />
      )}

      {offering ? (
        <div className="rounded-xl border border-slate-200 p-4">
          <ToggleRow
            label={`Hold ${plural(people, "spot")} now`}
            description={
              values.holdSpots
                ? `${offering.supplier} holds it for 48 hours. Nothing is charged until you lock it. If it isn't locked by then, it comes off the itinerary.`
                : "It stays on the itinerary without a hold. Nothing is charged until you lock it."
            }
            checked={values.holdSpots}
            onChange={(on) => setValue("holdSpots", on)}
          />
        </div>
      ) : (
        !plan && (
          <div className="flex flex-col gap-4 rounded-xl border border-slate-200 p-4">
            <ToggleRow
              label="Already booked"
              description={
                values.alreadyBooked
                  ? "It goes on the itinerary as locked. Nothing is held, approved or charged to the group wallet."
                  : "It's added as held: nothing is charged until you lock it."
              }
              checked={values.alreadyBooked}
              onChange={(on) => setValue("alreadyBooked", on)}
            />
            {values.alreadyBooked && (
              <Field
                label="Booking reference"
                hint="Optional"
                error={errors.bookingRef}
              >
                {(control) => (
                  <input
                    {...control}
                    data-field="bookingRef"
                    maxLength={60}
                    autoComplete="off"
                    value={values.bookingRef}
                    onChange={(e) => setValue("bookingRef", e.target.value)}
                    className={inputClass}
                  />
                )}
              </Field>
            )}
          </div>
        )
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

/** The group wallet pays when it's locked, or each person going does. */
const HowItsPaid = ({
  trip,
  total,
  people,
  eachPays,
  onChange,
}: {
  trip: Trip;
  /** For everyone going; null while the price isn't a number. */
  total: number | null;
  people: number;
  eachPays: boolean;
  onChange: (eachPays: boolean) => void;
}) => {
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const wallet = trip.wallet
    ? [
        total !== null &&
          `${money(total)} for ${plural(people, "person", "people")}`,
        `the wallet has ${money(trip.walletBalance)}`,
      ]
        .filter(Boolean)
        .join(" · ")
    : "The group wallet isn't set up yet. Set it up before you lock this.";
  const share = total !== null && people ? total / people : null;
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1.5 text-sm text-slate-700">How it's paid</legend>
      <RadioOption
        name="plan-paid"
        value="wallet"
        checked={!eachPays}
        onChange={() => onChange(false)}
        label="From the group wallet"
        description={`Charged when it's locked: ${wallet}`}
      />
      <RadioOption
        name="plan-paid"
        value="each"
        checked={eachPays}
        onChange={() => onChange(true)}
        label="Each person pays their own"
        description={
          share === null
            ? "When it's locked, each person going owes their share to whoever locked it, in the ledger"
            : `When it's locked, adds ${money(share)} to each person's balance in the ledger, owed to whoever locked it`
        }
      />
    </fieldset>
  );
};

const WhosGoing = ({
  trip,
  plan,
  going: choice,
  memberIds,
  error,
  onGoing,
  onMembers,
}: {
  trip: Trip;
  /** The plan being edited. */
  plan?: Plan;
  going: PlanGoing;
  memberIds: string[];
  error?: string;
  onGoing: (going: PlanGoing) => void;
  onMembers: (ids: string[]) => void;
}) => {
  const going = goingMembers(trip);
  const options: { value: PlanGoing; label: string }[] = [
    { value: "everyone", label: `Everyone going (${going.length})` },
    { value: "some", label: "Only some people" },
  ];
  // People on it who have since stopped going on the trip.
  const left = plan
    ? plan.attendees.filter((a) => !going.some((m) => m.id === a.id))
    : [];
  return (
    <fieldset
      aria-describedby={error ? "plan-going-error" : undefined}
      className="flex flex-col gap-2"
    >
      <legend className="mb-1.5 text-sm text-slate-700">Who's going</legend>
      <SegmentedTabs
        label="Who's going"
        options={options}
        value={choice}
        onChange={onGoing}
        className="self-start"
      />
      {left.length > 0 && (
        <p className="text-xs text-slate-500">
          {left.map((a) => a.name).join(", ")}{" "}
          {left.length === 1 ? "is" : "are"} on it but no longer going on the
          trip.
        </p>
      )}
      {choice === "some" &&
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

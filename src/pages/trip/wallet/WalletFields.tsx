import { Plus, X } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field, inputClass } from "@/components/form/Field";
import { ToggleRow } from "@/components/form/ToggleRow";
import { Avatar } from "@/components/ui/Avatar";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { Switch } from "@/components/ui/Switch";
import type { FieldErrors } from "@/hooks/useZodForm";
import {
  cleanAmount,
  CURRENCY_SYMBOLS,
  formatMoney,
  groupAmount,
  plural,
  sameAmount,
  startOfToday,
  toISODate,
} from "@/lib/format";
import {
  customShare,
  installmentProblems,
  type InstallmentDraft,
  type WalletFormValues,
} from "@/lib/schemas/money";
import { cn } from "@/lib/utils";
import type { Trip } from "@/types/trip";
import { amountOf, blankRow, MODES, paySubtitle } from "./wallet-form";

export type SetValue = <K extends keyof WalletFormValues>(
  key: K,
  value: WalletFormValues[K],
) => void;

interface FieldsProps {
  trip: Trip;
  values: WalletFormValues;
  errors: FieldErrors<WalletFormValues>;
  setValue: SetValue;
}

/** Who pays: the same amount or their own, and what it adds up to. */
export const AmountFields = ({
  trip,
  values,
  errors,
  setValue,
}: FieldsProps) => {
  const custom = values.mode === "custom";
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const symbol = CURRENCY_SYMBOLS[trip.currency];
  const perPerson = amountOf(values.perPerson);
  const requiredPeople = trip.members.filter((m) =>
    values.required.includes(m.id),
  );
  // The target counts everyone who'd have to pay if they came.
  const undecided = trip.members.filter((m) => m.rsvp !== "going" && !m.exempt);
  const target = [...requiredPeople, ...undecided].reduce(
    (sum, m) => sum + (custom ? customShare(m, values) || 0 : perPerson),
    0,
  );
  // With custom shares it's saved as a trip setting, which is the organizer's.
  const fixedShare = custom && trip.myRole !== "organizer";

  return (
    <>
      <Field group label="How much each person pays">
        {() => (
          <SegmentedTabs
            label="How much each person pays"
            options={MODES}
            value={values.mode}
            onChange={(mode) => setValue("mode", mode)}
            className="w-full [&>button]:flex-1"
          />
        )}
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={custom ? "Standard share" : "Per person"}
          hint={
            custom
              ? fixedShare
                ? "Only the organizer can change this"
                : "The schedule is written for this amount and scales to each share"
              : undefined
          }
          error={errors.perPerson}
        >
          {(control) => (
            <AffixInput
              {...control}
              data-field="perPerson"
              prefix={symbol}
              inputMode="decimal"
              placeholder="200,000"
              readOnly={fixedShare}
              value={groupAmount(values.perPerson)}
              onChange={(v) => setValue("perPerson", cleanAmount(v))}
            />
          )}
        </Field>
        <Field
          label="Wallet target"
          hint={
            undecided.length
              ? `Includes ${plural(undecided.length, "person", "people")} who ${undecided.length === 1 ? "hasn't" : "haven't"} said they're going`
              : undefined
          }
        >
          {(control) => (
            <input
              {...control}
              readOnly
              value={`${money(target)} · ${plural(requiredPeople.length + undecided.length, "person", "people")}`}
              className={cn(inputClass, "bg-slate-50 text-slate-700")}
            />
          )}
        </Field>
      </div>

      {custom && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm text-slate-700">
            Each person's share
          </legend>
          {requiredPeople.length ? (
            requiredPeople.map((member, index) => (
              <div key={member.id} className="flex items-center gap-3">
                <Avatar name={member.name} single />
                <label
                  htmlFor={`share-${member.id}`}
                  className="min-w-0 flex-1 truncate text-[15px] text-slate-900"
                >
                  {member.isYou ? `${member.name} (you)` : member.name}
                </label>
                <div className="w-40 shrink-0">
                  <AffixInput
                    id={`share-${member.id}`}
                    data-field={index === 0 ? "shares" : undefined}
                    prefix={symbol}
                    inputMode="decimal"
                    placeholder="200,000"
                    value={groupAmount(values.shares[member.id] ?? "")}
                    onChange={(v) =>
                      setValue("shares", {
                        ...values.shares,
                        [member.id]: cleanAmount(v),
                      })
                    }
                  />
                </div>
              </div>
            ))
          ) : (
            <p className="text-sm text-slate-500">
              Turn on people who must pay in to give them a share.
            </p>
          )}
          {errors.shares && (
            <p role="alert" className="text-xs text-red-600">
              {errors.shares}
            </p>
          )}
        </fieldset>
      )}
    </>
  );
};

/** The installments, and what happens on their due dates. */
export const ScheduleFields = ({
  trip,
  values,
  errors,
  setValue,
}: FieldsProps) => {
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const symbol = CURRENCY_SYMBOLS[trip.currency];
  const perPerson = amountOf(values.perPerson);
  const scheduleTotal = values.schedule.reduce(
    (sum, row) => sum + amountOf(row.amount),
    0,
  );
  const adds = sameAmount(scheduleTotal, perPerson) && perPerson > 0;

  const setRow = (id: string, patch: Partial<InstallmentDraft>) =>
    setValue(
      "schedule",
      values.schedule.map((row) =>
        row.id === id ? { ...row, ...patch } : row,
      ),
    );

  return (
    <>
      <fieldset
        aria-labelledby="schedule-label"
        className="flex min-w-0 flex-col gap-2"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p id="schedule-label" className="text-sm text-slate-700">
            Payment schedule
          </p>
          <p
            className={cn(
              "text-sm tabular-nums",
              adds ? "text-green-700" : "text-amber-700",
            )}
          >
            {adds || !perPerson
              ? `Adds up to ${money(scheduleTotal)}`
              : `Adds up to ${money(scheduleTotal)} of ${money(perPerson)}`}
          </p>
        </div>

        <div
          aria-hidden
          className="hidden grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_2rem] gap-2 text-xs text-slate-500 sm:grid"
        >
          <span>Name</span>
          <span>Amount</span>
          <span>Due date</span>
        </div>

        <ul className="flex flex-col gap-3 sm:gap-2">
          {values.schedule.map((row, index) => {
            const problems = errors.schedule
              ? installmentProblems(row, trip)
              : null;
            const n = index + 1;
            return (
              <li
                key={row.id}
                className="grid grid-cols-[minmax(0,1fr)_2rem] gap-2 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_2rem]"
              >
                <input
                  aria-label={`Installment ${n} name`}
                  data-field={index === 0 ? "schedule" : undefined}
                  aria-invalid={problems?.label || undefined}
                  placeholder="Deposit"
                  value={row.label}
                  maxLength={40}
                  onChange={(e) => setRow(row.id, { label: e.target.value })}
                  className={cn(inputClass, "col-start-1")}
                />
                <div className="col-start-1 sm:col-start-auto">
                  <AffixInput
                    aria-label={`Installment ${n} amount`}
                    aria-invalid={problems?.amount || undefined}
                    prefix={symbol}
                    inputMode="decimal"
                    placeholder="100,000"
                    value={groupAmount(row.amount)}
                    onChange={(v) => setRow(row.id, { amount: cleanAmount(v) })}
                  />
                </div>
                <input
                  type="date"
                  aria-label={`Installment ${n} due date`}
                  aria-invalid={problems?.dueDate || undefined}
                  value={row.dueDate}
                  min={toISODate(startOfToday())}
                  max={trip.startDate ?? undefined}
                  onChange={(e) => setRow(row.id, { dueDate: e.target.value })}
                  className={cn(inputClass, "col-start-1 sm:col-start-auto")}
                />
                <button
                  type="button"
                  disabled={values.schedule.length === 1}
                  onClick={() =>
                    setValue(
                      "schedule",
                      values.schedule.filter((r) => r.id !== row.id),
                    )
                  }
                  className="col-start-2 row-start-1 flex size-8 cursor-pointer items-center justify-center self-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-40 sm:col-start-4"
                >
                  <X className="size-4" />
                  <span className="sr-only">Remove installment {n}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {errors.schedule && (
          <p role="alert" className="text-xs text-red-600">
            {errors.schedule}
          </p>
        )}
        <div>
          <button
            type="button"
            disabled={values.schedule.length >= 6}
            onClick={() =>
              setValue("schedule", [...values.schedule, blankRow()])
            }
            className="inline-flex cursor-pointer items-center gap-1 text-sm font-semibold text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="size-4" />
            Add installment
          </button>
        </div>
      </fieldset>

      <div className="flex flex-col gap-4 border-t border-slate-200 pt-5">
        <ToggleRow
          label="Auto-charge on due dates"
          description={
            trip.wallet?.autoChargePaused
              ? "Paused. Resume it at the top of the page."
              : "Charges the BRDRS Wallet of members who turn it on in the BRDRS app"
          }
          checked={values.autoCharge}
          onChange={(on) => setValue("autoCharge", on)}
        />
        <ToggleRow
          label="Automatic reminders"
          description="3 days before each due date, on the day, then every 3 days until paid"
          checked={values.autoReminders}
          onChange={(on) => setValue("autoReminders", on)}
        />
      </div>
    </>
  );
};

/** Everyone on the trip, with a switch for whether they must pay in. */
export const WhoPaysList = ({
  trip,
  required,
  error,
  disabled,
  onChange,
}: {
  trip: Trip;
  required: string[];
  error?: string;
  disabled: boolean;
  onChange: (ids: string[]) => void;
}) => (
  <>
    {trip.members.length ? (
      <ul className="flex flex-col gap-3">
        {trip.members.map((member, index) => {
          const going = member.rsvp === "going";
          const on = going && required.includes(member.id);
          const subtitle = paySubtitle(trip, member, on);
          const name = member.isYou ? `${member.name} (you)` : member.name;
          const fixed = !going
            ? "Only people going can be asked to pay"
            : member.role === "organizer"
              ? "The organizer always pays in"
              : undefined;
          return (
            <li key={member.id} className="flex items-center gap-3">
              <Avatar
                name={member.name}
                single
                className={member.isYou ? "bg-blue-500" : undefined}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] text-slate-900">{name}</p>
                <p className="truncate text-xs text-slate-500">
                  {subtitle.text}
                  {subtitle.overdue && (
                    <span className="text-red-600"> · overdue</span>
                  )}
                </p>
              </div>
              <Switch
                data-field={index === 0 ? "required" : undefined}
                checked={on}
                disabled={disabled || !!fixed}
                title={fixed}
                aria-label={`${member.name} must pay in`}
                onCheckedChange={(next) =>
                  onChange(
                    next
                      ? [...required, member.id]
                      : required.filter((id) => id !== member.id),
                  )
                }
              />
            </li>
          );
        })}
      </ul>
    ) : (
      <p className="py-3 text-center text-sm text-slate-500">
        Invite people to choose who pays in.
      </p>
    )}
    {error && (
      <p role="alert" className="mt-3 text-xs text-red-600">
        {error}
      </p>
    )}
  </>
);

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
} from "@/components/format";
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
  // The target counts everyone who'd have to pay if they came, as the
  // backend's does, rooms included; not people who declined.
  const undecided = trip.members.filter(
    (m) => m.rsvp !== "going" && m.rsvp !== "declined" && !m.exempt,
  );
  const target = [...requiredPeople, ...undecided].reduce(
    (sum, m) =>
      sum + (custom ? customShare(m, values) || 0 : perPerson) + m.roomShare,
    0,
  );

  return (
    <>
      <Field group label="How much does each person pay?">
        {() => (
          <SegmentedTabs
            label="How much does each person pay?"
            options={MODES}
            value={values.mode}
            onChange={(mode) => setValue("mode", mode)}
          />
        )}
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={custom ? "The usual share" : "Each person pays"}
          hint={
            custom
              ? "The payment dates are worked out for this, and scale to each person’s share."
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
              placeholder="0"
              value={groupAmount(values.perPerson)}
              onChange={(v) => setValue("perPerson", cleanAmount(v))}
            />
          )}
        </Field>
        <Field
          label="That adds up to"
          hint={
            undecided.length
              ? `Counting ${plural(undecided.length, "person", "people")} who ${undecided.length === 1 ? "hasn’t" : "haven’t"} answered yet`
              : undefined
          }
        >
          {(control) => (
            <input
              {...control}
              readOnly
              value={`${money(target)} from ${plural(requiredPeople.length + undecided.length, "person", "people")}`}
              className={cn(
                inputClass,
                "border-transparent! bg-transparent! px-0 font-semibold",
              )}
            />
          )}
        </Field>
      </div>

      {custom && (
        <fieldset className="min-w-0 flex flex-col gap-2">
          <legend className="o-label mb-3">Each person’s share</legend>
          {requiredPeople.length ? (
            requiredPeople.map((member, index) => (
              <div key={member.id} className="flex items-center gap-3">
                <Avatar name={member.name} />
                <label
                  htmlFor={`share-${member.id}`}
                  className="min-w-0 flex-1 truncate font-semibold"
                >
                  {member.isYou ? `${member.name} (you)` : member.name}
                </label>
                <div className="w-34 shrink-0 sm:w-40">
                  <AffixInput
                    id={`share-${member.id}`}
                    data-field={index === 0 ? "shares" : undefined}
                    prefix={symbol}
                    inputMode="decimal"
                    placeholder="0"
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
            <p className="o-hint">
              Turn on the people who are paying to give them a share.
            </p>
          )}
          {errors.shares && (
            <p role="alert" className="o-err">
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
          <p id="schedule-label" className="o-label">
            When do they pay?
          </p>
          <p
            className={cn(
              "text-[15px] font-semibold tabular-nums",
              adds ? "text-(--good)" : "text-(--warn)",
            )}
          >
            {adds || !perPerson
              ? `Adds up to ${money(scheduleTotal)}`
              : `${money(scheduleTotal)} of ${money(perPerson)} so far`}
          </p>
        </div>

        <div
          aria-hidden
          className="hidden grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_2.625rem] gap-2 text-[14px] text-(--soft) sm:grid"
        >
          <span>What to call it</span>
          <span>How much</span>
          <span>Pay by</span>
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
                className="grid grid-cols-[minmax(0,1fr)_2rem] gap-2 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_2.625rem]"
              >
                <input
                  aria-label={`Instalment ${n} name`}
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
                    aria-label={`Instalment ${n} amount`}
                    aria-invalid={problems?.amount || undefined}
                    prefix={symbol}
                    inputMode="decimal"
                    placeholder="0"
                    value={groupAmount(row.amount)}
                    onChange={(v) => setRow(row.id, { amount: cleanAmount(v) })}
                  />
                </div>
                <input
                  type="date"
                  aria-label={`Instalment ${n} due date`}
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
                  className="o-icon col-start-2 row-start-1 self-center sm:col-start-4"
                >
                  <X aria-hidden />
                  <span className="sr-only">Remove instalment {n}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {errors.schedule && (
          <p role="alert" className="o-err">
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
            className="k-btn ghost sm mt-1"
          >
            <Plus aria-hidden />
            Add a payment
          </button>
        </div>
      </fieldset>

      <div className="flex flex-col gap-6 border-t border-(--line) pt-6">
        <ToggleRow
          label="Charge people when it’s due"
          description={
            trip.wallet?.autoChargePaused
              ? "Paused. Turn it back on at the top of the page."
              : "Only people who’ve turned this on in their BRDRS app"
          }
          checked={values.autoCharge}
          onChange={(on) => setValue("autoCharge", on)}
        />
        <ToggleRow
          label="Remind people for me"
          description="3 days before, on the day, then every 3 days until they’ve paid"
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
      <ul className="o-list -my-3">
        {trip.members.map((member, index) => {
          const going = member.rsvp === "going";
          const on = going && required.includes(member.id);
          const subtitle = paySubtitle(trip, member, on);
          const name = member.isYou ? `${member.name} (you)` : member.name;
          const fixed = going
            ? undefined
            : "Only people going can be asked to pay";
          return (
            <li key={member.id} className="flex items-center gap-3.5 py-3">
              <Avatar name={member.name} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{name}</p>
                <p className="text-[14px] text-(--soft)">
                  {subtitle.text}
                  {subtitle.overdue && (
                    <span className="font-semibold text-(--bad)">, late</span>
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
      <p className="o-hint">Invite people first, then choose who pays in.</p>
    )}
    {error && (
      <p role="alert" className="o-err mt-3">
        {error}
      </p>
    )}
  </>
);

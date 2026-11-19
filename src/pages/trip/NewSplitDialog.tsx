import { ReceiptText } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field, inputClass } from "@/components/form/Field";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { useZodForm } from "@/hooks/useZodForm";
import {
  formatNaira,
  groupDigits,
  onlyDigits,
  startOfToday,
  toISODate,
} from "@/lib/format";
import { evenShares } from "@/lib/ledger";
import {
  splitSchema,
  WALLET_PAYER,
  type SplitFormValues,
} from "@/lib/schemas/money";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";

const METHODS = [
  { value: "even", label: "Even" },
  { value: "custom", label: "Custom" },
] as const;

interface NewSplitDialogProps {
  trip: Trip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const NewSplitDialog = ({
  trip,
  open,
  onOpenChange,
}: NewSplitDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    icon={<ReceiptText className="size-5" />}
    title="New split"
    description="Record a shared cost. Everyone in it is asked to pay back their part."
  >
    {/* Mounted only while open, so the form starts fresh each time. */}
    <SplitForm trip={trip} onDone={() => onOpenChange(false)} />
  </Dialog>
);

const SplitForm = ({ trip, onDone }: { trip: Trip; onDone: () => void }) => {
  const { createSplit } = useTrips();
  const going = trip.members.filter((m) => m.rsvp === "going");
  // You first, then everyone else going.
  const payers = [...going].sort(
    (a, b) => Number(!!b.isYou) - Number(!!a.isYou),
  );
  const { values, errors, setValue, validate } = useZodForm<SplitFormValues>({
    title: "",
    amount: "",
    paidBy: payers[0]?.id ?? (trip.wallet ? WALLET_PAYER : ""),
    date: toISODate(startOfToday()),
    method: trip.ledger.defaultMethod === "custom" ? "custom" : "even",
    memberIds: going.map((m) => m.id),
    custom: {},
  });

  const amount = Number(values.amount) || 0;
  const included = going.filter((m) => values.memberIds.includes(m.id));
  const even = evenShares(
    amount,
    included.map((m) => m.id),
  );
  const assigned = included.reduce(
    (sum, m) => sum + (Number(values.custom[m.id]) || 0),
    0,
  );

  const summary =
    values.method === "even"
      ? included.length && amount
        ? `${formatNaira(even[0])} each`
        : "Split evenly"
      : amount - assigned === 0 && amount
        ? "All assigned"
        : amount - assigned > 0
          ? `${formatNaira(amount - assigned)} left to assign`
          : `${formatNaira(assigned - amount)} over`;

  const submit = () => {
    const data = validate(splitSchema(trip));
    if (!data) return;
    createSplit(trip.id, data);
    onDone();
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="mt-5 flex flex-col gap-5"
    >
      <Field label="What was it for" error={errors.title}>
        {(control) => (
          <input
            {...control}
            data-field="title"
            placeholder="Airport ride"
            value={values.title}
            maxLength={60}
            onChange={(e) => setValue("title", e.target.value)}
            className={inputClass}
          />
        )}
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount" error={errors.amount}>
          {(control) => (
            <AffixInput
              {...control}
              data-field="amount"
              prefix="₦"
              inputMode="numeric"
              placeholder="32,000"
              value={groupDigits(values.amount)}
              onChange={(v) => setValue("amount", onlyDigits(v))}
            />
          )}
        </Field>
        <Field label="Date" error={errors.date}>
          {(control) => (
            <input
              {...control}
              type="date"
              data-field="date"
              value={values.date}
              onChange={(e) => setValue("date", e.target.value)}
              className={inputClass}
            />
          )}
        </Field>
      </div>

      <Field label="Paid by" error={errors.paidBy}>
        {(control) => (
          <select
            {...control}
            data-field="paidBy"
            value={values.paidBy}
            onChange={(e) => setValue("paidBy", e.target.value)}
            className={cn(inputClass, "cursor-pointer")}
          >
            {payers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.isYou ? `${m.name} (you)` : m.name}
              </option>
            ))}
            {trip.wallet && (
              <option value={WALLET_PAYER}>
                Group wallet · {formatNaira(trip.walletBalance)} available
              </option>
            )}
          </select>
        )}
      </Field>

      <fieldset
        aria-labelledby="split-members-label"
        className="flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p id="split-members-label" className="text-sm text-slate-700">
            Who's in
          </p>
          <SegmentedTabs
            label="How to split it"
            options={METHODS}
            value={values.method}
            onChange={(method) => setValue("method", method)}
          />
        </div>
        <ul className="flex flex-col divide-y divide-slate-200 rounded-xl border border-slate-200">
          {going.map((member, index) => {
            const checked = values.memberIds.includes(member.id);
            const evenIndex = included.findIndex((m) => m.id === member.id);
            return (
              <li
                key={member.id}
                className="flex items-center gap-3 px-3 py-2.5"
              >
                <input
                  type="checkbox"
                  id={`split-${member.id}`}
                  data-field={index === 0 ? "memberIds" : undefined}
                  checked={checked}
                  onChange={() =>
                    setValue(
                      "memberIds",
                      checked
                        ? values.memberIds.filter((id) => id !== member.id)
                        : [...values.memberIds, member.id],
                    )
                  }
                  className="size-4.5 shrink-0 cursor-pointer accent-blue-500"
                />
                <Avatar name={member.name} single className="size-7" />
                <label
                  htmlFor={`split-${member.id}`}
                  className="min-w-0 flex-1 cursor-pointer truncate text-[15px] text-slate-900"
                >
                  {member.isYou ? `${member.name} (you)` : member.name}
                </label>
                {checked && values.method === "custom" ? (
                  <div className="w-32 shrink-0">
                    <AffixInput
                      aria-label={`${member.name}'s part`}
                      data-field={index === 0 ? "custom" : undefined}
                      prefix="₦"
                      inputMode="numeric"
                      placeholder="0"
                      className="h-9"
                      value={groupDigits(values.custom[member.id] ?? "")}
                      onChange={(v) =>
                        setValue("custom", {
                          ...values.custom,
                          [member.id]: onlyDigits(v),
                        })
                      }
                    />
                  </div>
                ) : (
                  <span className="shrink-0 text-sm tabular-nums text-slate-500">
                    {checked && amount ? formatNaira(even[evenIndex]) : "—"}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {(errors.memberIds || errors.custom) && (
          <p role="alert" className="text-xs text-red-600">
            {errors.memberIds ?? errors.custom}
          </p>
        )}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        <p className="mr-auto text-[15px] text-slate-600">{summary}</p>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">Create split</Button>
      </div>
    </form>
  );
};

import { ReceiptText } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field, inputClass } from "@/components/form/Field";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { useAction } from "@/hooks/useAction";
import { useReceiptUpload } from "@/hooks/useReceiptUpload";
import { useZodForm } from "@/hooks/useZodForm";
import {
  cleanAmount,
  CURRENCY_SYMBOLS,
  firstName,
  formatMoney,
  groupAmount,
  listNames,
  parseAmount,
  sameAmount,
  startOfToday,
  toISODate,
} from "@/lib/format";
import { evenShares, payBackLabel } from "@/lib/ledger";
import {
  splitSchema,
  WALLET_PAYER,
  type SplitFormValues,
} from "@/lib/schemas/money";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";
import { ReceiptPicker } from "./ReceiptPicker";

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
    description="Log a shared cost and who owes what"
  >
    {/* Mounted only while open, so the form starts fresh each time. */}
    <SplitForm trip={trip} onDone={() => onOpenChange(false)} />
  </Dialog>
);

const SplitForm = ({ trip, onDone }: { trip: Trip; onDone: () => void }) => {
  const { createSplit } = useTrips();
  const { pending, error, run } = useAction();
  const { progress, uploadReceipt } = useReceiptUpload();
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const symbol = CURRENCY_SYMBOLS[trip.currency];
  const going = trip.members.filter((m) => m.rsvp === "going");
  // You first, then everyone else going.
  const payers = [...going].sort(
    (a, b) => Number(!!b.isYou) - Number(!!a.isYou),
  );
  const { values, errors, setValue, validate } = useZodForm<SplitFormValues>({
    title: "",
    amount: "",
    paidBy: payers[0]?.id ?? (trip.wallet ? WALLET_PAYER : ""),
    method: trip.ledger.defaultMethod === "custom" ? "custom" : "even",
    memberIds: going.map((m) => m.id),
    custom: {},
    spentOn: toISODate(startOfToday()),
    receipt: null,
  });

  const amount = parseAmount(values.amount) || 0;
  const included = going.filter((m) => values.memberIds.includes(m.id));
  const even = evenShares(amount, included.length);
  const parts = included.map((member, i) => ({
    member,
    amount:
      values.method === "even"
        ? even[i]
        : parseAmount(values.custom[member.id] ?? "") || 0,
  }));

  const assigned = parts.reduce((sum, p) => sum + p.amount, 0);

  const total = (() => {
    if (!amount) return null;
    if (values.method === "even") {
      return included.length
        ? { text: `${money(even[0])} each`, tone: "text-slate-900" }
        : null;
    }
    if (sameAmount(amount, assigned)) {
      return { text: `Adds up to ${money(amount)}`, tone: "text-green-600" };
    }
    return amount > assigned
      ? { text: `${money(amount - assigned)} left`, tone: "text-amber-600" }
      : { text: `${money(assigned - amount)} over`, tone: "text-red-600" };
  })();

  const fromWallet = values.paidBy === WALLET_PAYER;
  const payer = going.find((m) => m.id === values.paidBy);
  const { payBackHours, instantSettle } = trip.ledger;
  const payBack = `Paid back within ${payBackLabel(payBackHours)}${instantSettle ? " from their BRDRS Wallet" : ""}`;
  const owing = parts.filter((p) => p.member.id !== payer?.id && p.amount > 0);
  const owed = owing.reduce((sum, p) => sum + p.amount, 0);
  const footer = fromWallet
    ? ["Paid from the group wallet", `${money(trip.walletBalance)} available`]
    : payer && owing.length && amount
      ? [
          `${listNames(owing.map((p) => firstName(p.member.name)))} ${owing.length === 1 ? "owes" : "owe"} ${payer.isYou ? "you" : firstName(payer.name)} ${money(owed)}`,
          payBack,
        ]
      : [payBack];

  const submit = async () => {
    const data = validate(splitSchema(trip));
    if (!data) return;
    const done = await run(
      async () =>
        createSplit(trip.id, {
          ...data,
          receiptKey: values.receipt
            ? await uploadReceipt(values.receipt)
            : undefined,
        }),
      "We couldn't create the split. Try again.",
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
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
        <Field label="What was it for" error={errors.title}>
          {(control) => (
            <input
              {...control}
              data-field="title"
              placeholder="Snacks & drinks run"
              value={values.title}
              maxLength={60}
              onChange={(e) => setValue("title", e.target.value)}
              className={inputClass}
            />
          )}
        </Field>
        <Field label="Date" error={errors.spentOn}>
          {(control) => (
            <input
              {...control}
              data-field="spentOn"
              type="date"
              max={toISODate(startOfToday())}
              value={values.spentOn}
              onChange={(e) => setValue("spentOn", e.target.value)}
              className={inputClass}
            />
          )}
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount" error={errors.amount}>
          {(control) => (
            <AffixInput
              {...control}
              data-field="amount"
              prefix={symbol}
              inputMode="decimal"
              placeholder="32,000"
              value={groupAmount(values.amount)}
              onChange={(v) => setValue("amount", cleanAmount(v))}
            />
          )}
        </Field>
        <Field
          label="Paid by"
          hint={
            trip.wallet
              ? "Or pick “Group wallet” if it came from the pot"
              : undefined
          }
          error={errors.paidBy}
        >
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
                <option value={WALLET_PAYER} disabled={trip.walletFrozen}>
                  Group wallet ·{" "}
                  {trip.walletFrozen
                    ? "frozen"
                    : `${money(trip.walletBalance)} available`}
                </option>
              )}
            </select>
          )}
        </Field>
      </div>

      <div className="flex flex-col gap-1.5">
        <p aria-hidden className="text-sm text-slate-700">
          How to split
        </p>
        <SegmentedTabs
          label="How to split"
          options={METHODS}
          value={values.method}
          onChange={(method) => setValue("method", method)}
          className="self-start"
        />
      </div>

      <fieldset
        aria-labelledby="split-members-label"
        className="flex flex-col gap-2"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p id="split-members-label" className="text-sm text-slate-700">
            Split between ·{" "}
            <span className="text-slate-500">
              {values.method === "even"
                ? `Split evenly between ${included.length} ${included.length === 1 ? "person" : "people"}`
                : "Type what each person owes"}
            </span>
          </p>
          {total && (
            <p
              aria-live="polite"
              className={cn("text-sm font-semibold tabular-nums", total.tone)}
            >
              {total.text}
            </p>
          )}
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
                  {member.id === values.paidBy && (
                    <span className="ml-2 text-xs text-slate-500">paid</span>
                  )}
                </label>
                {checked && values.method === "custom" ? (
                  <div className="w-32 shrink-0">
                    <AffixInput
                      aria-label={`${member.name}'s part`}
                      data-field={index === 0 ? "custom" : undefined}
                      prefix={symbol}
                      inputMode="decimal"
                      placeholder="0"
                      className="h-9"
                      value={groupAmount(values.custom[member.id] ?? "")}
                      onChange={(v) =>
                        setValue("custom", {
                          ...values.custom,
                          [member.id]: cleanAmount(v),
                        })
                      }
                    />
                  </div>
                ) : (
                  <span className="shrink-0 text-sm tabular-nums text-slate-500">
                    {checked && amount ? money(even[evenIndex]) : "—"}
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

      <ReceiptPicker
        file={values.receipt}
        onChange={(file) => setValue("receipt", file)}
        error={errors.receipt}
        disabled={pending}
        progress={progress}
      />

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        <p className="mr-auto min-w-0 text-xs text-slate-500">
          {footer.map((line, i) => (
            <span key={i} className="block">
              {line}
            </span>
          ))}
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onDone}
        >
          Cancel
        </Button>
        <Button type="submit" isLoading={pending}>
          Create split
        </Button>
      </div>
    </form>
  );
};

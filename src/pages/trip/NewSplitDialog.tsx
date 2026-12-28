import { AffixInput } from "@/components/form/AffixInput";
import { Field, inputClass } from "@/components/form/Field";
import { PeoplePicker } from "@/components/form/PeoplePicker";
import { Select } from "@/components/form/Select";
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
  plural,
  sameAmount,
  startOfToday,
  toISODate,
} from "@/components/format";
import { evenShares, payBackLabel } from "@/lib/ledger";
import {
  splitSchema,
  WALLET_PAYER,
  type SplitFormValues,
} from "@/lib/schemas/money";
import { toast } from "@/kit/toast";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";
import { ReceiptPicker } from "./ReceiptPicker";

const METHODS = [
  { value: "even", label: "Evenly" },
  { value: "custom", label: "By amount" },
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
    title="Split a cost"
    description="Add something one person paid for, and who shares it."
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
        ? { text: `${money(even[0])} each`, tone: "text-(--text)" }
        : null;
    }
    if (sameAmount(amount, assigned)) {
      return { text: `Adds up to ${money(amount)}`, tone: "text-(--good)" };
    }
    return amount > assigned
      ? {
          text: `${money(amount - assigned)} still to share`,
          tone: "text-(--warn)",
        }
      : { text: `${money(assigned - amount)} too much`, tone: "text-(--bad)" };
  })();

  const fromWallet = values.paidBy === WALLET_PAYER;
  const payer = going.find((m) => m.id === values.paidBy);
  const { payBackHours, instantSettle } = trip.ledger;
  const payBack = `They have ${payBackLabel(payBackHours)} to pay it back${instantSettle ? ", from their BRDRS Wallet" : ""}.`;
  const owing = parts.filter((p) => p.member.id !== payer?.id && p.amount > 0);
  const owed = owing.reduce((sum, p) => sum + p.amount, 0);
  const footer = fromWallet
    ? [
        `This comes out of the group wallet, which has ${money(trip.walletBalance)}.`,
      ]
    : payer && owing.length && amount
      ? [
          `${listNames(owing.map((p) => (p.member.isYou ? "You" : firstName(p.member.name))))} ${owing.length === 1 && !owing[0].member.isYou ? "owes" : "owe"} ${payer.isYou ? "you" : firstName(payer.name)} ${money(owed)} in all.`,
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
      "We couldn’t create the split. Try again.",
    );
    if (!done) return;
    onDone();
    toast("Split added");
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
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
        <Field label="What was it for?" error={errors.title}>
          {(control) => (
            <input
              {...control}
              data-field="title"
              placeholder="Snacks and drinks"
              value={values.title}
              maxLength={60}
              onChange={(e) => setValue("title", e.target.value)}
              className={inputClass}
            />
          )}
        </Field>
        <Field label="When?" error={errors.spentOn}>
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
              placeholder="0"
              value={groupAmount(values.amount)}
              onChange={(v) => setValue("amount", cleanAmount(v))}
            />
          )}
        </Field>
        <Field label="Who paid?" error={errors.paidBy}>
          {(control) => (
            <Select
              {...control}
              data-field="paidBy"
              value={values.paidBy}
              onChange={(e) => setValue("paidBy", e.target.value)}
            >
              {payers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.isYou ? `${m.name} (you)` : m.name}
                </option>
              ))}
              {trip.wallet && (
                <option value={WALLET_PAYER} disabled={trip.walletFrozen}>
                  {trip.walletFrozen
                    ? "Group wallet (frozen)"
                    : `Group wallet (${money(trip.walletBalance)})`}
                </option>
              )}
            </Select>
          )}
        </Field>
      </div>

      <div className="flex flex-col gap-2">
        <p aria-hidden className="o-label">
          How do you want to split it?
        </p>
        <SegmentedTabs
          label="How do you want to split it?"
          options={METHODS}
          value={values.method}
          onChange={(method) => setValue("method", method)}
          className="self-start"
        />
      </div>

      <fieldset
        aria-labelledby="split-members-label"
        className="flex min-w-0 flex-col gap-2"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p id="split-members-label" className="o-label">
            {values.method === "even"
              ? `Between ${plural(included.length, "person", "people")}`
              : "What does each person owe?"}
          </p>
          {total && (
            <p
              aria-live="polite"
              className={cn(
                "text-[15px] font-semibold tabular-nums",
                total.tone,
              )}
            >
              {total.text}
            </p>
          )}
        </div>
        <PeoplePicker
          label="Who shares it"
          field="memberIds"
          people={going}
          picked={values.memberIds}
          onChange={(ids) => setValue("memberIds", ids)}
          note={(member) =>
            member.id === values.paidBy ? "Paid for it" : undefined
          }
          end={(member, on) =>
            on && values.method === "custom" ? (
              <div className="w-30 shrink-0 sm:w-34">
                <AffixInput
                  aria-label={`${member.name}’s part`}
                  data-field={member === going[0] ? "custom" : undefined}
                  prefix={symbol}
                  inputMode="decimal"
                  placeholder="0"
                  className="small bg-(--surface)"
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
              on &&
              amount > 0 && (
                <span className="shrink-0 font-semibold tabular-nums">
                  {money(even[included.findIndex((m) => m.id === member.id)])}
                </span>
              )
            )
          }
        />
        {(errors.memberIds || errors.custom) && (
          <p role="alert" className="o-err">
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

      <div className="flex flex-col gap-4">
        <p className="o-hint">{footer.join(" ")}</p>
        <div className="o-foot">
          <Button type="submit" isLoading={pending}>
            Split it
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={onDone}
          >
            Cancel
          </Button>
        </div>
      </div>
    </form>
  );
};

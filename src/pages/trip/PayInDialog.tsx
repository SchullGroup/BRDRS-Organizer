import { Wallet } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field } from "@/components/form/Field";
import { PinInput } from "@/components/form/PinInput";
import { Select } from "@/components/form/Select";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import {
  cleanAmount,
  CURRENCY_SYMBOLS,
  formatMoney,
  groupAmount,
  parseAmount,
  sameAmount,
} from "@/lib/format";
import { memberBalance } from "@/lib/ledger";
import { payInSchema, type PayInFormValues } from "@/lib/schemas/money";
import { memberOwes } from "@/lib/trip-stats";
import { useTrips } from "@/stores/trips-context";
import type { Member, Trip } from "@/types/trip";

interface PayInDialogProps {
  trip: Trip;
  /** Your place on the trip. */
  you: Member;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with what was paid, once it's gone through. */
  onPaid: (text: string) => void;
}

/** Pays your share into the group wallet from your BRDRS Wallet. */
export const PayInDialog = ({
  trip,
  you,
  open,
  onOpenChange,
  onPaid,
}: PayInDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    icon={<Wallet className="size-5" />}
    title="Pay into the group wallet"
    description={`From your BRDRS Wallet. You have ${formatMoney(memberOwes(trip, you), trip.currency)} left to pay.`}
  >
    {/* Mounted only while open, so the form starts fresh each time. */}
    <PayInForm
      trip={trip}
      you={you}
      onCancel={() => onOpenChange(false)}
      onDone={(text) => {
        onOpenChange(false);
        onPaid(text);
      }}
    />
  </Dialog>
);

/** What's due next, if that's less than the rest; otherwise the rest. */
function suggestedAmount(trip: Trip, you: Member) {
  const owes = memberOwes(trip, you);
  const { nextDue } = memberBalance(trip, you);
  const next = nextDue.status === "paid-up" ? 0 : nextDue.amount;
  return next > 0 && next < owes ? next : owes;
}

const PayInForm = ({
  trip,
  you,
  onCancel,
  onDone,
}: {
  trip: Trip;
  you: Member;
  onCancel: () => void;
  onDone: (text: string) => void;
}) => {
  const { payIn } = useTrips();
  const { pending, error, run } = useAction();
  const owes = memberOwes(trip, you);
  const startCurrency =
    you.payCurrency && trip.currencies.includes(you.payCurrency)
      ? you.payCurrency
      : trip.currency;
  const { values, errors, setValue, validate } = useZodForm<PayInFormValues>({
    amount: String(suggestedAmount(trip, you)),
    currency: startCurrency,
    pin: "",
  });
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const converted = values.currency !== trip.currency;
  const amount = parseAmount(values.amount);

  const submit = async () => {
    const data = validate(payInSchema(trip, owes));
    if (!data) return;
    let debited = 0;
    const done = await run(async () => {
      debited = await payIn(trip.id, data);
    }, "We couldn't take the payment. Try again.");
    if (!done) {
      // A wrong PIN is the usual reason, so it starts again empty.
      setValue("pin", "");
      return;
    }
    onDone(
      data.currency === trip.currency
        ? `Paid in ${money(data.amount)}`
        : `Paid in ${money(data.amount)} · ${formatMoney(debited, data.currency)} from your ${data.currency} wallet`,
    );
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

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={`Amount in ${trip.currency}`}
          hint={
            sameAmount(amount, owes)
              ? "Everything that's left"
              : `Up to ${money(owes)}`
          }
          error={errors.amount}
        >
          {(control) => (
            <AffixInput
              {...control}
              data-field="amount"
              prefix={CURRENCY_SYMBOLS[trip.currency]}
              inputMode="decimal"
              value={groupAmount(values.amount)}
              onChange={(v) => setValue("amount", cleanAmount(v))}
            />
          )}
        </Field>
        <Field
          label="Pay from"
          hint={
            converted
              ? `Your ${values.currency} wallet pays the same amount at today's rate`
              : undefined
          }
          error={errors.currency}
        >
          {(control) => (
            <Select
              {...control}
              data-field="currency"
              value={values.currency}
              disabled={trip.currencies.length < 2}
              onChange={(e) =>
                setValue(
                  "currency",
                  e.target.value as PayInFormValues["currency"],
                )
              }
            >
              {trip.currencies.map((currency) => (
                <option key={currency} value={currency}>
                  {currency} wallet
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>

      <Field
        label="Transaction PIN"
        hint="The PIN you use for payments in the BRDRS app"
        error={errors.pin}
      >
        {(control) => (
          <PinInput
            {...control}
            data-field="pin"
            className="sm:w-48"
            value={values.pin}
            onChange={(pin) => setValue("pin", pin)}
          />
        )}
      </Field>

      <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-5">
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button type="submit" isLoading={pending}>
          {amount > 0 ? `Pay ${money(amount)}` : "Pay"}
        </Button>
      </div>
    </form>
  );
};

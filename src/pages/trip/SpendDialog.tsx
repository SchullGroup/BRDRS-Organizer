import { Receipt } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field, inputClass } from "@/components/form/Field";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import { useReceiptUpload } from "@/hooks/useReceiptUpload";
import { useZodForm } from "@/hooks/useZodForm";
import {
  cleanAmount,
  CURRENCY_SYMBOLS,
  formatMoney,
  groupAmount,
} from "@/lib/format";
import { spendSchema, type SpendFormValues } from "@/lib/schemas/money";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";
import { ReceiptPicker } from "./ReceiptPicker";

interface SpendDialogProps {
  trip: Trip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with what was recorded, once it's saved. */
  onRecorded: (text: string) => void;
}

/** Records a booking or cost paid for out of the group wallet. */
export const SpendDialog = ({
  trip,
  open,
  onOpenChange,
  onRecorded,
}: SpendDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    icon={<Receipt className="size-5" />}
    title="Record a spend"
    description={`Something you paid for out of the group wallet. ${formatMoney(trip.walletBalance, trip.currency)} is available.`}
  >
    {/* Mounted only while open, so the form starts fresh each time. */}
    <SpendForm
      trip={trip}
      onCancel={() => onOpenChange(false)}
      onDone={(text) => {
        onOpenChange(false);
        onRecorded(text);
      }}
    />
  </Dialog>
);

const SpendForm = ({
  trip,
  onCancel,
  onDone,
}: {
  trip: Trip;
  onCancel: () => void;
  onDone: (text: string) => void;
}) => {
  const { recordSpend } = useTrips();
  const { pending, error, run } = useAction();
  const { progress, uploadReceipt } = useReceiptUpload();
  const { values, errors, setValue, validate } = useZodForm<SpendFormValues>({
    description: "",
    amount: "",
    receipt: null,
  });

  const submit = async () => {
    const data = validate(spendSchema(trip));
    if (!data) return;
    const done = await run(
      async () =>
        recordSpend(trip.id, {
          description: data.description,
          amount: data.amount,
          receiptKey: data.receipt
            ? await uploadReceipt(data.receipt)
            : undefined,
        }),
      "We couldn't record the spend. Try again.",
    );
    if (done) {
      onDone(
        `Recorded ${formatMoney(data.amount, trip.currency)} for ${data.description}`,
      );
    }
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

      <Field label="What was it for" error={errors.description}>
        {(control) => (
          <input
            {...control}
            data-field="description"
            placeholder="Eko Hotels deposit"
            value={values.description}
            maxLength={120}
            onChange={(e) => setValue("description", e.target.value)}
            className={inputClass}
          />
        )}
      </Field>

      <Field
        label="Amount"
        hint="Taken from the wallet as soon as you save it"
        error={errors.amount}
      >
        {(control) => (
          <AffixInput
            {...control}
            data-field="amount"
            prefix={CURRENCY_SYMBOLS[trip.currency]}
            inputMode="decimal"
            placeholder="450,000"
            value={groupAmount(values.amount)}
            onChange={(v) => setValue("amount", cleanAmount(v))}
          />
        )}
      </Field>

      <ReceiptPicker
        file={values.receipt}
        onChange={(file) => setValue("receipt", file)}
        error={errors.receipt}
        disabled={pending}
        progress={progress}
      />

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
          Record spend
        </Button>
      </div>
    </form>
  );
};

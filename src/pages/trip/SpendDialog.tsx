import { useEffect, useRef, useState } from "react";
import { Receipt } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field, inputClass } from "@/components/form/Field";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import {
  cleanAmount,
  CURRENCY_SYMBOLS,
  formatMoney,
  groupAmount,
} from "@/lib/format";
import {
  RECEIPT_ACCEPT,
  RECEIPT_MAX_BYTES,
  spendSchema,
  type SpendFormValues,
} from "@/lib/schemas/money";
import { cn } from "@/lib/utils";
import { uploadFile } from "@/services/upload";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";

/** Folder for receipts on the shared bucket. */
const RECEIPT_FOLDER = "groupTripReceipts";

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
  const fileRef = useRef<HTMLInputElement>(null);
  /** The upload under way; closing the dialog stops it. */
  const upload = useRef<AbortController | null>(null);
  /** The receipt already uploaded, so trying again doesn't send it twice. */
  const uploaded = useRef<{ file: File; url: string } | null>(null);
  const [progress, setProgress] = useState(0);
  const { values, errors, setValue, validate } = useZodForm<SpendFormValues>({
    description: "",
    amount: "",
    receipt: null,
  });

  useEffect(() => () => upload.current?.abort(), []);

  const receiptUrl = async (file: File) => {
    if (uploaded.current?.file !== file) {
      upload.current = new AbortController();
      const result = await uploadFile(file, {
        folder: RECEIPT_FOLDER,
        randomName: true,
        maxBytes: RECEIPT_MAX_BYTES,
        onProgress: setProgress,
        signal: upload.current.signal,
      });
      if (result.visibility !== "public") throw new Error("No link to save");
      uploaded.current = { file, url: result.url };
    }
    return uploaded.current.url;
  };

  const submit = async () => {
    const data = validate(spendSchema(trip));
    if (!data) return;
    setProgress(0);
    const done = await run(
      async () =>
        recordSpend(trip.id, {
          description: data.description,
          amount: data.amount,
          receiptUrl: data.receipt ? await receiptUrl(data.receipt) : undefined,
        }),
      "We couldn't record the spend. Try again.",
    );
    if (done) {
      onDone(
        `Recorded ${formatMoney(data.amount, trip.currency)} for ${data.description}`,
      );
    }
  };

  const uploading = pending && !!values.receipt && progress < 100;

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

      <Field
        label="Receipt (optional)"
        hint="A photo or PDF, up to 10 MB. Anyone with its link can open it."
        error={errors.receipt}
      >
        {(control) => (
          <div
            className={cn(
              "flex items-center gap-3 rounded-lg border border-dashed p-3",
              errors.receipt ? "border-red-500" : "border-slate-300",
            )}
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-field="receipt"
              disabled={pending}
              aria-describedby={control["aria-describedby"]}
              onClick={() => fileRef.current?.click()}
            >
              {values.receipt ? "Change file" : "Choose file"}
            </Button>
            <span className="min-w-0 flex-1 truncate text-sm text-slate-600">
              {values.receipt?.name ?? "No file chosen"}
            </span>
            {values.receipt && !pending && (
              <button
                type="button"
                onClick={() => {
                  setValue("receipt", null);
                  if (fileRef.current) fileRef.current.value = "";
                }}
                className="cursor-pointer rounded text-sm text-slate-500 hover:text-slate-900 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                Remove
              </button>
            )}
            <input
              ref={fileRef}
              id={control.id}
              type="file"
              accept={RECEIPT_ACCEPT}
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => setValue("receipt", e.target.files?.[0] ?? null)}
            />
          </div>
        )}
      </Field>

      {uploading && (
        <ProgressBar value={progress / 100} label="Uploading the receipt" />
      )}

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

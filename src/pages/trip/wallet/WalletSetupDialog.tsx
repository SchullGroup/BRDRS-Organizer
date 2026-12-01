import { useState, type ReactNode } from "react";
import { Wallet } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field } from "@/components/form/Field";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { Stepper } from "@/components/ui/Stepper";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import {
  CURRENCY_SYMBOLS,
  formatMoney,
  formatShortDate,
  groupDigits,
  listNames,
  onlyDigits,
  plural,
  shortName,
} from "@/lib/format";
import {
  customShare,
  walletSchema,
  type WalletFormValues,
} from "@/lib/schemas/money";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";
import { AmountFields, ScheduleFields, WhoPaysList } from "./WalletFields";
import {
  amountOf,
  initialValues,
  suggestedSchedule,
  type SetupStart,
} from "./wallet-form";

const STEPS = ["Contributions", "Payment schedule", "Review"] as const;

/** The fields each step checks before moving on. */
const STEP_FIELDS: (keyof WalletFormValues)[][] = [
  ["mode", "perPerson", "shares", "required"],
  ["schedule"],
  ["spendLimit"],
];

interface WalletSetupDialogProps {
  trip: Trip;
  /** How to fill it in; null while it's closed. */
  start: SetupStart | null;
  onClose: () => void;
  onDone: () => void;
}

/** Setting up the group wallet in three steps, ending on a review. */
export const WalletSetupDialog = ({
  trip,
  start,
  onClose,
  onDone,
}: WalletSetupDialogProps) => (
  <Dialog
    open={start !== null}
    onOpenChange={(open) => !open && onClose()}
    icon={<Wallet className="size-5" />}
    title="Set up the group wallet"
    description="Choose how much each person pays and when"
    className="max-w-2xl"
  >
    {/* Mounted only while open, so it starts fresh each time. */}
    {start && (
      <SetupForm trip={trip} start={start} onClose={onClose} onDone={onDone} />
    )}
  </Dialog>
);

/** Whether the schedule is still the empty row it starts with. */
const untouched = (values: WalletFormValues) =>
  values.schedule.every((row) => !row.label && !row.amount && !row.dueDate);

const SetupForm = ({
  trip,
  start,
  onClose,
  onDone,
}: {
  trip: Trip;
  start: SetupStart;
  onClose: () => void;
  onDone: () => void;
}) => {
  const { saveWallet } = useTrips();
  const { pending, error, run } = useAction();
  const [step, setStep] = useState(1);
  const { values, errors, setValue, validate, check } =
    useZodForm<WalletFormValues>(initialValues(trip, start));

  const next = () => {
    if (!check(walletSchema(trip), STEP_FIELDS[step - 1])) return;
    // Suggest a deposit and a final payment for the amount just chosen.
    const perPerson = amountOf(values.perPerson);
    if (step === 1 && perPerson && untouched(values)) {
      setValue("schedule", suggestedSchedule(trip, perPerson));
    }
    setStep(step + 1);
  };

  const submit = async () => {
    // A problem left on an earlier step sends them back to it.
    const result = walletSchema(trip).safeParse(values);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path[0]);
      const index = STEP_FIELDS.findIndex((fields) =>
        fields.some((f) => paths.includes(f)),
      );
      if (index >= 0) {
        setStep(index + 1);
        check(walletSchema(trip), STEP_FIELDS[index]);
        return;
      }
    }
    const data = validate(walletSchema(trip));
    if (!data) return;
    const done = await run(
      () => saveWallet(trip, data),
      "We couldn't set up the wallet. Try again.",
    );
    if (done) onDone();
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (step < STEPS.length) next();
        else void submit();
      }}
      className="mt-5 flex flex-col gap-5"
    >
      <Stepper steps={STEPS} current={step} />
      <FormAlert message={error} />

      {step === 1 && (
        <>
          <AmountFields
            trip={trip}
            values={values}
            errors={errors}
            setValue={setValue}
          />
          <fieldset
            aria-labelledby="setup-who-pays"
            className="flex flex-col gap-3"
          >
            <div className="flex items-baseline justify-between gap-3">
              <p id="setup-who-pays" className="text-sm text-slate-700">
                Who must pay in
              </p>
              <p className="text-xs text-slate-500">
                {values.required.length} required
              </p>
            </div>
            <WhoPaysList
              trip={trip}
              required={values.required}
              error={errors.required}
              disabled={pending}
              onChange={(ids) => setValue("required", ids)}
            />
            <p className="text-xs text-slate-500">
              People who aren't required can still chip in. Their share isn't
              chased.
            </p>
          </fieldset>
        </>
      )}

      {step === 2 && (
        <>
          <ScheduleFields
            trip={trip}
            values={values}
            errors={errors}
            setValue={setValue}
          />
          <Timeline trip={trip} values={values} />
        </>
      )}

      {step === 3 && (
        <Review
          trip={trip}
          values={values}
          onEdit={(to) => setStep(to)}
          spendLimit={
            trip.myRole === "organizer" ? (
              <Field
                label="Co-organizers can spend up to"
                hint="At once, from the wallet. Leave empty for no limit."
                error={errors.spendLimit}
              >
                {(control) => (
                  <AffixInput
                    {...control}
                    data-field="spendLimit"
                    prefix={CURRENCY_SYMBOLS[trip.currency]}
                    inputMode="numeric"
                    placeholder="No limit"
                    value={groupDigits(values.spendLimit)}
                    onChange={(v) => setValue("spendLimit", onlyDigits(v))}
                  />
                )}
              </Field>
            ) : undefined
          }
        />
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        <p className="mr-auto text-xs text-slate-500">
          Step {step} of {STEPS.length}
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => (step === 1 ? onClose() : setStep(step - 1))}
        >
          {step === 1 ? "Cancel" : "Back"}
        </Button>
        <Button type="submit" isLoading={pending}>
          {step === 1
            ? "Next: payment schedule"
            : step === 2
              ? "Next: review"
              : "Turn on wallet"}
        </Button>
      </div>
    </form>
  );
};

/** When each payment falls, for someone paying the standard share. */
const Timeline = ({
  trip,
  values,
}: {
  trip: Trip;
  values: WalletFormValues;
}) => {
  const rows = values.schedule
    .filter((row) => row.dueDate && amountOf(row.amount))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  if (!rows.length) return null;
  return (
    <section
      aria-label="Each person pays"
      className="rounded-xl bg-slate-50 p-4"
    >
      <p className="text-xs font-medium uppercase text-slate-500">
        {values.mode === "custom"
          ? "Someone on the standard share pays"
          : "Each person pays"}
      </p>
      <ol className="relative mt-3 flex justify-between gap-2 before:absolute before:inset-x-2 before:top-1.5 before:h-0.5 before:bg-blue-200">
        {rows.map((row) => (
          <li
            key={row.id}
            className="relative flex min-w-0 flex-col items-center gap-1.5 text-center"
          >
            <span
              aria-hidden
              className="size-3.5 rounded-full border-2 border-blue-500 bg-white"
            />
            <span className="text-xs text-slate-600">
              {formatShortDate(row.dueDate)}
            </span>
            <span className="text-xs font-semibold tabular-nums text-slate-900">
              {formatMoney(amountOf(row.amount), trip.currency)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
};

const Review = ({
  trip,
  values,
  onEdit,
  spendLimit,
}: {
  trip: Trip;
  values: WalletFormValues;
  onEdit: (step: number) => void;
  /** The organizer's field for it; others see what it is. */
  spendLimit?: ReactNode;
}) => {
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const perPerson = amountOf(values.perPerson);
  const payers = trip.members.filter((m) => values.required.includes(m.id));
  const custom = values.mode === "custom";
  const undecided = trip.members.filter((m) => m.rsvp !== "going" && !m.exempt);
  const target = [...payers, ...undecided].reduce(
    (sum, m) => sum + (custom ? customShare(m, values) || 0 : perPerson),
    0,
  );
  const limit = trip.wallet?.coOrganizerSpendLimit ?? null;

  return (
    <div className="flex flex-col gap-4">
      <ReviewSection title="Contributions" onEdit={() => onEdit(1)}>
        <ReviewRow
          label="Per person"
          value={
            custom
              ? `Custom · ${money(perPerson)} standard`
              : `${money(perPerson)}, same for everyone`
          }
        />
        <ReviewRow
          label="Wallet target"
          value={`${money(target)} · ${plural(payers.length + undecided.length, "person", "people")}`}
        />
        <ReviewRow
          label="Who pays"
          value={
            listNames(
              payers.map((m) => shortName(m.name)),
              4,
            ) || "—"
          }
        />
      </ReviewSection>

      <ReviewSection title="Payment schedule" onEdit={() => onEdit(2)}>
        {values.schedule.map((row) => (
          <ReviewRow
            key={row.id}
            label={row.label}
            value={`${money(amountOf(row.amount))} · ${row.dueDate ? formatShortDate(row.dueDate) : "—"}`}
          />
        ))}
        <ReviewRow
          label="Auto-charge"
          value={values.autoCharge ? "On, for members who turn it on" : "Off"}
        />
        <ReviewRow
          label="Automatic reminders"
          value={values.autoReminders ? "On" : "Off"}
        />
      </ReviewSection>

      <ReviewSection title="Spending rules">
        <ReviewRow
          label="You approve bookings above"
          value={
            trip.approvalThreshold === null
              ? "Not set"
              : money(trip.approvalThreshold)
          }
        />
        {spendLimit ?? (
          <ReviewRow
            label="Co-organizers can spend up to"
            value={limit === null ? "No limit" : money(limit)}
          />
        )}
        <ReviewRow
          label="Currencies accepted"
          value={trip.currencies.join(", ")}
        />
      </ReviewSection>

      <p className="rounded-lg bg-blue-50 px-3.5 py-2.5 text-sm text-blue-800">
        {plural(payers.length, "person", "people")}{" "}
        {payers.length === 1 ? "pays" : "pay"} in on this schedule from their
        BRDRS Wallet, in any currency you accept. You can change it later.
      </p>
    </div>
  );
};

const ReviewSection = ({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit?: () => void;
  children: ReactNode;
}) => (
  <section className="rounded-xl border border-slate-200 p-4">
    <div className="flex items-center justify-between gap-3">
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          className="cursor-pointer rounded text-sm font-medium text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          Edit<span className="sr-only"> {title.toLowerCase()}</span>
        </button>
      )}
    </div>
    <dl className="mt-2 flex flex-col gap-1.5">{children}</dl>
  </section>
);

const ReviewRow = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between gap-4 text-sm">
    <dt className="text-slate-500">{label}</dt>
    <dd className="text-right tabular-nums text-slate-900">{value}</dd>
  </div>
);

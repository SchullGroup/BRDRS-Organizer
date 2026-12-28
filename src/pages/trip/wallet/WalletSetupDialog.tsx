import { useState, type ReactNode } from "react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field } from "@/components/form/Field";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { textLinkClass } from "@/components/ui/link-styles";
import { Stepper } from "@/components/ui/Stepper";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import {
  CURRENCY_SYMBOLS,
  formatMoney,
  formatWeekdayDate,
  groupDigits,
  listNames,
  onlyDigits,
  plural,
  shortName,
} from "@/components/format";
import {
  customShare,
  walletSchema,
  type WalletFormValues,
} from "@/lib/schemas/money";
import { Lines } from "@/kit/kit";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";
import { AmountFields, ScheduleFields, WhoPaysList } from "./WalletFields";
import {
  amountOf,
  initialValues,
  suggestedSchedule,
  type SetupStart,
} from "./wallet-form";

const STEPS = ["How much", "When", "Check"] as const;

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
    title="Set up the group wallet"
    description="Choose how much each person pays, and when."
    className="wide"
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
      "We couldn’t set up the wallet. Try again.",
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
      className="mt-6 flex flex-col gap-7"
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
            className="min-w-0 flex flex-col gap-5"
          >
            <div className="flex items-baseline justify-between gap-3">
              <p id="setup-who-pays" className="o-label">
                Who pays in?
              </p>
              <p className="o-hint">
                {plural(values.required.length, "person", "people")}
              </p>
            </div>
            <WhoPaysList
              trip={trip}
              required={values.required}
              error={errors.required}
              disabled={pending}
              onChange={(ids) => setValue("required", ids)}
            />
            <p className="o-hint mt-2">
              Turn someone off and we won’t ask them for a share. They can still
              chip in.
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
                label="Co-organisers can spend up to"
                hint="In one go, from the wallet. Leave it empty for no limit."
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

      <div className="o-foot">
        <Button type="submit" isLoading={pending}>
          {step === 1
            ? "Next, when they pay"
            : step === 2
              ? "Next, check it over"
              : "Turn on the wallet"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => (step === 1 ? onClose() : setStep(step - 1))}
        >
          {step === 1 ? "Cancel" : "Back"}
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
      className="rounded-(--r) bg-(--raise) px-5 py-4"
    >
      <p className="font-semibold">
        {values.mode === "custom"
          ? "Someone paying the usual share pays"
          : "So each person pays"}
      </p>
      <Lines
        rows={rows.map((row) => ({
          label: `By ${formatWeekdayDate(row.dueDate)}`,
          value: formatMoney(amountOf(row.amount), trip.currency),
        }))}
      />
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
    <div className="flex flex-col gap-7">
      <ReviewSection
        title="How much"
        onEdit={() => onEdit(1)}
        rows={[
          {
            label: "Each person pays",
            value: custom ? `Usually ${money(perPerson)}` : money(perPerson),
          },
          {
            label: "Who pays",
            value:
              listNames(
                payers.map((m) => shortName(m.name)),
                4,
              ) || "Nobody yet",
          },
          {
            label: "Adds up to",
            value: `${money(target)} from ${plural(payers.length + undecided.length, "person", "people")}`,
          },
        ]}
      />
      <ReviewSection
        title="When"
        onEdit={() => onEdit(2)}
        rows={[
          ...values.schedule.map((row) => ({
            label: `${row.label}, by ${row.dueDate ? formatWeekdayDate(row.dueDate) : "no date yet"}`,
            value: money(amountOf(row.amount)),
          })),
          {
            label: "Charge people when it’s due",
            value: values.autoCharge ? "On" : "Off",
          },
          {
            label: "Remind people for me",
            value: values.autoReminders ? "On" : "Off",
          },
        ]}
      />
      <ReviewSection
        title="Spending from it"
        rows={[
          {
            label: "You say yes to bookings over",
            value:
              trip.approvalThreshold === null
                ? "Not set"
                : money(trip.approvalThreshold),
          },
          ...(spendLimit
            ? []
            : [
                {
                  label: "Co-organisers can spend up to",
                  value: limit === null ? "No limit" : money(limit),
                },
              ]),
          {
            label: "Currencies people can pay in",
            value: trip.currencies.join(", "),
          },
        ]}
      >
        {spendLimit && <div className="mt-4">{spendLimit}</div>}
      </ReviewSection>
      <p className="o-hint">You can change any of this later.</p>
    </div>
  );
};

const ReviewSection = ({
  title,
  onEdit,
  rows,
  children,
}: {
  title: string;
  onEdit?: () => void;
  rows: { label: string; value: string }[];
  children?: ReactNode;
}) => (
  <section>
    <div className="flex items-baseline justify-between gap-3">
      <h3 className="text-lg font-bold tracking-[-0.02em]">{title}</h3>
      {onEdit && (
        <button type="button" onClick={onEdit} className={textLinkClass}>
          Change<span className="sr-only"> {title.toLowerCase()}</span>
        </button>
      )}
    </div>
    <Lines rows={rows} />
    {children}
  </section>
);

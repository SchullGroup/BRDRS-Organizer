import { useRef, useState } from "react";
import type { z } from "zod";
import { Field, inputClass } from "@/components/form/Field";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { AffixInput } from "@/components/form/AffixInput";
import { ToggleRow } from "@/components/form/ToggleRow";
import { useAction } from "@/hooks/useAction";
import { useKeepTyped } from "@/hooks/useKeepTyped";
import { useCoverUpload } from "@/hooks/useCoverUpload";
import { useZodForm } from "@/hooks/useZodForm";
import {
  CURRENCY_SYMBOLS,
  formatDateRange,
  formatLongDate,
  formatMoney,
  groupDigits,
  onlyDigits,
  startOfToday,
  toISODate,
} from "@/components/format";
import {
  depositSchedule,
  tripDetailsSchema,
  tripDraftSchema,
  tripFormSchema,
  type TripDraftOutput,
  type TripFormOutput,
  type TripFormValues,
} from "@/lib/schemas/trip";
import { Lines, PickOne } from "@/kit/kit";
import type { TripInput } from "@/services/trips";
import {
  CoverUpload,
  CurrencyField,
  DestinationField,
  PayInField,
} from "./TripFields";
import { TripPhoto } from "./TripPhoto";
import { TripStepper } from "./TripStepper";

/** The fields on the first step; everything else is on the second. */
const DETAILS_FIELDS: PropertyKey[] = [
  "name",
  "destination",
  "startDate",
  "endDate",
  "coverImage",
  "note",
] satisfies (keyof TripFormValues)[];

export type SaveKind = "draft" | "trip";

interface TripFormProps {
  title: string;
  description: string;
  initial: TripFormValues;
  /** The cover image the trip already has. */
  initialCoverUrl?: string;
  submitLabel: string;
  /** Shown when submitting fails without a message of its own. */
  submitError: string;
  /** Saves the trip and moves on. "trip" means everything is filled in. */
  onSave: (input: TripInput, kind: SaveKind) => Promise<void>;
  onCancel: () => void;
  /** The step to open on: 2 when the details are already settled. */
  initialStep?: 1 | 2;
}

/**
 * Steps 1 and 2 of setting up a trip: its details, then its budget and rules.
 * Step 3, inviting people, is its own page once the trip is saved.
 */
export const TripForm = ({
  title,
  description,
  initial,
  initialCoverUrl,
  submitLabel,
  submitError,
  onSave,
  onCancel,
  initialStep = 1,
}: TripFormProps) => {
  const { values, errors, setValue, validate } =
    useZodForm<TripFormValues>(initial);
  const [step, setStep] = useState<1 | 2>(initialStep);
  /** The heading of the step on show, to move focus to when it changes. */
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const { error, run } = useAction();
  const [saving, setSaving] = useState<SaveKind | null>(null);
  const [untouched] = useState(() => JSON.stringify(initial));
  const { ask } = useKeepTyped(!saving && JSON.stringify(values) !== untouched);
  const today = toISODate(startOfToday());
  const { currency } = values;
  const symbol = CURRENCY_SYMBOLS[currency];
  const parts = depositSchedule({
    budgetPerPerson: Number(values.budgetPerPerson) || null,
    deposit: Number(values.deposit) || null,
    rsvpDeadline: values.rsvpDeadline || null,
    startDate: values.startDate || null,
  });

  const cover = useCoverUpload(initialCoverUrl, (file) =>
    setValue("coverImage", file),
  );

  const goTo = (next: 1 | 2) => {
    setStep(next);
    requestAnimationFrame(() => stepHeading.current?.focus());
  };

  /**
   * Checks the whole form. If what's wrong is on the other step, goes there,
   * and the first field with an error gets focus.
   */
  const check = <O,>(schema: z.ZodType<O, unknown>) => {
    const data = validate(schema);
    if (!data) {
      const issues = schema.safeParse(values).error?.issues ?? [];
      const onDetails = issues.some((issue) =>
        DETAILS_FIELDS.includes(issue.path[0] as PropertyKey),
      );
      setStep(onDetails ? 1 : 2);
    }
    return data;
  };

  const save = async (
    data: TripFormOutput | TripDraftOutput | null,
    kind: SaveKind,
  ) => {
    if (!data || saving) return;
    const { coverImage, ...rest } = data;
    setSaving(kind);
    await run(
      async () =>
        onSave({ ...rest, coverImageUrl: await cover.url(coverImage) }, kind),
      kind === "draft" ? "We couldn’t save the draft. Try again." : submitError,
    );
    setSaving(null);
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (step === 1) {
          if (validate(tripDetailsSchema)) goTo(2);
        } else {
          void save(check(tripFormSchema), "trip");
        }
      }}
      className="k-page"
    >
      <PageHeader
        title={title}
        description={description}
        actions={
          <Button
            type="button"
            variant="outline"
            isLoading={saving === "draft"}
            disabled={saving !== null}
            onClick={() => void save(check(tripDraftSchema), "draft")}
          >
            Save as a draft
          </Button>
        }
      />

      <TripStepper current={step} />
      <FormAlert message={error} />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)] xl:gap-8">
        <div className="grid min-w-0 gap-5">
          {step === 1 ? (
            <section aria-labelledby="trip-details-title" className={stepClass}>
              <h2
                ref={stepHeading}
                id="trip-details-title"
                tabIndex={-1}
                className="text-[24px] font-bold focus:outline-none"
              >
                Tell us about the trip
              </h2>

              <Field label="Trip name" error={errors.name}>
                {(control) => (
                  <input
                    {...control}
                    data-field="name"
                    value={values.name}
                    onChange={(e) => setValue("name", e.target.value)}
                    placeholder="Detty December squad"
                    autoComplete="off"
                    className={inputClass}
                  />
                )}
              </Field>

              <DestinationField
                value={values.destination}
                error={errors.destination}
                onChange={(place) => setValue("destination", place)}
              />

              <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
                <Field label="First day" error={errors.startDate}>
                  {(control) => (
                    <input
                      {...control}
                      data-field="startDate"
                      type="date"
                      min={today}
                      value={values.startDate}
                      onChange={(e) => setValue("startDate", e.target.value)}
                      className={inputClass}
                    />
                  )}
                </Field>
                <Field label="Last day" error={errors.endDate}>
                  {(control) => (
                    <input
                      {...control}
                      data-field="endDate"
                      type="date"
                      min={values.startDate || today}
                      value={values.endDate}
                      onChange={(e) => setValue("endDate", e.target.value)}
                      className={inputClass}
                    />
                  )}
                </Field>
              </div>

              <CoverUpload
                file={values.coverImage}
                preview={cover.preview}
                error={errors.coverImage}
                onChange={cover.change}
              />

              <Field label="A note for everyone (optional)" error={errors.note}>
                {(control) => (
                  <textarea
                    {...control}
                    data-field="note"
                    rows={3}
                    value={values.note}
                    onChange={(e) => setValue("note", e.target.value)}
                    placeholder="Where you’re staying, what to bring, what you can’t wait for."
                    className={inputClass}
                  />
                )}
              </Field>
            </section>
          ) : (
            <section aria-labelledby="budget-title" className={stepClass}>
              <h2
                ref={stepHeading}
                id="budget-title"
                tabIndex={-1}
                className="text-[24px] font-bold focus:outline-none"
              >
                Money and rules
              </h2>

              <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
                <CurrencyField
                  value={currency}
                  hint="You can’t change this once people have paid"
                  onChange={(next) => {
                    setValue("currencies", [
                      next,
                      ...values.currencies.filter(
                        (c) => c !== next && c !== currency,
                      ),
                    ]);
                    setValue("currency", next);
                  }}
                />
                <Field label="Room for" error={errors.maxGroupSize}>
                  {(control) => (
                    <AffixInput
                      {...control}
                      data-field="maxGroupSize"
                      suffix="people"
                      inputMode="numeric"
                      placeholder="12"
                      value={values.maxGroupSize}
                      onChange={(v) =>
                        setValue("maxGroupSize", onlyDigits(v).slice(0, 3))
                      }
                    />
                  )}
                </Field>
                <Field
                  label="Each person pays"
                  hint="People see this on the invite"
                  error={errors.budgetPerPerson}
                >
                  {(control) => (
                    <AffixInput
                      {...control}
                      data-field="budgetPerPerson"
                      prefix={symbol}
                      inputMode="numeric"
                      placeholder="200,000"
                      value={groupDigits(values.budgetPerPerson)}
                      onChange={(v) =>
                        setValue("budgetPerPerson", onlyDigits(v))
                      }
                    />
                  )}
                </Field>
                <Field
                  label="Deposit to hold a place (optional)"
                  hint="Part of what they pay, not on top"
                  error={errors.deposit}
                >
                  {(control) => (
                    <AffixInput
                      {...control}
                      data-field="deposit"
                      prefix={symbol}
                      inputMode="numeric"
                      value={groupDigits(values.deposit)}
                      onChange={(v) => setValue("deposit", onlyDigits(v))}
                    />
                  )}
                </Field>
                <Field
                  label="Answers in by"
                  hint="The last day people can say if they’re going"
                  error={errors.rsvpDeadline}
                >
                  {(control) => (
                    <input
                      {...control}
                      data-field="rsvpDeadline"
                      type="date"
                      min={today}
                      max={values.startDate || undefined}
                      value={values.rsvpDeadline}
                      onChange={(e) => setValue("rsvpDeadline", e.target.value)}
                      className={inputClass}
                    />
                  )}
                </Field>
              </div>

              {Number(values.deposit) > 0 && (
                <div className="grid gap-3">
                  <span className="k-legend">If someone pulls out</span>
                  <PickOne
                    label="What happens to a deposit"
                    value={values.depositBack ? "back" : "keep"}
                    onPick={(x) => setValue("depositBack", x === "back")}
                    items={[
                      {
                        id: "back",
                        title: "They get their deposit back",
                        note: "As long as it’s before the rest is due",
                      },
                      {
                        id: "keep",
                        title: "The deposit isn’t returned",
                        note: "It stays with the trip. Good when you’ve already booked something with it.",
                      },
                    ]}
                  />
                  <p className="o-hint">
                    It’s up to you. Everyone sees this before they pay.
                  </p>
                </div>
              )}

              {parts && (
                <div className="rounded-(--r) bg-(--raise) px-5 py-4">
                  <p className="font-semibold">So each person pays</p>
                  <Lines
                    rows={parts.map((part) => ({
                      label: `${part.label}, by ${formatLongDate(part.dueDate)}`,
                      value: formatMoney(part.amount, currency),
                    }))}
                  />
                  <p className="o-hint mt-2">
                    Change the dates or split it further in the group wallet.
                  </p>
                </div>
              )}

              <PayInField
                own={currency}
                value={values.currencies}
                error={errors.currencies}
                onChange={(currencies) => setValue("currencies", currencies)}
              />

              <div className="flex flex-col gap-6">
                <ToggleRow
                  label="Check people before they join"
                  description="Anyone with the link asks first, and you say yes or no"
                  checked={values.approveJoinRequests}
                  onChange={(v) => setValue("approveJoinRequests", v)}
                />
                <ToggleRow
                  label="Co-organisers can change the money settings"
                  description="When it’s off, only you can"
                  checked={values.coOrganizersEditMoney}
                  onChange={(v) => setValue("coOrganizersEditMoney", v)}
                />
                <ToggleRow
                  label="Trusted contacts"
                  description="People on the trip are each other’s safety contacts until it ends"
                  checked={values.trustedContacts}
                  onChange={(v) => setValue("trustedContacts", v)}
                />
              </div>
            </section>
          )}

          <div className="k-acts">
            {step === 1 ? (
              <>
                <Button type="submit">Carry on</Button>
                <Button type="button" variant="ghost" onClick={onCancel}>
                  Cancel
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="submit"
                  isLoading={saving === "trip"}
                  disabled={saving !== null}
                >
                  {submitLabel}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving !== null}
                  onClick={() => goTo(1)}
                >
                  Back
                </Button>
              </>
            )}
          </div>
        </div>
        <InvitePreview values={values} cover={cover.preview} />
      </div>
      {ask}
    </form>
  );
};

const stepClass = "k-card flex min-w-0 flex-col gap-6";

/** What the invite will say, filled in as the form is. */
const InvitePreview = ({
  values,
  cover,
}: {
  values: TripFormValues;
  cover: string | null;
}) => {
  const { currency } = values,
    budget = Number(values.budgetPerPerson),
    deposit = Number(values.deposit);
  const dates =
    values.startDate && values.endDate >= values.startDate
      ? formatDateRange(values.startDate, values.endDate)
      : null;
  return (
    <aside
      aria-label="What people will see"
      className="k-card flush sticky top-5 overflow-hidden max-lg:hidden"
    >
      <div className="relative isolate flex aspect-4/3 flex-col justify-end p-6 text-white">
        <TripPhoto
          trip={{ coverImageUrl: cover ?? undefined }}
          className="absolute inset-0 -z-10 size-full"
        />
        <span
          aria-hidden
          className="absolute inset-0 -z-10 bg-linear-to-t from-black/80 via-black/20 to-transparent"
        />
        <p className="font-display text-[30px] leading-[1.02] font-extrabold tracking-[-0.045em] text-balance wrap-anywhere">
          {values.name.trim() || "Your trip’s name"}
        </p>
      </div>
      <div className="grid gap-4 p-6">
        <p className="text-(--soft)">
          {values.destination
            ? `You’re invited to a trip to ${values.destination}.`
            : "This is what people will see when you invite them."}
        </p>
        <Lines
          rows={[
            { label: "When", value: dates ?? "Pick your dates" },
            ...(budget > 0
              ? [
                  {
                    label: "Each person pays",
                    value: formatMoney(budget, currency),
                  },
                ]
              : []),
            ...(deposit > 0 && deposit < budget
              ? [
                  {
                    label: "To hold a place",
                    value: formatMoney(deposit, currency),
                  },
                  {
                    label: "If they pull out",
                    value: values.depositBack
                      ? "Deposit returned"
                      : "Deposit not returned",
                  },
                ]
              : []),
          ]}
        />
        {values.note.trim() && (
          <p className="line-clamp-5 text-[15px] whitespace-pre-line text-(--soft)">
            {values.note}
          </p>
        )}
      </div>
    </aside>
  );
};

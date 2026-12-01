import { useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { z } from "zod";
import { Chip, Field, inputClass } from "@/components/form/Field";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { AffixInput } from "@/components/form/AffixInput";
import { ToggleRow } from "@/components/form/ToggleRow";
import { useAction } from "@/hooks/useAction";
import { useCoverUpload } from "@/hooks/useCoverUpload";
import { useZodForm } from "@/hooks/useZodForm";
import {
  CURRENCY_SYMBOLS,
  groupDigits,
  onlyDigits,
  startOfToday,
  toISODate,
} from "@/lib/format";
import {
  tripDetailsSchema,
  tripDraftSchema,
  tripFormSchema,
  type TripDraftOutput,
  type TripFormOutput,
  type TripFormValues,
} from "@/lib/schemas/trip";
import { cn } from "@/lib/utils";
import type { TripInput } from "@/services/trips";
import { CURRENCIES, type Currency } from "@/types/trip";
import { CoverUpload, DestinationPicker } from "./TripFields";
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
  /** What the amounts are in. */
  currency: Currency;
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
  currency,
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
  const today = toISODate(startOfToday());
  const symbol = CURRENCY_SYMBOLS[currency];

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
      kind === "draft" ? "We couldn't save the draft. Try again." : submitError,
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
          void save(check(tripFormSchema(currency)), "trip");
        }
      }}
      className="flex flex-col gap-6"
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
            Save draft
          </Button>
        }
      />

      <TripStepper current={step} />
      <FormAlert message={error} />

      {step === 1 ? (
        <section aria-labelledby="trip-details-title" className={stepClass}>
          <h2
            ref={stepHeading}
            id="trip-details-title"
            tabIndex={-1}
            className="font-semibold text-slate-900 focus:outline-none"
          >
            Trip details
          </h2>

          <Field label="Trip name" error={errors.name}>
            {(control) => (
              <input
                {...control}
                data-field="name"
                value={values.name}
                onChange={(e) => setValue("name", e.target.value)}
                placeholder="e.g. Detty December Squad"
                autoComplete="off"
                className={inputClass}
              />
            )}
          </Field>

          <DestinationPicker
            value={values.destination}
            error={errors.destination}
            onChange={(city) => setValue("destination", city)}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start date" error={errors.startDate}>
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
            <Field label="End date" error={errors.endDate}>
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

          <Field label="Note to travelers" error={errors.note}>
            {(control) => (
              <textarea
                {...control}
                data-field="note"
                rows={3}
                value={values.note}
                onChange={(e) => setValue("note", e.target.value)}
                placeholder="What's the plan? Where you're staying, highlights, what to bring."
                className={cn(inputClass, "h-auto resize-y py-2.5")}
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
            className="font-semibold text-slate-900 focus:outline-none"
          >
            Budget & guardrails
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Budget per person"
              hint="Shown on the invite"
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
                  onChange={(v) => setValue("budgetPerPerson", onlyDigits(v))}
                />
              )}
            </Field>
            <Field label="Max group size" error={errors.maxGroupSize}>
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
              label="RSVP deadline"
              hint="The last day invitees can say if they're going"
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
            <Field
              label="Approval needed above"
              hint="Bookings over this need you"
              error={errors.approvalThreshold}
            >
              {(control) => (
                <AffixInput
                  {...control}
                  data-field="approvalThreshold"
                  prefix={symbol}
                  inputMode="numeric"
                  placeholder="50,000"
                  value={groupDigits(values.approvalThreshold)}
                  onChange={(v) => setValue("approvalThreshold", onlyDigits(v))}
                />
              )}
            </Field>
          </div>

          <Field
            group
            label="Accepted currencies"
            hint={`Members pay in their currency, the wallet converts to ${currency}`}
            error={errors.currencies}
          >
            {() => (
              <div className="flex flex-wrap gap-2">
                {CURRENCIES.map((currency, index) => {
                  const selected = values.currencies.includes(currency);
                  return (
                    <Chip
                      key={currency}
                      data-field={index === 0 ? "currencies" : undefined}
                      selected={selected}
                      onClick={() =>
                        setValue(
                          "currencies",
                          selected
                            ? values.currencies.filter((c) => c !== currency)
                            : [...values.currencies, currency],
                        )
                      }
                    >
                      {currency}
                    </Chip>
                  );
                })}
              </div>
            )}
          </Field>

          <div className="flex flex-col gap-4 border-t border-slate-200 pt-4">
            <ToggleRow
              label="Approve join requests"
              description="People with the link ask to join, you approve"
              checked={values.approveJoinRequests}
              onChange={(v) => setValue("approveJoinRequests", v)}
            />
            <ToggleRow
              label="Allow co-organizers to edit money settings"
              description="Otherwise only you can change the wallet"
              checked={values.coOrganizersEditMoney}
              onChange={(v) => setValue("coOrganizersEditMoney", v)}
            />
            <ToggleRow
              label="Trusted contacts for the trip"
              description="Members become each other's safety contacts until the trip ends"
              checked={values.trustedContacts}
              onChange={(v) => setValue("trustedContacts", v)}
            />
          </div>
        </section>
      )}

      <div className="flex w-full max-w-3xl flex-wrap justify-end gap-3">
        {step === 1 ? (
          <>
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit">
              Next <ArrowRight aria-hidden className="size-4" />
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              disabled={saving !== null}
              onClick={() => goTo(1)}
            >
              Back
            </Button>
            <Button
              type="submit"
              isLoading={saving === "trip"}
              disabled={saving !== null}
            >
              {submitLabel}
            </Button>
          </>
        )}
      </div>
    </form>
  );
};

const stepClass =
  "flex w-full max-w-3xl flex-col gap-4 rounded-xl border border-slate-200 p-4 sm:p-5";

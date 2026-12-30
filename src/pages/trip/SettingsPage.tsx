import { useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { Users } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field, inputClass } from "@/components/form/Field";
import { ToggleRow } from "@/components/form/ToggleRow";
import { PageHeader } from "@/components/PageHeader";
import { SaveBar } from "@/components/SaveBar";
import { FormAlert } from "@/components/ui/FormAlert";
import { textLinkClass } from "@/components/ui/link-styles";
import { SectionCard } from "@/components/ui/SectionCard";
import { RSVP_SECTION, tripPath } from "@/config/navigation";
import { useAction } from "@/hooks/useAction";
import { useCoverUpload } from "@/hooks/useCoverUpload";
import { useZodForm } from "@/hooks/useZodForm";
import {
  CURRENCY_SYMBOLS,
  groupDigits,
  onlyDigits,
  startOfToday,
  toISODate,
} from "@/components/format";
import {
  sameTripValues,
  tripFormValues,
  tripSettingsSchema,
  type TripFormValues,
} from "@/lib/schemas/trip";
import { canChangeMoney } from "@/lib/trip-stats";
import { Notice, RowLink } from "@/kit/kit";
import { toast } from "@/kit/toast";
import {
  CoverUpload,
  CurrencyField,
  DepositFields,
  DestinationField,
  PayInField,
} from "@/pages/trips/TripFields";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";
import { useTripOutlet } from "./trip-outlet";
import { TripEndCard } from "./TripEndActions";

/** Why the trip's settings can't be changed, or null when they can. */
function lockedReason(trip: Trip) {
  if (trip.status === "collecting") return null;
  return trip.status === "cancelled"
    ? "This trip was cancelled"
    : "This trip is closed";
}

export const SettingsPage = () => {
  const trip = useTripOutlet();
  const { hash } = useLocation();
  const [saves, setSaves] = useState(0);

  // "Change deadline" on Members lands on the deadline itself.
  useEffect(() => {
    if (hash !== `#${RSVP_SECTION}`) return;
    const field = document.querySelector<HTMLElement>(
      '[data-field="rsvpDeadline"]',
    );
    field?.scrollIntoView({ block: "center" });
    field?.focus({ preventScroll: true });
  }, [hash]);

  // A draft is finished, and its settings changed, from its own form.
  if (trip.status === "draft") {
    return <Navigate to={tripPath(trip.id, "edit")} replace />;
  }

  return (
    <SettingsForm
      // A new form after each save, filled in from what was saved.
      key={`${trip.id}-${saves}`}
      trip={trip}
      onSaved={() => {
        setSaves((n) => n + 1);
        toast("Changes saved");
      }}
    />
  );
};

const SettingsForm = ({
  trip,
  onSaved,
}: {
  trip: Trip;
  onSaved: () => void;
}) => {
  const { saveTrip } = useTrips();
  const { pending, error, run } = useAction();
  const latest = tripFormValues(trip);
  const [base, setBase] = useState(latest);
  const { values, errors, setValue, setValues, validate } =
    useZodForm<TripFormValues>(latest);
  const cover = useCoverUpload(trip.coverImageUrl, (file) =>
    setValue("coverImage", file),
  );

  // Follow changes made elsewhere, unless there are edits here to lose.
  if (!sameTripValues(base, latest)) {
    if (sameTripValues(values, base)) setValues(latest);
    setBase(latest);
  }

  const locked = lockedReason(trip);
  const dirty =
    !sameTripValues(values, latest) ||
    values.coverImage !== null ||
    cover.removed;
  const disabled = !!locked || pending;

  const submit = async () => {
    const data = validate(tripSettingsSchema(base, trip));
    if (!data) return;
    const { coverImage, ...rest } = data;
    const done = await run(
      async () =>
        saveTrip(trip, {
          ...rest,
          coverImageUrl: await cover.url(coverImage),
        }),
      "We couldn’t save the settings. Try again.",
    );
    if (done) onSaved();
  };

  return (
    <div className="k-page">
      <PageHeader
        title="Trip settings"
        description="The basics, who can join, and the rules about money."
      />

      {locked && (
        <Notice title={locked}>
          You can read its settings, but not change them.
        </Notice>
      )}
      <FormAlert message={error} />

      <form
        id="trip-settings"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <fieldset
          disabled={disabled}
          className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]"
        >
          <DetailsCard
            values={values}
            errors={errors}
            setValue={setValue}
            coverPreview={cover.preview}
            onCover={cover.change}
            disabled={disabled}
          />
          <div className="grid min-w-0 gap-5">
            <RsvpCard
              trip={trip}
              values={values}
              errors={errors}
              setValue={setValue}
            />
            <MoneyCard
              trip={trip}
              values={values}
              errors={errors}
              setValue={setValue}
            />
          </div>
        </fieldset>
      </form>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <SectionCard flush>
          <RowLink
            to={`/trips/${trip.id}/team`}
            icon={<Users aria-hidden />}
            title="Co-organisers"
            note="Share the work, and choose what each person can do"
          />
        </SectionCard>
        <TripEndCard trip={trip} />
      </div>

      <SaveBar
        show={dirty && !locked}
        form="trip-settings"
        pending={pending}
        onUndo={() => {
          cover.reset();
          setValues(latest);
        }}
      />
    </div>
  );
};

type SetValue = <K extends keyof TripFormValues>(
  key: K,
  value: TripFormValues[K],
) => void;

interface CardProps {
  values: TripFormValues;
  errors: Partial<Record<keyof TripFormValues, string>>;
  setValue: SetValue;
}

const cardClass = "flex flex-col gap-6";

const DetailsCard = ({
  values,
  errors,
  setValue,
  coverPreview,
  onCover,
  disabled,
}: CardProps & {
  coverPreview: string | null;
  onCover: (file: File | null) => void;
  disabled: boolean;
}) => (
  <SectionCard title="The basics">
    <div className={cardClass}>
      <Field label="Trip name" error={errors.name}>
        {(control) => (
          <input
            {...control}
            data-field="name"
            value={values.name}
            onChange={(e) => setValue("name", e.target.value)}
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
              min={values.startDate || undefined}
              value={values.endDate}
              onChange={(e) => setValue("endDate", e.target.value)}
              className={inputClass}
            />
          )}
        </Field>
      </div>

      <CoverUpload
        file={values.coverImage}
        preview={coverPreview}
        error={errors.coverImage}
        disabled={disabled}
        onChange={onCover}
      />

      <Field label="A note for everyone (optional)" error={errors.note}>
        {(control) => (
          <textarea
            {...control}
            data-field="note"
            rows={4}
            value={values.note}
            onChange={(e) => setValue("note", e.target.value)}
            placeholder="Where you’re staying, what to bring, what you can’t wait for."
            className={inputClass}
          />
        )}
      </Field>
    </div>
  </SectionCard>
);

const RsvpCard = ({
  trip,
  values,
  errors,
  setValue,
}: CardProps & { trip: Trip }) => {
  const today = toISODate(startOfToday());
  const people = trip.members.length;
  return (
    <SectionCard id={RSVP_SECTION} title="Who can join">
      <div className={cardClass}>
        <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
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
          <Field
            label="Room for"
            hint={`${people} on the trip so far`}
            error={errors.maxGroupSize}
          >
            {(control) => (
              <AffixInput
                {...control}
                data-field="maxGroupSize"
                suffix="people"
                inputMode="numeric"
                value={values.maxGroupSize}
                onChange={(v) =>
                  setValue("maxGroupSize", onlyDigits(v).slice(0, 3))
                }
              />
            )}
          </Field>
        </div>

        <div className="flex flex-col gap-6">
          <ToggleRow
            label="Check people before they join"
            description={
              values.approveJoinRequests || !trip.joinRequests.length
                ? "Anyone with the link asks first, and you say yes or no"
                : "Anyone with the link can join. People who’ve already asked still need an answer from you."
            }
            checked={values.approveJoinRequests}
            onChange={(v) => setValue("approveJoinRequests", v)}
          />
          <ToggleRow
            label="Trusted contacts"
            description="People on the trip are each other’s safety contacts until it ends"
            checked={values.trustedContacts}
            onChange={(v) => setValue("trustedContacts", v)}
          />
        </div>
      </div>
    </SectionCard>
  );
};

const MoneyCard = ({
  trip,
  values,
  errors,
  setValue,
}: CardProps & { trip: Trip }) => {
  const symbol = CURRENCY_SYMBOLS[values.currency];
  // Amounts aren't converted, so it only changes while there are none.
  const priced =
    !!trip.wallet || trip.splits.length > 0 || trip.figures.collected > 0;
  const organizer = trip.myRole === "organizer";
  // The backend refuses co-organizers' money changes unless they're allowed.
  const moneyLocked = !canChangeMoney(trip);
  // With a wallet, the share goes with its payment schedule, so it's
  // changed there.
  const budgetHint = trip.wallet ? (
    <>
      Change it in the{" "}
      <Link to={tripPath(trip.id, "wallet")} className={textLinkClass}>
        group wallet
      </Link>
    </>
  ) : (
    "People see this on the invite"
  );

  return (
    <SectionCard title="Money">
      <div className={cardClass}>
        {moneyLocked && (
          <Notice title="Only the organiser can change these">
            They can let co-organisers do it too.
          </Notice>
        )}
        <CurrencyField
          value={values.currency}
          disabled={priced || moneyLocked}
          hint={
            priced
              ? "Fixed now that people have amounts to pay"
              : "Fixed once the group wallet is on"
          }
          onChange={(next) => {
            setValue("currencies", [
              next,
              ...values.currencies.filter(
                (c) => c !== next && c !== values.currency,
              ),
            ]);
            setValue("currency", next);
          }}
        />
        <Field
          label="Each person pays"
          hint={budgetHint}
          error={errors.budgetPerPerson}
        >
          {(control) => (
            <AffixInput
              {...control}
              data-field="budgetPerPerson"
              prefix={symbol}
              inputMode="numeric"
              disabled={!!trip.wallet || moneyLocked}
              value={groupDigits(values.budgetPerPerson)}
              onChange={(v) => setValue("budgetPerPerson", onlyDigits(v))}
            />
          )}
        </Field>
        <DepositFields
          values={values}
          errors={errors}
          setValue={setValue}
          disabled={moneyLocked || !!lockedReason(trip)}
          trip={trip}
        />
        {!trip.wallet && !!Number(values.deposit) && (
          <Notice title="Saving this turns on the group wallet">
            It’s where people pay the deposit, and the rest after it.
          </Notice>
        )}

        <PayInField
          own={values.currency}
          value={values.currencies}
          error={errors.currencies}
          disabled={moneyLocked}
          onChange={(currencies) => setValue("currencies", currencies)}
        />

        <ToggleRow
          label="Co-organisers can change these too"
          description={
            organizer
              ? "When it’s off, only you can"
              : "Only the organiser can change this"
          }
          disabled={!organizer}
          checked={values.coOrganizersEditMoney}
          onChange={(v) => setValue("coOrganizersEditMoney", v)}
        />
        <Field
          label="Ask me before co-organisers book anything over"
          hint="They can book anything cheaper on their own. Leave it empty for no limit."
          error={errors.approvalThreshold}
        >
          {(control) => (
            <AffixInput
              {...control}
              data-field="approvalThreshold"
              prefix={symbol}
              inputMode="numeric"
              disabled={moneyLocked}
              value={groupDigits(values.approvalThreshold)}
              onChange={(v) => setValue("approvalThreshold", onlyDigits(v))}
            />
          )}
        </Field>
      </div>
    </SectionCard>
  );
};

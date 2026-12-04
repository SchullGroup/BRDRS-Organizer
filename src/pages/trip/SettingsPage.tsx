import { useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { AffixInput } from "@/components/form/AffixInput";
import { Chip, Field, inputClass } from "@/components/form/Field";
import { ToggleRow } from "@/components/form/ToggleRow";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/Button";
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
} from "@/lib/format";
import {
  sameTripValues,
  tripFormValues,
  tripSettingsSchema,
  type TripFormValues,
} from "@/lib/schemas/trip";
import { canChangeMoney } from "@/lib/trip-stats";
import { cn } from "@/lib/utils";
import { CoverUpload, DestinationPicker } from "@/pages/trips/TripFields";
import { useTrips } from "@/stores/trips-context";
import { CURRENCIES, type Trip } from "@/types/trip";
import { useTripOutlet } from "./trip-outlet";
import { TripEndCard } from "./TripEndActions";

/** Why the trip's settings can't be changed, or null when they can. */
function lockedReason(trip: Trip) {
  if (trip.status !== "collecting") {
    return `This trip is ${trip.status}, so its settings can't be changed.`;
  }
  return null;
}

export const SettingsPage = () => {
  const trip = useTripOutlet();
  const { hash } = useLocation();
  const [saved, setSaved] = useState({ text: "", count: 0 });

  useEffect(() => {
    if (!saved.text) return;
    const timer = setTimeout(
      () => setSaved((current) => ({ ...current, text: "" })),
      3000,
    );
    return () => clearTimeout(timer);
  }, [saved]);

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
      key={`${trip.id}-${saved.count}`}
      trip={trip}
      notice={saved.text}
      onSaved={() =>
        setSaved(({ count }) => ({ text: "Changes saved", count: count + 1 }))
      }
    />
  );
};

const SettingsForm = ({
  trip,
  notice,
  onSaved,
}: {
  trip: Trip;
  /** Says the last save worked. */
  notice: string;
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
    const data = validate(
      tripSettingsSchema(trip.currency, base, trip.members.length),
    );
    if (!data) return;
    const { coverImage, ...rest } = data;
    const done = await run(
      async () =>
        saveTrip(trip, {
          ...rest,
          coverImageUrl: await cover.url(coverImage),
        }),
      "We couldn't save the settings. Try again.",
    );
    if (done) onSaved();
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Trip settings"
        description="What the trip is, who can join, and its money rules"
        actions={
          <>
            <span
              role="status"
              className={notice ? "text-sm text-green-700" : "sr-only"}
            >
              {notice}
            </span>
            {dirty && !pending && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  cover.reset();
                  setValues(latest);
                }}
              >
                Discard changes
              </Button>
            )}
            <Button
              type="submit"
              form="trip-settings"
              disabled={!dirty || !!locked}
              isLoading={pending}
            >
              Save changes
            </Button>
          </>
        }
      />

      {locked && (
        <p className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600">
          {locked}
        </p>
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
          <div className="flex min-w-0 flex-col gap-5">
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

      <TripEndCard trip={trip} />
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

const cardClass = "flex flex-col gap-4";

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
  <SectionCard title="Trip details">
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

      <Field label="Note to travelers" error={errors.note}>
        {(control) => (
          <textarea
            {...control}
            data-field="note"
            rows={4}
            value={values.note}
            onChange={(e) => setValue("note", e.target.value)}
            placeholder="What's the plan? Where you're staying, highlights, what to bring."
            className={cn(inputClass, "h-auto resize-y py-2.5")}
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
    <SectionCard id={RSVP_SECTION} title="RSVP & joining">
      <div className={cardClass}>
        <div className="grid gap-4 sm:grid-cols-2">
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
            label="Max group size"
            hint={`${people} on the trip now`}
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

        <div className="flex flex-col gap-4 border-t border-slate-200 pt-4">
          <ToggleRow
            label="Approve join requests"
            description={
              values.approveJoinRequests || !trip.joinRequests.length
                ? "People with the link ask to join, and you approve them"
                : "Anyone with the link joins. Requests already sent still need an answer on Members."
            }
            checked={values.approveJoinRequests}
            onChange={(v) => setValue("approveJoinRequests", v)}
          />
          <ToggleRow
            label="Trusted contacts for the trip"
            description="Members become each other's safety contacts until the trip ends"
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
  const symbol = CURRENCY_SYMBOLS[trip.currency];
  const organizer = trip.myRole === "organizer";
  // The backend refuses co-organizers' money changes unless they're allowed.
  const moneyLocked = !canChangeMoney(trip);
  // With a wallet, the share goes with its payment schedule, so it's
  // changed there.
  const budgetHint = trip.wallet ? (
    <>
      Change it on{" "}
      <Link to={tripPath(trip.id, "wallet")} className={textLinkClass}>
        Group wallet
      </Link>
      , with the payment schedule
    </>
  ) : (
    "Shown on the invite"
  );

  return (
    <SectionCard
      title="Money"
      action={
        <span className="text-sm text-slate-500">
          Amounts in {trip.currency}
        </span>
      }
    >
      <div className={cardClass}>
        {moneyLocked && (
          <p className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600">
            Only the organizer can change these, unless they let co-organizers.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Budget per person"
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
          <Field
            label="Approval needed above"
            hint="Bookings over this need the organizer"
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

        <Field
          group
          label="Accepted currencies"
          hint={`Members pay in their currency, the wallet converts to ${trip.currency}`}
          error={errors.currencies}
        >
          {() => (
            <div className="flex flex-wrap gap-2">
              {CURRENCIES.map((currency, index) => {
                const selected = values.currencies.includes(currency);
                return (
                  <Chip
                    key={currency}
                    disabled={moneyLocked}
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

        <ToggleRow
          className="border-t border-slate-200 pt-4"
          label="Allow co-organizers to edit money settings"
          description={
            organizer
              ? "Otherwise only you can change the wallet"
              : "Only the organizer can change this"
          }
          disabled={!organizer}
          checked={values.coOrganizersEditMoney}
          onChange={(v) => setValue("coOrganizersEditMoney", v)}
        />
      </div>
    </SectionCard>
  );
};

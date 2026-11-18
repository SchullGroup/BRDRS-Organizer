import { X } from "lucide-react";
import { Chip, Field, inputClass } from "@/components/form/Field";
import { RadioOption } from "@/components/form/RadioOption";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useZodForm } from "@/hooks/useZodForm";
import { formatNaira, plural } from "@/lib/format";
import {
  paymentReminderSchema,
  type PaymentReminderValues,
} from "@/lib/schemas/bookings";
import { memberOwes } from "@/lib/trip-stats";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";

const CHANNELS = [
  { value: "push", label: "In-app push" },
  { value: "sms", label: "SMS" },
  { value: "email", label: "Email" },
] as const;

interface PaymentReminderDialogProps {
  trip: Trip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Who's on the "To" line when it opens. */
  memberIds: string[];
}

export const PaymentReminderDialog = ({
  trip,
  open,
  onOpenChange,
  memberIds,
}: PaymentReminderDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    title="Send a payment reminder"
    description="Only the people you pick will get it"
  >
    {/* Mounted only while open, so the form starts fresh each time. */}
    <ReminderForm
      trip={trip}
      memberIds={memberIds}
      onDone={() => onOpenChange(false)}
    />
  </Dialog>
);

const ReminderForm = ({
  trip,
  memberIds,
  onDone,
}: {
  trip: Trip;
  memberIds: string[];
  onDone: () => void;
}) => {
  const { sendPaymentReminders } = useTrips();
  const owing = trip.members.filter((m) => !m.isYou && memberOwes(trip, m) > 0);
  const { values, errors, setValue, validate } =
    useZodForm<PaymentReminderValues>({
      memberIds,
      channels: ["push", "sms"],
      message: `Hi {first name}, your share for ${trip.name} is {amount owed}. It was due {due date}. Tap Pay now to settle from your BRDRS Wallet or Card.`,
      cadence: "until-paid",
    });

  const recipients = trip.members.filter((m) =>
    values.memberIds.includes(m.id),
  );
  const allOwingSelected = owing.every((m) => values.memberIds.includes(m.id));

  const submit = () => {
    const data = validate(paymentReminderSchema);
    if (!data) return;
    sendPaymentReminders(trip.id, data);
    onDone();
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="mt-5 flex flex-col gap-5"
    >
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <span id="reminder-to" className="text-sm text-slate-700">
            To
          </span>
          {owing.length > 0 && !allOwingSelected && (
            <button
              type="button"
              onClick={() =>
                setValue("memberIds", [
                  ...new Set([...values.memberIds, ...owing.map((m) => m.id)]),
                ])
              }
              className="cursor-pointer text-sm font-semibold text-blue-600 hover:underline"
            >
              Select everyone who owes ({owing.length})
            </button>
          )}
        </div>
        <ul
          aria-labelledby="reminder-to"
          aria-describedby={errors.memberIds ? "reminder-to-error" : undefined}
          className={cn(
            "flex min-h-12 flex-wrap items-center gap-2 rounded-lg border p-2",
            errors.memberIds ? "border-red-500" : "border-slate-200",
          )}
        >
          {recipients.length ? (
            recipients.map((member) => {
              const owes = memberOwes(trip, member);
              return (
                <li
                  key={member.id}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 py-1 pl-1.5 pr-1 text-sm"
                >
                  <Avatar
                    name={member.name}
                    single
                    className="size-5 text-[10px]"
                  />
                  <span className="text-slate-900">{member.name}</span>
                  {owes > 0 && (
                    <span className="tabular-nums text-red-600">
                      {formatNaira(owes)}
                    </span>
                  )}
                  <button
                    type="button"
                    data-field={
                      member === recipients[0] ? "memberIds" : undefined
                    }
                    onClick={() =>
                      setValue(
                        "memberIds",
                        values.memberIds.filter((id) => id !== member.id),
                      )
                    }
                    className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="size-3.5" />
                    <span className="sr-only">Remove {member.name}</span>
                  </button>
                </li>
              );
            })
          ) : (
            <li className="px-1.5 text-sm text-slate-400">
              Nobody yet. Pick everyone who owes, or close and select people in
              the table.
            </li>
          )}
        </ul>
        {errors.memberIds && (
          <p id="reminder-to-error" className="text-xs text-red-600">
            {errors.memberIds}
          </p>
        )}
      </div>

      <Field group label="Send via" error={errors.channels}>
        {() => (
          <div className="flex flex-wrap gap-2">
            {CHANNELS.map((channel, index) => {
              const selected = values.channels.includes(channel.value);
              return (
                <Chip
                  key={channel.value}
                  data-field={index === 0 ? "channels" : undefined}
                  selected={selected}
                  onClick={() =>
                    setValue(
                      "channels",
                      selected
                        ? values.channels.filter((c) => c !== channel.value)
                        : [...values.channels, channel.value],
                    )
                  }
                >
                  {channel.label}
                </Chip>
              );
            })}
          </div>
        )}
      </Field>

      <Field
        label="Message"
        hint="Each person sees their own amount and a Pay now button"
        error={errors.message}
      >
        {(control) => (
          <textarea
            {...control}
            data-field="message"
            rows={3}
            value={values.message}
            onChange={(e) => setValue("message", e.target.value)}
            className={cn(inputClass, "h-auto resize-y py-2.5")}
          />
        )}
      </Field>

      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">How often</legend>
        <RadioOption
          name="cadence"
          value="once"
          checked={values.cadence === "once"}
          onChange={() => setValue("cadence", "once")}
          label="Send once, now"
          description="One reminder to each person"
        />
        <RadioOption
          name="cadence"
          value="until-paid"
          checked={values.cadence === "until-paid"}
          onChange={() => setValue("cadence", "until-paid")}
          label="Keep reminding until paid"
          description="Every 3 days, stops automatically when they pay"
        />
      </fieldset>

      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">
          {recipients.length
            ? `Send to ${plural(recipients.length, "member")}`
            : "Send"}
        </Button>
      </div>
    </form>
  );
};

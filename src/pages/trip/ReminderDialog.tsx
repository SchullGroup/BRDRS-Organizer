import { useState } from "react";
import { Eye, X } from "lucide-react";
import { Chip, Field, inputClass } from "@/components/form/Field";
import { RadioOption } from "@/components/form/RadioOption";
import { Select } from "@/components/form/Select";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import {
  formatMoney,
  formatWeekdayDate,
  plural,
  startOfToday,
  toISODate,
} from "@/lib/format";
import {
  REPEAT_DAYS,
  reminderSchema,
  type ReminderValues,
} from "@/lib/schemas/members";
import { isUnanswered, memberOwes, reminderCandidates } from "@/lib/trip-stats";
import { cn } from "@/lib/utils";
import type { ReminderKind, ReminderPreview } from "@/services/trips";
import { useTrips } from "@/stores/trips-context";
import type { Member, Trip } from "@/types/trip";

const CHANNELS = [
  { value: "push", label: "In-app push" },
  { value: "email", label: "Email" },
  { value: "sms", label: "SMS" },
] as const;

const COPY = {
  payment: {
    title: "Send a payment reminder",
    selectAll: "Select everyone who owes",
    hint: "{amount owed} is each person's own, splits included, and {due date} their next instalment's. They get a Pay now button.",
    repeat: "Keep reminding until paid",
    repeatDetail: (days: string) =>
      `Sends now, then every ${plural(Number(days), "day")} to anyone who still hasn't paid`,
  },
  rsvp: {
    title: "Ask people to answer the RSVP",
    selectAll: "Select everyone who hasn't answered",
    hint: "{deadline} is each person's RSVP date. Texts include the link to answer.",
    repeat: "Keep reminding until they answer",
    repeatDetail: (days: string) =>
      `Sends now, then every ${plural(Number(days), "day")} to anyone who still hasn't answered`,
  },
} satisfies Record<ReminderKind, unknown>;

function defaultMessage(trip: Trip, kind: ReminderKind) {
  if (kind === "payment") {
    return `Hi {first name}, you still owe {amount owed} for ${trip.name}. It's due {due date}. Tap Pay now to settle from your BRDRS Wallet.`;
  }
  return trip.rsvpDeadline
    ? `Hi {first name}, are you coming to ${trip.name}? Please answer the RSVP by {deadline} so we can plan.`
    : `Hi {first name}, are you coming to ${trip.name}? Please answer the RSVP so we can plan.`;
}

interface ReminderDialogProps {
  trip: Trip;
  kind: ReminderKind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Who's on the "To" line when it opens. */
  memberIds: string[];
  /** Called with how many people it went to. */
  onSent?: (sentTo: number) => void;
}

export const ReminderDialog = ({
  trip,
  kind,
  open,
  onOpenChange,
  memberIds,
  onSent,
}: ReminderDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    title={COPY[kind].title}
    description="Only the people you pick will get it"
  >
    {/* Mounted only while open, so the form starts fresh each time. */}
    <ReminderForm
      key={kind}
      trip={trip}
      kind={kind}
      memberIds={memberIds}
      onSent={onSent}
      onDone={() => onOpenChange(false)}
    />
  </Dialog>
);

const ReminderForm = ({
  trip,
  kind,
  memberIds,
  onSent,
  onDone,
}: {
  trip: Trip;
  kind: ReminderKind;
  memberIds: string[];
  onSent?: (sentTo: number) => void;
  onDone: () => void;
}) => {
  const { sendReminder, previewReminder } = useTrips();
  const { pending, error, run } = useAction();
  const previewing = useAction();
  const copy = COPY[kind];
  const candidates = reminderCandidates(trip, kind);
  const { values, errors, setValue, validate } = useZodForm<ReminderValues>({
    memberIds,
    channels: ["push", "email"],
    message: defaultMessage(trip, kind),
    repeat: false,
    everyDays: "3",
    stopOn: "",
  });
  /** Shown only while the form still matches what it previewed. */
  const [preview, setPreview] = useState<{
    of: ReminderValues;
    result: ReminderPreview;
  } | null>(null);
  const shownPreview = preview?.of === values ? preview.result : null;

  const recipients = trip.members.filter((m) =>
    values.memberIds.includes(m.id),
  );
  const allSelected = candidates.every((m) => values.memberIds.includes(m.id));

  const submit = async () => {
    const data = validate(reminderSchema(kind));
    if (!data) return;
    const sent = await run(
      async () => onSent?.(await sendReminder(trip.id, data)),
      "We couldn't send the reminder. Try again.",
    );
    if (sent) onDone();
  };

  const showPreview = async () => {
    const data = validate(reminderSchema(kind));
    if (!data) return;
    const of = values;
    await previewing.run(async () => {
      setPreview({ of, result: await previewReminder(trip.id, data) });
    }, "We couldn't preview the reminder. Try again.");
  };

  const stopHint =
    kind === "rsvp"
      ? trip.rsvpDeadline
        ? `Leave empty to stop when RSVPs close, ${formatWeekdayDate(trip.rsvpDeadline)}`
        : "Leave empty to keep going until they answer"
      : "Leave empty to keep going until they pay or the trip closes";

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="mt-5 flex flex-col gap-5"
    >
      <FormAlert message={error || previewing.error} />
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <span id="reminder-to" className="text-sm text-slate-700">
            To
          </span>
          {candidates.length > 0 && !allSelected && (
            <button
              type="button"
              onClick={() =>
                setValue("memberIds", [
                  ...new Set([
                    ...values.memberIds,
                    ...candidates.map((m) => m.id),
                  ]),
                ])
              }
              className="cursor-pointer text-sm font-semibold text-blue-600 hover:underline"
            >
              {copy.selectAll} ({candidates.length})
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
            recipients.map((member) => (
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
                <RecipientDetail trip={trip} kind={kind} member={member} />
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
            ))
          ) : (
            <li className="px-1.5 text-sm text-slate-400">
              Nobody yet. {copy.selectAll.replace("Select", "Pick")}, or close
              and select people in the table.
            </li>
          )}
        </ul>
        {errors.memberIds && (
          <p id="reminder-to-error" className="text-xs text-red-600">
            {errors.memberIds}
          </p>
        )}
      </div>

      <Field
        group
        label="Send via"
        error={errors.channels}
        hint={
          values.channels.includes("sms")
            ? "Texts go to people with a phone number on the trip or their profile."
            : undefined
        }
      >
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

      <Field label="Message" hint={copy.hint} error={errors.message}>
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
          checked={!values.repeat}
          onChange={() => setValue("repeat", false)}
          label="Send once, now"
          description="One reminder to each person"
        />
        <RadioOption
          name="cadence"
          value="repeat"
          checked={values.repeat}
          onChange={() => setValue("repeat", true)}
          label={copy.repeat}
          description={copy.repeatDetail(values.everyDays)}
        />
        {values.repeat && (
          <div className="grid gap-4 pl-8 sm:grid-cols-2">
            <Field label="Every">
              {(control) => (
                <Select
                  {...control}
                  value={values.everyDays}
                  onChange={(e) => setValue("everyDays", e.target.value)}
                >
                  {REPEAT_DAYS.map((days) => (
                    <option key={days} value={days}>
                      {plural(days, "day")}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Stop after" hint={stopHint} error={errors.stopOn}>
              {(control) => (
                <input
                  {...control}
                  data-field="stopOn"
                  type="date"
                  min={toISODate(startOfToday())}
                  value={values.stopOn}
                  onChange={(e) => setValue("stopOn", e.target.value)}
                  className={inputClass}
                />
              )}
            </Field>
          </div>
        )}
      </fieldset>

      {shownPreview && (
        <PreviewPanel
          preview={shownPreview}
          selected={recipients.length}
          sms={values.channels.includes("sms")}
        />
      )}

      <div className="flex flex-wrap justify-end gap-3">
        <Button
          type="button"
          variant="ghost"
          isLoading={previewing.pending}
          disabled={!!shownPreview}
          onClick={() => void showPreview()}
          className="mr-auto"
        >
          <Eye aria-hidden className="size-4" />
          Preview
        </Button>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" isLoading={pending}>
          {recipients.length
            ? `Send to ${plural(recipients.length, "member")}`
            : "Send"}
        </Button>
      </div>
    </form>
  );
};

/** What they owe, or where their RSVP stands. */
const RecipientDetail = ({
  trip,
  kind,
  member,
}: {
  trip: Trip;
  kind: ReminderKind;
  member: Member;
}) => {
  if (kind === "rsvp") {
    return isUnanswered(member) ? (
      <span className="text-slate-500">
        {member.rsvp === "maybe" ? "Maybe" : "No answer"}
      </span>
    ) : (
      <span className="text-amber-700">Already answered</span>
    );
  }
  const owes = memberOwes(trip, member);
  return owes > 0 ? (
    <span className="tabular-nums text-red-600">
      {formatMoney(owes, trip.currency)}
    </span>
  ) : null;
};

/** Exactly what the first few people would get, from the backend. */
const PreviewPanel = ({
  preview,
  selected,
  sms,
}: {
  preview: ReminderPreview;
  selected: number;
  sms: boolean;
}) => {
  const more = preview.count - preview.messages.length;
  return (
    <section
      aria-label="Preview"
      className="flex flex-col gap-3 rounded-lg bg-slate-50 p-4"
    >
      <p className="text-sm font-medium text-slate-900">
        Goes to {plural(preview.count, "person", "people")}
        {preview.count < selected && (
          <span className="font-normal text-slate-500">
            {" "}
            · {selected - preview.count} of those picked already answered
          </span>
        )}
      </p>
      <ul className="flex flex-col gap-3">
        {preview.messages.map((message) => (
          <li key={message.memberId} className="flex flex-col gap-1 text-sm">
            <span className="text-xs font-medium text-slate-500">
              {message.name}
            </span>
            <p className="rounded-lg bg-white px-3 py-2 text-slate-900 shadow-xs">
              {message.text}
            </p>
            {sms && (
              <p className="text-xs text-slate-500">
                <span className="font-medium">By text:</span> {message.sms}
              </p>
            )}
          </li>
        ))}
      </ul>
      {more > 0 && (
        <p className="text-xs text-slate-500">
          And {plural(more, "more person", "more people")}, with their own
          details.
        </p>
      )}
    </section>
  );
};

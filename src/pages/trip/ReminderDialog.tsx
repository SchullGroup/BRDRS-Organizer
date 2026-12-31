import { useState } from "react";
import { X } from "lucide-react";
import { Chip, Field, inputClass } from "@/components/form/Field";
import { RadioOption } from "@/components/form/RadioOption";
import { Select } from "@/components/form/Select";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { textLinkClass } from "@/components/ui/link-styles";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import {
  formatMoney,
  formatWeekdayDate,
  plural,
  shortName,
  startOfToday,
  toISODate,
} from "@/components/format";
import {
  REPEAT_DAYS,
  reminderSchema,
  type ReminderValues,
} from "@/lib/schemas/members";
import {
  isUnanswered,
  memberOwes,
  reminderCandidates,
  STANDING_LABELS,
} from "@/lib/trip-stats";
import type { ReminderKind, ReminderPreview } from "@/services/trips";
import { useTrips } from "@/stores/trips-context";
import type { Member, Trip } from "@/types/trip";

const CHANNELS = [
  { value: "push", label: "App notification" },
  { value: "email", label: "Email" },
  { value: "sms", label: "Text" },
] as const;

const COPY = {
  payment: {
    title: "Remind people to pay",
    selectAll: "Everyone who owes",
    hint: "We fill in {amount owed} and {due date} for each person. They get a Pay now button.",
    repeat: "Keep reminding until paid",
    repeatDetail: (days: string) =>
      `Goes now, then every ${plural(Number(days), "day")} to anyone who still owes`,
  },
  rsvp: {
    title: "Ask people for an answer",
    selectAll: "Everyone who hasn’t answered",
    hint: "We fill in {deadline} for each person. Texts include the link to answer.",
    repeat: "Keep reminding until they answer",
    repeatDetail: (days: string) =>
      `Goes now, then every ${plural(Number(days), "day")} to anyone still thinking`,
  },
} satisfies Record<ReminderKind, unknown>;

function defaultMessage(trip: Trip, kind: ReminderKind) {
  if (kind === "payment") {
    return `Hi {first name}, you still owe {amount owed} for ${trip.name}. It’s due {due date}. Tap Pay now to settle from your BRDRS Wallet.`;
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
    description="Only the people listed here get it."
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
      "We couldn’t send the reminder. Try again.",
    );
    if (sent) onDone();
  };

  const showPreview = async () => {
    const data = validate(reminderSchema(kind));
    if (!data) return;
    const of = values;
    await previewing.run(async () => {
      setPreview({ of, result: await previewReminder(trip.id, data) });
    }, "We couldn’t preview the reminder. Try again.");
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
      className="mt-6 flex flex-col gap-6"
    >
      <FormAlert message={error || previewing.error} />
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <span id="reminder-to" className="o-label">
            Who gets it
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
              className={textLinkClass}
            >
              {copy.selectAll} ({candidates.length})
            </button>
          )}
        </div>
        <ul
          aria-labelledby="reminder-to"
          aria-describedby={errors.memberIds ? "reminder-to-error" : undefined}
          className="flex flex-wrap gap-2"
        >
          {recipients.length ? (
            recipients.map((member) => (
              <li
                key={member.id}
                className="flex min-h-11 items-center gap-2 rounded-full bg-(--raise) py-1 pr-1 pl-1.5 text-[15px]"
              >
                <Avatar name={member.name} className="size-8 text-[12px]" />
                <span className="font-semibold">{shortName(member.name)}</span>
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
                  className="o-icon size-8.5 [&_svg]:size-4"
                >
                  <X aria-hidden />
                  <span className="sr-only">Leave out {member.name}</span>
                </button>
              </li>
            ))
          ) : (
            <li className="o-hint py-2">
              {candidates.length
                ? "Nobody yet. Add everyone with the button above, or close this and pick people in the list."
                : "Nobody needs this reminder right now."}
            </li>
          )}
        </ul>
        {errors.memberIds && (
          <p id="reminder-to-error" className="o-err">
            {errors.memberIds}
          </p>
        )}
      </div>

      <Field
        group
        label="How"
        error={errors.channels}
        hint={
          values.channels.includes("sms")
            ? "Texts only reach people who’ve given a phone number."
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
            className={inputClass}
          />
        )}
      </Field>

      <fieldset className="min-w-0 flex flex-col gap-3">
        <legend className="sr-only">How often</legend>
        <RadioOption
          name="cadence"
          value="once"
          checked={!values.repeat}
          onChange={() => setValue("repeat", false)}
          label="Just once, now"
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
          <div className="grid gap-4 sm:grid-cols-2">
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

      <div className="o-foot">
        <Button type="submit" isLoading={pending}>
          {recipients.length
            ? `Send to ${plural(recipients.length, "person", "people")}`
            : "Send"}
        </Button>
        {!shownPreview && (
          <Button
            type="button"
            variant="outline"
            isLoading={previewing.pending}
            onClick={() => void showPreview()}
          >
            See what they’ll get
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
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
      <span className="text-(--soft)">
        {member.rsvp === "maybe" ? "Maybe" : "No answer"}
      </span>
    ) : (
      <span className="text-(--warn)">Already answered</span>
    );
  }
  if (member.standing)
    return (
      <span className="text-(--soft)">
        {STANDING_LABELS[member.standing].label}
      </span>
    );
  const owes = memberOwes(trip, member);
  return owes > 0 ? (
    <span className="tabular-nums text-(--bad)">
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
      className="flex flex-col gap-4 rounded-(--r) bg-(--raise) p-5"
    >
      <p className="font-semibold">
        Goes to {plural(preview.count, "person", "people")}
        {preview.count < selected && (
          <span className="font-normal text-(--soft)">
            . {selected - preview.count} of those you picked already answered.
          </span>
        )}
      </p>
      <ul className="flex flex-col gap-4">
        {preview.messages.map((message) => (
          <li key={message.memberId} className="flex flex-col gap-1.5">
            <span className="text-[14px] font-semibold text-(--soft)">
              {message.name}
            </span>
            <p className="rounded-[18px] rounded-tl-md bg-(--surface) px-4 py-3 text-[15.5px] leading-normal">
              {message.text}
            </p>
            {sms && (
              <p className="o-hint">
                <span className="font-semibold">As a text:</span> {message.sms}
              </p>
            )}
          </li>
        ))}
      </ul>
      {more > 0 && (
        <p className="o-hint">
          And {plural(more, "more person", "more people")}, each with their own
          details.
        </p>
      )}
    </section>
  );
};

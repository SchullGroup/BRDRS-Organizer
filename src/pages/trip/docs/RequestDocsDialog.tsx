import { useState } from "react";
import { Check, Send } from "lucide-react";
import { Chip, Field, inputClass } from "@/components/form/Field";
import { Select } from "@/components/form/Select";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { Switch } from "@/components/ui/Switch";
import { useAction } from "@/hooks/useAction";
import {
  cantAskReason,
  docRequestMessage,
  lastAsked,
  requirementProgress,
  type RequirementProgress,
} from "@/lib/documents";
import { firstName, plural, startOfToday, toISODate } from "@/lib/format";
import { REPEAT_DAYS } from "@/lib/schemas/members";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { Member, ReminderChannel, Trip } from "@/types/trip";

const CHANNELS = [
  { value: "push", label: "In-app push" },
  { value: "email", label: "Email" },
  { value: "sms", label: "SMS" },
] as const;

/** The most types one request can ask for. */
const MAX_TYPES = 10;
const MAX_MESSAGE = 500;

interface RequestDocsDialogProps {
  trip: Trip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const RequestDocsDialog = ({
  trip,
  open,
  onOpenChange,
}: RequestDocsDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    icon={<Send className="size-5" />}
    title="Request documents"
    description="Ask members to upload their own travel documents"
  >
    {/* Mounted only while open, so it starts from what's missing now. */}
    <RequestForm trip={trip} onDone={() => onOpenChange(false)} />
  </Dialog>
);

type Status = "uploaded" | "missing" | "asked" | "none";

function statusOf(
  trip: Trip,
  gap: RequirementProgress,
  member: Member,
): Status {
  if (gap.uploaded.some((m) => m.id === member.id)) return "uploaded";
  if (!gap.missing.some((m) => m.id === member.id)) return "none";
  return lastAsked(trip, gap.docType, member.id) ? "asked" : "missing";
}

const STATUS_TEXT: Record<Status, { label: string; tone: string }> = {
  uploaded: { label: "Uploaded", tone: "text-green-600" },
  missing: { label: "Missing", tone: "text-red-600" },
  asked: { label: "Asked today", tone: "text-amber-700" },
  none: { label: "—", tone: "text-slate-400" },
};

const toggle = <T,>(list: T[], value: T) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

const RequestForm = ({ trip, onDone }: { trip: Trip; onDone: () => void }) => {
  const { requestDocuments } = useTrips();
  const { pending, error, run } = useAction();
  const progress = requirementProgress(trip);
  const gaps = progress.filter((p) => p.canAsk.length > 0);
  const complete = progress.every((p) => !p.missing.length);
  const [chosen, setChosen] = useState(
    gaps.slice(0, MAX_TYPES).map((g) => g.docType),
  );
  const picked = gaps.filter((g) => chosen.includes(g.docType));

  /** Who can be asked for at least one of the documents picked. */
  const askable = (member: Member) =>
    picked.some((g) => g.canAsk.some((m) => m.id === member.id));
  // Everyone on the trip who's asked for any of these, you included.
  const people = trip.members.filter((m) =>
    gaps.some(
      (g) =>
        g.uploaded.some((u) => u.id === m.id) ||
        g.missing.some((u) => u.id === m.id),
    ),
  );
  const [selected, setSelected] = useState(() =>
    people.filter(askable).map((m) => m.id),
  );
  const asking = people.filter((m) => askable(m) && selected.includes(m.id));
  const others = people.filter((m) => askable(m) && !selected.includes(m.id));

  const [uploadBy, setUploadBy] = useState("");
  const [channels, setChannels] = useState<ReminderChannel[]>(["push"]);
  /** Null until it's edited, so it follows whether there's a date. */
  const [message, setMessage] = useState<string | null>(null);
  const [repeat, setRepeat] = useState(false);
  const [everyDays, setEveryDays] = useState("3");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const text = message ?? docRequestMessage(!!uploadBy);
  const clearError = (key: string) =>
    setErrors((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
  const today = toISODate(startOfToday());

  const submit = async () => {
    const next: Record<string, string> = {};
    if (uploadBy && uploadBy < today) next.uploadBy = "Choose today or later";
    if (!channels.length) next.channels = "Choose at least one way to send it";
    if (!text.trim()) next.message = "Write a message";
    setErrors(next);
    if (Object.keys(next).length) return;
    const done = await run(
      () =>
        requestDocuments(trip, {
          docTypes: picked.map((g) => g.docType),
          memberIds: asking.map((m) => m.id),
          uploadBy: uploadBy || undefined,
          channels,
          message: text.trim(),
          repeatEveryDays: repeat ? Number(everyDays) : null,
        }),
      "We couldn't send the request. Try again.",
    );
    if (done) onDone();
  };

  if (!gaps.length) {
    return (
      <div className="mt-5 flex flex-col gap-5">
        <p className="text-[15px] text-slate-700">
          {!trip.docSettings.required.length
            ? "Nothing's required yet. Pick documents under “Required from every member” first."
            : complete
              ? "Everyone has uploaded every required document."
              : "There's no one to ask yet: people are asked once they're going."}
        </p>
        <div className="flex justify-end">
          <Button onClick={onDone}>Done</Button>
        </div>
      </div>
    );
  }

  const sendLabel =
    asking.length === 1
      ? `Send request to ${firstName(asking[0].name)}`
      : asking.length
        ? `Send to ${plural(asking.length, "person", "people")}`
        : "Send request";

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

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm text-slate-700">
          What to ask for
        </legend>
        <div className="flex flex-wrap gap-2">
          {gaps.map((gap) => {
            const on = chosen.includes(gap.docType);
            return (
              <Chip
                key={gap.docType}
                selected={on}
                disabled={!on && chosen.length >= MAX_TYPES}
                onClick={() => setChosen((list) => toggle(list, gap.docType))}
              >
                <span className="flex items-center gap-1.5">
                  {on && <Check aria-hidden className="size-3.5" />}
                  {gap.label}
                </span>
              </Chip>
            );
          })}
        </div>
      </fieldset>

      <fieldset aria-labelledby="ask-people" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p id="ask-people" className="text-sm text-slate-700">
            Ask these people
          </p>
          {others.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setSelected((list) => [...list, ...others.map((m) => m.id)])
              }
              className="cursor-pointer rounded text-sm font-medium text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              Select others missing something ({others.length})
            </button>
          )}
        </div>
        <ul className="flex max-h-64 flex-col divide-y divide-slate-200 overflow-y-auto rounded-xl border border-slate-200">
          {people.map((member) => {
            const id = `ask-${member.id}`;
            const can = askable(member);
            const why = can ? null : cantAskReason(member);
            return (
              <li
                key={member.id}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5",
                  !can && "opacity-60",
                )}
              >
                <input
                  id={id}
                  type="checkbox"
                  disabled={!can}
                  checked={can && selected.includes(member.id)}
                  onChange={() =>
                    setSelected((list) => toggle(list, member.id))
                  }
                  className="size-4.5 shrink-0 cursor-pointer accent-blue-500 disabled:cursor-not-allowed"
                />
                <Avatar name={member.name} single className="size-7" />
                <label
                  htmlFor={id}
                  className={cn(
                    "min-w-0 flex-1",
                    can ? "cursor-pointer" : "cursor-default",
                  )}
                >
                  <span className="block truncate text-[15px] text-slate-900">
                    {member.isYou ? `${member.name} (you)` : member.name}
                  </span>
                  {why && (
                    <span className="block text-xs text-slate-500">
                      {why === "Not going yet"
                        ? "Can be asked once they're going"
                        : why}
                    </span>
                  )}
                </label>
                <dl className="flex shrink-0 flex-col items-end gap-0.5 text-xs sm:flex-row sm:gap-3">
                  {picked.map((gap) => {
                    const status = STATUS_TEXT[statusOf(trip, gap, member)];
                    return (
                      <div key={gap.docType} className="flex gap-1">
                        <dt className="text-slate-500">{gap.label}:</dt>
                        <dd className={status.tone}>{status.label}</dd>
                      </div>
                    );
                  })}
                </dl>
              </li>
            );
          })}
        </ul>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Upload by (optional)"
          error={errors.uploadBy}
          hint={uploadBy ? undefined : "Leave empty for no date"}
        >
          {(control) => (
            <input
              {...control}
              type="date"
              min={today}
              value={uploadBy}
              onChange={(e) => {
                setUploadBy(e.target.value);
                clearError("uploadBy");
              }}
              className={inputClass}
            />
          )}
        </Field>
        <Field group label="Send via" error={errors.channels}>
          {() => (
            <div className="flex flex-wrap gap-2">
              {CHANNELS.map((channel) => (
                <Chip
                  key={channel.value}
                  selected={channels.includes(channel.value)}
                  onClick={() => {
                    setChannels((list) => toggle(list, channel.value));
                    clearError("channels");
                  }}
                >
                  {channel.label}
                </Chip>
              ))}
            </div>
          )}
        </Field>
      </div>

      <Field
        label="Message"
        error={errors.message}
        hint={
          uploadBy
            ? "{documents} becomes what each person is still missing, and {date} the upload-by date."
            : "{documents} becomes what each person is still missing."
        }
      >
        {(control) => (
          <textarea
            {...control}
            rows={3}
            maxLength={MAX_MESSAGE}
            value={text}
            onChange={(e) => {
              setMessage(e.target.value);
              clearError("message");
            }}
            className={cn(inputClass, "h-auto resize-y py-2.5")}
          />
        )}
      </Field>

      <div className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-4">
          <label htmlFor="docs-repeat" className="min-w-0">
            <span className="block text-[15px] text-slate-900">
              Reminders go out until it's uploaded
            </span>
            <span className="block text-xs text-slate-500">
              {uploadBy
                ? "Each person is asked again until they've uploaded everything, or the upload-by date passes"
                : "Each person is asked again until they've uploaded everything"}
            </span>
          </label>
          <Switch
            id="docs-repeat"
            checked={repeat}
            onCheckedChange={setRepeat}
          />
        </div>
        {repeat && (
          <Field label="Ask again every" className="sm:max-w-56">
            {(control) => (
              <Select
                {...control}
                value={everyDays}
                onChange={(e) => setEveryDays(e.target.value)}
              >
                {REPEAT_DAYS.map((days) => (
                  <option key={days} value={days}>
                    {plural(days, "day")}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-5">
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onDone}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          isLoading={pending}
          disabled={!picked.length || !asking.length}
        >
          {sendLabel}
        </Button>
      </div>
    </form>
  );
};

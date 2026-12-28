import { useState } from "react";
import { Chip, Field, inputClass } from "@/components/form/Field";
import { PeoplePicker } from "@/components/form/PeoplePicker";
import { Select } from "@/components/form/Select";
import { ToggleRow } from "@/components/form/ToggleRow";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import {
  cantAskReason,
  docRequestMessage,
  lastAsked,
  requirementProgress,
  type RequirementProgress,
} from "@/lib/documents";
import {
  firstName,
  plain,
  plural,
  startOfToday,
  toISODate,
} from "@/components/format";
import { textLinkClass } from "@/components/ui/link-styles";
import { REPEAT_DAYS } from "@/lib/schemas/members";
import { toast } from "@/kit/toast";
import { useTrips } from "@/stores/trips-context";
import type { Member, ReminderChannel, Trip } from "@/types/trip";

const CHANNELS = [
  { value: "push", label: "In the app" },
  { value: "email", label: "Email" },
  { value: "sms", label: "Text" },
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
    title="Ask for documents"
    description="People upload their own, and you’ll see them here."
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
  uploaded: { label: "sent", tone: "text-(--good)" },
  missing: { label: "missing", tone: "text-(--bad)" },
  asked: { label: "asked already", tone: "text-(--warn)" },
  none: { label: "", tone: "" },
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
      "We couldn’t send the request. Try again.",
    );
    if (!done) return;
    onDone();
    toast(
      asking.length === 1
        ? `We’ve asked ${firstName(asking[0].name)}`
        : `We’ve asked ${plural(asking.length, "person", "people")}`,
    );
  };

  if (!gaps.length) {
    return (
      <div className="mt-6 flex flex-col gap-6">
        <p>
          {!trip.docSettings.required.length
            ? "First choose what everyone needs to send, further down the page."
            : complete
              ? "Everyone has sent everything you asked for."
              : "There’s nobody to ask yet. You can ask people once they’ve said they’re going."}
        </p>
        <div className="o-foot">
          <Button onClick={onDone}>Done</Button>
        </div>
      </div>
    );
  }

  const sendLabel =
    asking.length === 1
      ? `Ask ${firstName(asking[0].name)}`
      : asking.length
        ? `Ask ${plural(asking.length, "person", "people")}`
        : "Ask";

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="mt-6 flex flex-col gap-6"
    >
      <FormAlert message={error} />

      <Field group label="What do you need?">
        {() => (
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
                  {gap.label}
                </Chip>
              );
            })}
          </div>
        )}
      </Field>

      <fieldset
        aria-labelledby="ask-people"
        className="flex min-w-0 flex-col gap-2"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p id="ask-people" className="o-label">
            Who from?
          </p>
          {others.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setSelected((list) => [...list, ...others.map((m) => m.id)])
              }
              className={textLinkClass}
            >
              Tick the other {others.length}
            </button>
          )}
        </div>
        <PeoplePicker
          label="Who to ask"
          people={people}
          picked={selected.filter((id) =>
            people.some((m) => m.id === id && askable(m)),
          )}
          onChange={setSelected}
          locked={(member) => !askable(member)}
          className="max-h-72"
          note={(member) => {
            const why = askable(member) ? null : cantAskReason(member);
            if (why && !member.isYou) {
              return why === "Not going yet"
                ? "You can ask once they’re going"
                : plain(why);
            }
            const parts = picked
              .map((gap) => ({
                gap,
                ...STATUS_TEXT[statusOf(trip, gap, member)],
              }))
              .filter((part) => part.label);
            return parts.map((part, i) => (
              <span key={part.gap.docType} className={part.tone}>
                {i > 0 && ", "}
                {i ? part.gap.label.toLowerCase() : part.gap.label} {part.label}
              </span>
            ));
          }}
        />
      </fieldset>

      <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
        <Field
          label="By when? (optional)"
          error={errors.uploadBy}
          hint={uploadBy ? undefined : "Leave empty for no deadline"}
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
        <Field group label="How?" error={errors.channels}>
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
            ? "We fill in each person’s name, what they still need to send, and the date."
            : "We fill in each person’s name and what they still need to send."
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
            className={inputClass}
          />
        )}
      </Field>

      <div className="flex flex-col gap-4">
        <ToggleRow
          label="Keep asking until they send it"
          description={
            uploadBy
              ? "We’ll stop once they’ve sent everything, or the date passes."
              : "We’ll stop once they’ve sent everything."
          }
          checked={repeat}
          onChange={setRepeat}
        />
        {repeat && (
          <Field label="Ask again every">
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

      <div className="o-foot">
        <Button
          type="submit"
          isLoading={pending}
          disabled={!picked.length || !asking.length}
        >
          {sendLabel}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onDone}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
};

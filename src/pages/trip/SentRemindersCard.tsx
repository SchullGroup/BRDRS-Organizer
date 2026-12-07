import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SectionCard } from "@/components/ui/SectionCard";
import { docLabel } from "@/lib/documents";
import {
  formatClock,
  formatDayLabel,
  formatWeekdayDate,
  listNames,
  localDay,
  shortName,
} from "@/lib/format";
import type {
  AutomaticReminder,
  AutomaticReminderSlot,
  ReminderChannel,
  SentReminder,
  Trip,
} from "@/types/trip";

/** How many reminders show before "Show all". */
const FIRST_SHOWN = 5;

const KIND_TITLES: Record<SentReminder["kind"], string> = {
  payment: "Payment reminder",
  rsvp: "RSVP reminder",
  documents: "Document request",
};

const CHANNEL_LABELS: Record<ReminderChannel, string> = {
  push: "push",
  email: "email",
  sms: "SMS",
};

/** Automatic reminders always go by push and email. */
const AUTOMATIC_CHANNELS: ReminderChannel[] = ["push", "email"];

type Entry =
  | { type: "sent"; key: string; at: string; reminder: SentReminder }
  | {
      type: "automatic";
      key: string;
      at: string;
      instalment: string | null;
      slot: AutomaticReminderSlot;
      people: { memberId: string; name: string | null }[];
    };

const slotKey = (slot: AutomaticReminderSlot) =>
  slot.when === "overdue" ? `overdue-${slot.days}` : slot.when;

/**
 * The automatic reminders for one instalment and step that went out on the
 * same day, as one entry: the job sends them to everyone at once.
 */
function groupAutomatic(reminders: AutomaticReminder[]): Entry[] {
  const groups = new Map<string, Extract<Entry, { type: "automatic" }>>();
  for (const r of reminders) {
    const key = `auto|${r.instalment}|${slotKey(r.slot)}|${localDay(r.sentAt)}`;
    const group = groups.get(key);
    if (group) {
      group.people.push({ memberId: r.memberId, name: r.name });
      if (r.sentAt > group.at) group.at = r.sentAt;
    } else {
      groups.set(key, {
        type: "automatic",
        key,
        at: r.sentAt,
        instalment: r.instalment,
        slot: r.slot,
        people: [{ memberId: r.memberId, name: r.name }],
      });
    }
  }
  return [...groups.values()];
}

/** "Today, 11:02", "Mon, Nov 16, 09:30" */
const formatSent = (iso: string) =>
  `${formatDayLabel(iso)}, ${formatClock(iso)}`;

/** "Push and email", "Push, email and SMS" */
const formatChannels = (channels: ReminderChannel[]) => {
  const text = listNames(
    channels.map((c) => CHANNEL_LABELS[c]),
    channels.length,
  );
  return text ? text[0].toUpperCase() + text.slice(1) : "No channel";
};

/** Reminders and document requests sent, and the wallet's automatic ones. */
export const SentRemindersCard = ({ trip }: { trip: Trip }) => {
  const [showAll, setShowAll] = useState(false);
  const autoOn = !!trip.wallet?.autoReminders;

  /** Names as the trip knows them now, then as the reminder recorded them. */
  const nameOf = (person: { memberId: string; name: string | null }) => {
    const name =
      trip.members.find((m) => m.id === person.memberId)?.name ?? person.name;
    return name ? shortName(name) : "someone who left";
  };
  const recipients = (people: { memberId: string; name: string | null }[]) =>
    people.length ? listNames(people.map(nameOf)) : "nobody";

  const entries: Entry[] = [
    ...trip.reminders.map((reminder): Entry => ({
      type: "sent",
      key: reminder.id,
      at: reminder.sentAt,
      reminder,
    })),
    ...groupAutomatic(trip.automaticReminders),
  ].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));

  const shown = showAll ? entries : entries.slice(0, FIRST_SHOWN);

  return (
    <SectionCard
      title="Reminders sent"
      action={
        <span className="text-sm text-slate-500">
          Automatic reminders {autoOn ? "on" : "off"}
        </span>
      }
    >
      {entries.length === 0 ? (
        <p className="text-sm text-pretty text-slate-500">
          No reminders sent yet.
          {autoOn &&
            " Automatic ones go out 3 days before each instalment is due, on the day, then every 3 days until it's paid."}
        </p>
      ) : (
        <>
          <ul className="divide-y divide-slate-200">
            {shown.map((entry) => (
              <li
                key={entry.key}
                className="flex flex-col gap-1 py-3.5 first:pt-0 last:pb-0"
              >
                {entry.type === "sent" ? (
                  <SentEntry
                    reminder={entry.reminder}
                    to={recipients(entry.reminder.recipients)}
                  />
                ) : (
                  <AutomaticEntry entry={entry} to={recipients(entry.people)} />
                )}
              </li>
            ))}
          </ul>
          {entries.length > FIRST_SHOWN && (
            <Button
              variant="link"
              className="mt-4 text-sm"
              aria-expanded={showAll}
              onClick={() => setShowAll((all) => !all)}
            >
              {showAll ? "Show fewer" : `Show all ${entries.length}`}
            </Button>
          )}
        </>
      )}
    </SectionCard>
  );
};

const SentEntry = ({
  reminder,
  to,
}: {
  reminder: SentReminder;
  to: string;
}) => {
  const isDocs = reminder.kind === "documents";
  const repeats = reminder.repeatEveryDays !== null;
  const title =
    isDocs && reminder.docTypes.length
      ? `Asked for ${listNames(reminder.docTypes.map(docLabel))}`
      : KIND_TITLES[reminder.kind];

  const schedule: string[] = [];
  if (isDocs && reminder.stopOn) {
    schedule.push(`Upload by ${formatWeekdayDate(reminder.stopOn)}`);
  }
  if (repeats && !reminder.stopped) {
    const every =
      reminder.repeatEveryDays === 1
        ? "Repeats daily"
        : `Repeats every ${reminder.repeatEveryDays} days`;
    schedule.push(
      !isDocs && reminder.stopOn
        ? `${every} until ${formatWeekdayDate(reminder.stopOn)}`
        : every,
    );
  }
  const resent =
    reminder.lastSentAt && reminder.lastSentAt !== reminder.sentAt
      ? reminder.lastSentAt
      : null;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <p className="min-w-0 flex-1 text-[15px] font-medium text-slate-900">
          {title}
        </p>
        {repeats &&
          (reminder.stopped ? (
            <Badge tone="neutral">Stopped</Badge>
          ) : (
            <Badge tone="info">Repeating</Badge>
          ))}
      </div>
      <p className="text-sm text-slate-600">
        To {to} · {formatChannels(reminder.channels)}
      </p>
      {reminder.message && (
        <p className="line-clamp-2 text-sm text-pretty text-slate-500">
          “{reminder.message}”
        </p>
      )}
      <p className="text-xs text-slate-500">
        Sent{" "}
        <time dateTime={reminder.sentAt}>{formatSent(reminder.sentAt)}</time>
        {resent && (
          <>
            {" "}
            · Last sent <time dateTime={resent}>{formatSent(resent)}</time>
          </>
        )}
        {schedule.map((part) => ` · ${part}`)}
        {repeats && reminder.stopped && " · Stopped repeating"}
      </p>
    </>
  );
};

/** The first goes out within 3 days of the due date, so "soon". */
const slotText = (slot: AutomaticReminderSlot) =>
  slot.when === "before"
    ? "is due soon"
    : slot.when === "due"
      ? "is due today"
      : `is ${slot.days} days overdue`;

const AutomaticEntry = ({
  entry,
  to,
}: {
  entry: Extract<Entry, { type: "automatic" }>;
  to: string;
}) => (
  <>
    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
      <p className="min-w-0 flex-1 text-[15px] font-medium text-slate-900">
        {entry.instalment ?? "An instalment"} {slotText(entry.slot)}
      </p>
      <Badge tone="violet">Automatic</Badge>
    </div>
    <p className="text-sm text-slate-600">
      To {to} · {formatChannels(AUTOMATIC_CHANNELS)}
    </p>
    <p className="text-xs text-slate-500">
      Sent <time dateTime={entry.at}>{formatSent(entry.at)}</time>
    </p>
  </>
);

import { useState, type ReactNode } from "react";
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
} from "@/components/format";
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
  payment: "Reminder to pay",
  rsvp: "Reminder to answer",
  documents: "Document request",
};

const CHANNEL_LABELS: Record<ReminderChannel, string> = {
  push: "app",
  email: "email",
  sms: "text",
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

/** "By app and email", "By app, email and text" */
const formatChannels = (channels: ReminderChannel[]) => {
  const text = listNames(
    channels.map((c) => CHANNEL_LABELS[c]),
    channels.length,
  );
  return text ? `by ${text}` : "";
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
      note={
        autoOn
          ? "Automatic ones go out 3 days before a payment is due, on the day, then every 3 days until it’s paid."
          : "Automatic reminders are off. You can turn them on in the group wallet."
      }
    >
      {entries.length === 0 ? (
        <p className="text-(--soft)">You haven’t sent any yet.</p>
      ) : (
        <>
          <ul className="o-list -my-4">
            {shown.map((entry) => (
              <li key={entry.key} className="py-4">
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
              variant="outline"
              size="sm"
              className="mt-7"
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
    schedule.push(`Wanted by ${formatWeekdayDate(reminder.stopOn)}`);
  }
  if (repeats && !reminder.stopped) {
    const every =
      reminder.repeatEveryDays === 1
        ? "Goes again every day"
        : `Goes again every ${reminder.repeatEveryDays} days`;
    schedule.push(
      !isDocs && reminder.stopOn
        ? `${every} until ${formatWeekdayDate(reminder.stopOn)}`
        : every,
    );
  }
  const resent =
    reminder.lastSentAt &&
    // The first send is saved a moment before the reminder itself.
    Date.parse(reminder.lastSentAt) - Date.parse(reminder.sentAt) > 60_000
      ? reminder.lastSentAt
      : null;

  if (repeats && reminder.stopped) schedule.push("No longer repeating");

  return (
    <Row
      title={title}
      badge={
        repeats && !reminder.stopped && <Badge tone="info">Repeating</Badge>
      }
      at={resent ?? reminder.sentAt}
      again={!!resent}
      to={`To ${to}, ${formatChannels(reminder.channels)}`}
      after={schedule.join(". ")}
    >
      {reminder.message && (
        <p className="mt-1 line-clamp-2 text-[15px] text-pretty text-(--soft)">
          “{reminder.message}”
        </p>
      )}
    </Row>
  );
};

/** What it was and when, then who got it. */
const Row = ({
  title,
  badge,
  at,
  again,
  to,
  after,
  children,
}: {
  title: string;
  badge?: ReactNode;
  at: string;
  /** Sent more than once; `at` is the last time. */
  again?: boolean;
  to: string;
  after?: string;
  children?: ReactNode;
}) => (
  <>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p className="font-semibold">{title}</p>
      {badge}
      <p className="text-[15px] text-(--soft) sm:ml-auto">
        {again && "Last sent "}
        <time dateTime={at}>{formatSent(at)}</time>
      </p>
    </div>
    <p className="mt-0.5 text-[15px] text-(--soft)">
      {to}
      {after && `. ${after}`}
    </p>
    {children}
  </>
);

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
  <Row
    title={`${entry.instalment ?? "An instalment"} ${slotText(entry.slot)}`}
    badge={<Badge>Automatic</Badge>}
    at={entry.at}
    to={`To ${to}, ${formatChannels(AUTOMATIC_CHANNELS)}`}
  />
);

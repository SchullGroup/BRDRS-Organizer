import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  BellOff,
  FileText,
  MapPin,
  Megaphone,
  MessageSquare,
  Pin,
  Plus,
  SearchX,
  X,
} from "lucide-react";
import { Field, inputClass } from "@/components/form/Field";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { SectionCard } from "@/components/ui/SectionCard";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { Switch } from "@/components/ui/Switch";
import { tripPath } from "@/config/navigation";
import { useZodForm } from "@/hooks/useZodForm";
import {
  formatClock,
  formatDayLabel,
  CURRENCY_SYMBOLS,
  formatMoney,
  plural,
  shortName,
} from "@/lib/format";
import { openSplits, splitProgress } from "@/lib/ledger";
import {
  announcementSchema,
  type AnnouncementValues,
} from "@/lib/schemas/money";
import { memberOwes } from "@/lib/trip-stats";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type {
  AnnouncementAudience,
  ChatAttachment,
  ChatMessage,
  Member,
  Trip,
} from "@/types/trip";
import { useTripOutlet } from "./trip-outlet";

const AUDIENCES = [
  { value: "everyone", label: "Everyone" },
  { value: "going", label: "Going only" },
  { value: "unpaid", label: "Haven't paid" },
] as const;

const AUDIENCE_LABEL: Record<AnnouncementAudience, string> = {
  everyone: "everyone",
  going: "people going",
  unpaid: "people who haven't paid",
};

/** A new header (avatar, name, time) after a gap this long. */
const GROUP_GAP_MS = 10 * 60_000;

function recipients(trip: Trip, audience: AnnouncementAudience) {
  const others = trip.members.filter((m) => !m.isYou);
  if (audience === "going") return others.filter((m) => m.rsvp === "going");
  if (audience === "unpaid") {
    return others.filter((m) => memberOwes(trip, m) > 0);
  }
  return others;
}

function messageMatches(
  trip: Trip,
  message: ChatMessage,
  author: Member | undefined,
  query: string,
) {
  const split = message.splitId
    ? trip.splits.find((s) => s.id === message.splitId)
    : undefined;
  return [
    message.text,
    author?.name,
    split?.title,
    message.attachment?.name,
  ].some((v) => v?.toLowerCase().includes(query));
}

export const MessagesPage = () => {
  const trip = useTripOutlet();
  return (
    <div className="flex flex-col">
      <h1 className="sr-only">Messages</h1>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21.25rem]">
        <ChatPanel trip={trip} />
        <div className="flex flex-col gap-5">
          <AnnouncementCard trip={trip} />
          <SharedInChat trip={trip} />
        </div>
      </div>
    </div>
  );
};

const ChatPanel = ({ trip }: { trip: Trip }) => {
  const { setChatMuted, unpinMessage } = useTrips();
  const [params] = useSearchParams();
  const rawQuery = params.get("q") ?? "";
  const query = rawQuery.trim().toLowerCase();
  const members = new Map(trip.members.map((m) => [m.id, m]));
  const pinned = trip.messages.find((m) => m.id === trip.pinnedMessageId);
  const shown = query
    ? trip.messages.filter((m) =>
        messageMatches(trip, m, members.get(m.authorId ?? ""), query),
      )
    : trip.messages;

  return (
    <section
      aria-labelledby="chat-title"
      className="flex h-[75dvh] min-h-120 flex-col overflow-hidden rounded-xl border border-slate-200 xl:h-[calc(100dvh-11rem)]"
    >
      <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3.5">
        <div className="min-w-0 flex-1">
          <h2 id="chat-title" className="font-semibold text-slate-900">
            Trip chat
          </h2>
          <p className="truncate text-xs text-slate-500">
            {plural(trip.members.length, "member")} · only people on this trip
            can see it
          </p>
        </div>
        <Button
          variant="outline"
          aria-pressed={trip.chatMuted}
          onClick={() => setChatMuted(trip.id, !trip.chatMuted)}
          className="shrink-0"
        >
          {trip.chatMuted && <BellOff aria-hidden className="size-4" />}
          {trip.chatMuted ? "Unmute" : "Mute for me"}
        </Button>
      </div>

      {pinned && !query && (
        <div className="flex items-center gap-3 border-b border-slate-200 bg-blue-50/60 px-4 py-2.5">
          <Pin
            aria-hidden
            className="size-4 shrink-0 rotate-45 text-blue-600"
          />
          <p className="min-w-0 flex-1 truncate text-sm text-slate-700">
            <span className="font-semibold text-slate-900">
              Pinned · {authorName(members.get(pinned.authorId ?? ""))}:
            </span>{" "}
            {pinned.text}
          </p>
          <button
            type="button"
            onClick={() => unpinMessage(trip.id)}
            className="shrink-0 cursor-pointer rounded-md p-1 text-slate-500 hover:bg-blue-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <X className="size-4" />
            <span className="sr-only">Unpin</span>
          </button>
        </div>
      )}

      {query && (
        <p className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-600">
          {plural(shown.length, "message")} matching “{rawQuery.trim()}”
        </p>
      )}

      <MessageList
        trip={trip}
        messages={shown}
        members={members}
        searching={!!query}
      />
      <Composer trip={trip} />
    </section>
  );
};

const authorName = (member: Member | undefined) =>
  member?.isYou ? "You" : member ? shortName(member.name) : "Someone";

const MessageList = ({
  trip,
  messages,
  members,
  searching,
}: {
  trip: Trip;
  messages: ChatMessage[];
  members: Map<string, Member>;
  searching: boolean;
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const you = trip.members.find((m) => m.isYou);
  const lastYours = [...messages]
    .reverse()
    .find((m) => m.authorId && m.authorId === you?.id);

  // Start at the newest message, and follow new ones as they arrive.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  if (!messages.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
        {searching ? (
          <>
            <SearchX className="size-5 text-slate-400" />
            <p className="text-sm font-medium text-slate-900">
              No messages match
            </p>
            <p className="text-sm text-slate-500">Try a different word.</p>
          </>
        ) : (
          <>
            <span className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              <MessageSquare className="size-5" />
            </span>
            <p className="mt-2 font-semibold text-slate-900">No messages yet</p>
            <p className="max-w-xs text-sm text-pretty text-slate-500">
              Say hello, or post an announcement to get everyone on the same
              page.
            </p>
          </>
        )}
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      role="log"
      aria-label="Messages"
      className="flex flex-1 flex-col gap-1 overflow-y-auto px-4 py-5"
    >
      {messages.map((message, index) => {
        const previous = messages[index - 1];
        const day = formatDayLabel(message.at);
        const newDay = !previous || formatDayLabel(previous.at) !== day;
        const startsGroup =
          newDay ||
          previous.authorId !== message.authorId ||
          !message.authorId ||
          new Date(message.at).getTime() - new Date(previous.at).getTime() >
            GROUP_GAP_MS;
        return (
          <div
            key={message.id}
            className={cn(startsGroup && index > 0 && "mt-3")}
          >
            {newDay && (
              <p className="mb-3 flex items-center gap-3 text-xs font-medium text-slate-400 before:h-px before:flex-1 before:bg-slate-200 after:h-px after:flex-1 after:bg-slate-200">
                {day}
              </p>
            )}
            <MessageItem
              trip={trip}
              message={message}
              author={members.get(message.authorId ?? "")}
              showHeader={startsGroup}
              isLastYours={message === lastYours}
            />
          </div>
        );
      })}
    </div>
  );
};

const bubble =
  "max-w-[min(34rem,85%)] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[15px]";

const MessageItem = ({
  trip,
  message,
  author,
  showHeader,
  isLastYours,
}: {
  trip: Trip;
  message: ChatMessage;
  author: Member | undefined;
  showHeader: boolean;
  isLastYours: boolean;
}) => {
  if (!message.authorId) {
    return (
      <p className="flex justify-center">
        <span className="rounded-full bg-slate-100 px-3 py-1 text-center text-xs text-slate-600">
          {message.text}
        </span>
      </p>
    );
  }

  const attachments = (
    <>
      {message.splitId && <SplitCard trip={trip} splitId={message.splitId} />}
      {message.attachment && <AttachmentCard attachment={message.attachment} />}
    </>
  );

  if (author?.isYou) {
    const meta = [
      formatClock(message.at),
      isLastYours && message.seenBy !== undefined
        ? message.seenBy
          ? `Seen by ${message.seenBy}`
          : "Sent"
        : null,
    ].filter(Boolean);
    return (
      <div className="flex flex-col items-end gap-1.5">
        {message.announcement && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-blue-700">
            <Megaphone aria-hidden className="size-3.5" />
            Announcement to {AUDIENCE_LABEL[message.announcement]}
          </p>
        )}
        {message.text && (
          <p
            className={cn(
              bubble,
              "rounded-br-md",
              message.announcement
                ? "border border-blue-200 bg-blue-50 text-slate-900"
                : "bg-blue-500 text-white",
            )}
          >
            {message.text}
          </p>
        )}
        {attachments}
        <p className="text-xs text-slate-400">
          <span className="sr-only">You · </span>
          {meta.join(" · ")}
        </p>
      </div>
    );
  }

  const role =
    author?.role === "co-organizer"
      ? "Co-organizer"
      : author?.role === "organizer"
        ? "Organizer"
        : null;

  return (
    <div className="flex gap-3">
      <div className="w-8 shrink-0">
        {showHeader && author && <Avatar name={author.name} single />}
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
        {showHeader && (
          <p className="text-xs text-slate-500">
            <span className="font-semibold text-slate-900">
              {authorName(author)}
            </span>{" "}
            {[role, formatClock(message.at)].filter(Boolean).join(" · ")}
          </p>
        )}
        {message.text && (
          <p
            className={cn(bubble, "rounded-tl-md bg-slate-100 text-slate-900")}
          >
            {message.text}
          </p>
        )}
        {attachments}
      </div>
    </div>
  );
};

const METHOD_LABEL = { even: "even", custom: "custom", "by-room": "by room" };

const SplitCard = ({ trip, splitId }: { trip: Trip; splitId: string }) => {
  const split = trip.splits.find((s) => s.id === splitId);
  if (!split) return null;
  const progress = splitProgress(split);
  return (
    <Link
      to={`${tripPath(trip.id, "splits")}?split=${split.id}`}
      className="flex w-full max-w-86 items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 transition-colors hover:border-slate-300 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
    >
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-green-50 font-bold text-green-700"
      >
        {CURRENCY_SYMBOLS[trip.currency]}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-slate-900">
          Split · {split.title}
        </span>
        <span className="block truncate text-xs text-slate-500">
          {formatMoney(split.amount, trip.currency)} ·{" "}
          {METHOD_LABEL[split.method]} ·{" "}
          {plural(split.shares.length, "person", "people")}
        </span>
      </span>
      <Badge tone={progress.done ? "success" : "warning"}>
        {progress.done
          ? "Settled"
          : `${progress.settled} of ${progress.total} paid`}
      </Badge>
    </Link>
  );
};

const AttachmentCard = ({ attachment }: { attachment: ChatAttachment }) => {
  const isFile = attachment.kind === "file";
  const Icon = isFile ? FileText : MapPin;
  return (
    <div className="flex w-full max-w-86 items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
      <span
        aria-hidden
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-lg",
          isFile ? "bg-slate-100 text-slate-600" : "bg-red-50 text-red-500",
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-slate-900">
          {attachment.name}
        </span>
        <span className="block truncate text-xs text-slate-500">
          {isFile ? `${attachment.sizeKb} KB` : attachment.address}
        </span>
      </span>
    </div>
  );
};

const Composer = ({ trip }: { trip: Trip }) => {
  const { sendMessage } = useTrips();
  const navigate = useNavigate();
  const [draft, setDraft] = useState("");
  const text = draft.trim();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!text) return;
        sendMessage(trip.id, text);
        setDraft("");
      }}
      className="flex items-center gap-2 border-t border-slate-200 p-3 sm:p-4"
    >
      <DropdownMenu>
        <DropdownMenuTrigger className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500">
          <Plus className="size-4" />
          <span className="sr-only">Share something</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="top">
          <DropdownMenuItem
            onSelect={() => navigate(`${tripPath(trip.id, "splits")}?new=1`)}
          >
            Split a cost
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => navigate(tripPath(trip.id, "itinerary"))}
          >
            Start a poll
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        aria-label="Message the group"
        placeholder="Message the group"
        value={draft}
        maxLength={2000}
        onChange={(e) => setDraft(e.target.value)}
        className={cn(inputClass, "min-w-0 flex-1")}
      />
      <Button type="submit" disabled={!text} className="h-11 shrink-0">
        Send
      </Button>
    </form>
  );
};

const AnnouncementCard = ({ trip }: { trip: Trip }) => {
  // A new key starts the form over once a post goes out.
  const [round, setRound] = useState(0);
  const [posted, setPosted] = useState(false);

  useEffect(() => {
    if (!posted) return;
    const timer = setTimeout(() => setPosted(false), 3000);
    return () => clearTimeout(timer);
  }, [posted]);

  return (
    <SectionCard title="Post an announcement">
      <p className="-mt-1.5 mb-4 text-sm text-slate-500">
        Goes to the chat and as a push notification
      </p>
      <AnnouncementForm
        key={round}
        trip={trip}
        onPosted={() => {
          setRound((n) => n + 1);
          setPosted(true);
        }}
      />
      <p role="status" className="mt-2 text-center text-xs text-green-700">
        {posted ? "Posted to the chat" : ""}
      </p>
    </SectionCard>
  );
};

const AnnouncementForm = ({
  trip,
  onPosted,
}: {
  trip: Trip;
  onPosted: () => void;
}) => {
  const { postAnnouncement } = useTrips();
  const { values, errors, setValue, validate } = useZodForm<AnnouncementValues>(
    {
      audience: "everyone",
      text: "",
      pin: true,
    },
  );
  const reach = recipients(trip, values.audience).length;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const data = validate(announcementSchema(reach));
        if (!data) return;
        postAnnouncement(trip.id, data);
        onPosted();
      }}
      className="flex flex-col gap-4"
    >
      <Field
        group
        label="Send to"
        hint={
          reach
            ? `Reaches ${plural(reach, "person", "people")}`
            : "No one in this group right now"
        }
        error={errors.audience}
      >
        {() => (
          <SegmentedTabs
            label="Send to"
            options={AUDIENCES}
            value={values.audience}
            onChange={(v) => setValue("audience", v)}
            className="w-full [&>button]:flex-1"
          />
        )}
      </Field>

      <Field label="Message" error={errors.text}>
        {(control) => (
          <textarea
            {...control}
            data-field="text"
            rows={4}
            maxLength={600}
            placeholder="Write an update for the group…"
            value={values.text}
            onChange={(e) => setValue("text", e.target.value)}
            className={cn(inputClass, "h-auto resize-none py-2.5")}
          />
        )}
      </Field>

      <div className="flex items-center justify-between gap-3">
        <label htmlFor="announcement-pin" className="text-sm text-slate-700">
          Pin to top of chat
        </label>
        <Switch
          id="announcement-pin"
          checked={values.pin}
          onCheckedChange={(v) => setValue("pin", v)}
        />
      </div>

      <Button type="submit" className="w-full">
        Post announcement
      </Button>
    </form>
  );
};

const SharedInChat = ({ trip }: { trip: Trip }) => {
  const attachments = trip.messages.map((m) => m.attachment?.kind);
  const rows = [
    {
      label: "Polls",
      value: `${trip.polls.filter((p) => p.status === "open").length} open`,
      to: tripPath(trip.id, "itinerary"),
    },
    {
      label: "Split requests",
      value: `${openSplits(trip).length} waiting`,
      to: tripPath(trip.id, "splits"),
    },
    {
      label: "Files",
      value: String(attachments.filter((k) => k === "file").length),
    },
    {
      label: "Locations",
      value: String(attachments.filter((k) => k === "location").length),
    },
  ];
  return (
    <SectionCard title="Shared in chat">
      <dl className="flex flex-col gap-2.5 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-3">
            <dt className="text-slate-500">
              {row.to ? (
                <Link
                  to={row.to}
                  className="hover:text-blue-600 hover:underline"
                >
                  {row.label}
                </Link>
              ) : (
                row.label
              )}
            </dt>
            <dd className="tabular-nums text-slate-900">{row.value}</dd>
          </div>
        ))}
      </dl>
    </SectionCard>
  );
};

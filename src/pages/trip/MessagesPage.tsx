import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  BellOff,
  CircleAlert,
  Clock,
  CloudOff,
  EllipsisVertical,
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
import { PageLoading, PageMessage } from "@/components/PageMessage";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { FormAlert } from "@/components/ui/FormAlert";
import { SectionCard } from "@/components/ui/SectionCard";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { Switch } from "@/components/ui/Switch";
import { tripPath } from "@/config/navigation";
import { useAction } from "@/hooks/useAction";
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
import { errorMessage } from "@/services/api/client";
import { useTrips } from "@/stores/trips-context";
import type {
  AnnouncementAudience,
  ChatAttachment,
  ChatMessage,
  Member,
  OutgoingMessage,
  Trip,
  TripChat,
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

export const MessagesPage = () => {
  const trip = useTripOutlet();
  const { loadChat, followChat, markChatRead } = useTrips();
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const tripId = trip.id;
  const newestId = trip.chat?.messages.at(-1)?.id;

  // Load now, then keep up with the chat live while the page is open.
  useEffect(() => {
    let current = true;
    const controller = new AbortController();
    loadChat(tripId).then(
      (from) => {
        if (!current) return;
        setError(null);
        followChat(tripId, from, controller.signal);
      },
      (failure: unknown) => current && setError(failure),
    );
    return () => {
      current = false;
      controller.abort();
    };
  }, [tripId, loadChat, followChat, attempt]);

  // What comes in while you're looking at it is read.
  useEffect(() => {
    if (!newestId) return;
    const read = () => {
      if (document.visibilityState === "visible") markChatRead(tripId);
    };
    read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, [tripId, newestId, markChatRead]);

  if (!trip.chat) {
    return error ? (
      <PageMessage
        icon={CloudOff}
        title="We couldn't load the chat"
        text={errorMessage(error, "Something went wrong on our side.")}
        action={
          <Button variant="outline" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </Button>
        }
      />
    ) : (
      <PageLoading label="Loading the chat…" />
    );
  }

  return (
    <div className="flex flex-col">
      <h1 className="sr-only">Messages</h1>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21.25rem]">
        <ChatPanel trip={trip} chat={trip.chat} />
        <div className="flex flex-col gap-5">
          <AnnouncementCard trip={trip} />
          <SharedInChat trip={trip} chat={trip.chat} />
        </div>
      </div>
    </div>
  );
};

/** Messages matching `query`, from the backend: it searches every message. */
function useMessageSearch(tripId: string, query: string) {
  const { searchMessages } = useTrips();
  const [found, setFound] = useState<{
    query: string;
    messages: ChatMessage[] | null;
    error: string;
  }>({ query: "", messages: null, error: "" });

  useEffect(() => {
    if (!query) return;
    let current = true;
    // Wait for typing to stop.
    const timer = setTimeout(() => {
      searchMessages(tripId, query).then(
        (messages) => current && setFound({ query, messages, error: "" }),
        (failure: unknown) =>
          current &&
          setFound({
            query,
            messages: null,
            error: errorMessage(failure, "We couldn't search the chat."),
          }),
      );
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [tripId, query, searchMessages]);

  // Results for an earlier query don't count.
  return found.query === query ? found : { messages: null, error: "" };
}

/** What an organizer can do to a message in the chat. */
interface MessageActions {
  pinnedId: string | undefined;
  onPin: (message: ChatMessage) => void;
  onUnpin: (message: ChatMessage) => void;
  onDelete: (message: ChatMessage) => void;
}

/** Your messages that aren't saved yet, and what you can do to them. */
interface Outbox {
  messages: OutgoingMessage[];
  onResend: (message: OutgoingMessage) => void;
  onDiscard: (message: OutgoingMessage) => void;
}

const ChatPanel = ({ trip, chat }: { trip: Trip; chat: TripChat }) => {
  const {
    setChatMuted,
    pinMessage,
    unpinMessage,
    deleteMessage,
    loadEarlierMessages,
    resendMessage,
    discardMessage,
  } = useTrips();
  /** Kept while the dialog closes, so its text doesn't change. */
  const [deleting, setDeleting] = useState<ChatMessage | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [params] = useSearchParams();
  const rawQuery = params.get("q") ?? "";
  const query = rawQuery.trim();
  const search = useMessageSearch(trip.id, query);
  const { pending, error, run } = useAction();
  const members = new Map(trip.members.map((m) => [m.id, m]));
  const pinned = chat.pinned;
  const shown = query ? (search.messages ?? []) : chat.messages;
  const actions: MessageActions = {
    pinnedId: pinned?.id,
    onPin: (message) =>
      void run(
        () => pinMessage(trip.id, message.id),
        "We couldn't pin the message. Try again.",
      ),
    onUnpin: (message) =>
      void run(
        () => unpinMessage(trip.id, message.id),
        "We couldn't unpin the message. Try again.",
      ),
    onDelete: (message) => {
      setDeleting(message);
      setDeleteOpen(true);
    },
  };
  const outbox: Outbox = {
    // Search results are only saved messages.
    messages: query ? [] : chat.outgoing,
    onResend: (message) => resendMessage(trip.id, message.localId),
    onDiscard: (message) => discardMessage(trip.id, message.localId),
  };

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
          aria-pressed={chat.muted}
          onClick={() =>
            void run(
              () => setChatMuted(trip.id, !chat.muted),
              "We couldn't change your chat notifications. Try again.",
            )
          }
          className="shrink-0"
        >
          {chat.muted && <BellOff aria-hidden className="size-4" />}
          {chat.muted ? "Unmute" : "Mute for me"}
        </Button>
      </div>

      {error && (
        <p
          role="alert"
          className="border-b border-red-100 bg-red-50 px-4 py-2.5 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {pinned && !query && (
        <div className="flex items-center gap-3 border-b border-slate-200 bg-blue-50/60 px-4 py-2.5">
          <Pin
            aria-hidden
            className="size-4 shrink-0 rotate-45 text-blue-600"
          />
          <p className="min-w-0 flex-1 truncate text-sm text-slate-700">
            <span className="font-semibold text-slate-900">
              Pinned · {authorName(pinned, members)}:
            </span>{" "}
            {pinned.text}
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() => actions.onUnpin(pinned)}
            className="shrink-0 cursor-pointer rounded-md p-1 text-slate-500 hover:bg-blue-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed"
          >
            <X className="size-4" />
            <span className="sr-only">Unpin</span>
          </button>
        </div>
      )}

      {query && (
        <p
          role="status"
          className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-600"
        >
          {search.error ||
            (search.messages
              ? `${plural(search.messages.length, "message")} matching “${query}”`
              : `Searching for “${query}”…`)}
        </p>
      )}

      <MessageList
        trip={trip}
        messages={shown}
        members={members}
        searching={!!query}
        actions={actions}
        outbox={outbox}
        earlier={
          !query && chat.earlierBefore
            ? () =>
                run(
                  () => loadEarlierMessages(trip.id),
                  "We couldn't load earlier messages. Try again.",
                )
            : undefined
        }
      />
      <Composer trip={trip} />

      {deleting && (
        <ConfirmDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title="Delete this message?"
          description={
            deleting.authorId === trip.members.find((m) => m.isYou)?.id
              ? "It shows as deleted for everyone."
              : `${authorName(deleting, members)}'s message shows as deleted for everyone.`
          }
          confirmLabel="Delete"
          cancelLabel="Keep it"
          onConfirm={() => deleteMessage(trip.id, deleting.id)}
          errorMessage="We couldn't delete the message. Try again."
        />
      )}
    </section>
  );
};

/** "You", their short name, or the name they had if they've left the trip. */
function authorName(message: ChatMessage, members: Map<string, Member>) {
  const member = members.get(message.authorId ?? "");
  if (member?.isYou) return "You";
  const name = member?.name ?? message.authorName;
  return name ? shortName(name) : "Someone";
}

const MessageList = ({
  trip,
  messages,
  members,
  searching,
  actions,
  outbox,
  earlier,
}: {
  trip: Trip;
  messages: ChatMessage[];
  members: Map<string, Member>;
  searching: boolean;
  actions: MessageActions;
  outbox: Outbox;
  /** Loads the page before these, when there is one. */
  earlier?: () => Promise<unknown>;
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const you = trip.members.find((m) => m.isYou);
  const lastYours = [...messages]
    .reverse()
    .find((m) => m.authorId && m.authorId === you?.id);
  // Yours that aren't saved yet go last, grouped like the rest.
  const rows: { message: ChatMessage; outgoing?: OutgoingMessage }[] = [
    ...messages.map((message) => ({ message })),
    ...outbox.messages.map((outgoing) => ({
      message: {
        id: outgoing.localId,
        authorId: you?.id,
        text: outgoing.text,
        at: outgoing.at,
        attachment: outgoing.file && {
          kind: "file" as const,
          name: outgoing.file.name,
          url: null,
          sizeKb: outgoing.file.sizeKb,
          isPrivate: true,
        },
      },
      outgoing,
    })),
  ];
  const newest = rows.at(-1)?.message.id;

  // Start at the newest message, and follow new ones as they arrive.
  // Loading earlier ones keeps the newest in place.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [newest]);

  if (!rows.length) {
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
      {earlier && (
        <Button
          variant="outline"
          isLoading={loadingEarlier}
          onClick={async () => {
            setLoadingEarlier(true);
            await earlier();
            setLoadingEarlier(false);
          }}
          className="mb-3 self-center"
        >
          Load earlier messages
        </Button>
      )}
      {rows.map(({ message, outgoing }, index) => {
        const previous = rows[index - 1]?.message;
        const day = formatDayLabel(message.at);
        const newDay = !previous || formatDayLabel(previous.at) !== day;
        const startsGroup =
          newDay ||
          previous.authorId !== message.authorId ||
          previous.authorName !== message.authorName ||
          !!message.system ||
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
              members={members}
              showHeader={startsGroup}
              isLastYours={message === lastYours}
              actions={actions}
              outgoing={
                outgoing && {
                  message: outgoing,
                  onResend: () => outbox.onResend(outgoing),
                  onDiscard: () => outbox.onDiscard(outgoing),
                }
              }
            />
          </div>
        );
      })}
    </div>
  );
};

const bubble =
  "max-w-[min(34rem,85%)] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[15px]";

const MessageMenu = ({
  message,
  actions,
}: {
  message: ChatMessage;
  actions: MessageActions;
}) => {
  const pinned = actions.pinnedId === message.id;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 opacity-0 hover:bg-slate-100 hover:text-slate-700 focus-visible:opacity-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 group-hover:opacity-100 data-[state=open]:opacity-100 pointer-coarse:opacity-100">
        <EllipsisVertical className="size-4" />
        <span className="sr-only">Message actions</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          onSelect={() =>
            pinned ? actions.onUnpin(message) : actions.onPin(message)
          }
        >
          {pinned ? "Unpin message" : "Pin message"}
        </DropdownMenuItem>
        <DropdownMenuItem
          className="text-red-600 data-highlighted:bg-red-50"
          onSelect={() => actions.onDelete(message)}
        >
          Delete message
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const MessageItem = ({
  trip,
  message,
  members,
  showHeader,
  isLastYours,
  actions,
  outgoing,
}: {
  trip: Trip;
  message: ChatMessage;
  members: Map<string, Member>;
  showHeader: boolean;
  isLastYours: boolean;
  actions: MessageActions;
  /** Set while it's sending, or when it didn't send. */
  outgoing?: {
    message: OutgoingMessage;
    onResend: () => void;
    onDiscard: () => void;
  };
}) => {
  const author = members.get(message.authorId ?? "");
  if (message.system) {
    return (
      <p className="flex justify-center">
        <span className="rounded-full bg-slate-100 px-3 py-1 text-center text-xs text-slate-600">
          {message.text}
        </span>
      </p>
    );
  }
  if (message.deleted) {
    message = { ...message, text: "This message was deleted" };
  }

  const attachments = (
    <>
      {message.splitId && <SplitCard trip={trip} splitId={message.splitId} />}
      {message.attachment && (
        <AttachmentCard
          trip={trip}
          message={message}
          attachment={message.attachment}
          // Not saved yet, so there's nothing to open.
          sent={!outgoing}
        />
      )}
    </>
  );
  const yours = !!outgoing || !!author?.isYou;
  const failed = !!outgoing?.message.failed;
  // A message that didn't send has a warning beside it, not the menu.
  const menu = failed ? (
    <CircleAlert aria-hidden className="size-4.5 shrink-0 text-red-600" />
  ) : (
    !message.deleted &&
    !outgoing && <MessageMenu message={message} actions={actions} />
  );
  /** The menu goes beside the text, or the attachment when there's none. */
  const withMenu = (node: ReactNode) =>
    menu ? (
      <div
        className={cn(
          "group flex w-full items-center gap-1",
          yours && "flex-row-reverse",
        )}
      >
        {node}
        {menu}
      </div>
    ) : (
      node
    );

  if (yours) {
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
        {message.text &&
          withMenu(
            <p
              className={cn(
                bubble,
                "rounded-br-md",
                message.deleted
                  ? "border border-slate-200 italic text-slate-500"
                  : message.announcement
                    ? "border border-blue-200 bg-blue-50 text-slate-900"
                    : "bg-blue-500 text-white",
              )}
            >
              {message.text}
            </p>,
          )}
        {message.text ? attachments : withMenu(attachments)}
        {outgoing ? (
          <OutgoingStatus {...outgoing} />
        ) : (
          <p className="text-xs text-slate-400">
            <span className="sr-only">You · </span>
            {meta.join(" · ")}
          </p>
        )}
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
              {authorName(message, members)}
            </span>{" "}
            {[role, formatClock(message.at)].filter(Boolean).join(" · ")}
          </p>
        )}
        {message.text &&
          withMenu(
            <p
              className={cn(
                bubble,
                "rounded-tl-md bg-slate-100 text-slate-900",
                message.deleted && "italic text-slate-500",
              )}
            >
              {message.text}
            </p>,
          )}
        {message.text ? attachments : withMenu(attachments)}
      </div>
    </div>
  );
};

const statusLink =
  "cursor-pointer rounded-sm font-medium underline-offset-2 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500";

/** Under a message of yours that isn't saved yet. */
const OutgoingStatus = ({
  message,
  onResend,
  onDiscard,
}: {
  message: OutgoingMessage;
  onResend: () => void;
  onDiscard: () => void;
}) =>
  message.failed ? (
    <p className="flex flex-wrap items-center justify-end gap-x-1.5 text-xs text-red-700">
      <span className="sr-only">You · </span>
      Not sent
      <span aria-hidden>·</span>
      <button type="button" onClick={onResend} className={statusLink}>
        Resend
      </button>
      <span aria-hidden>·</span>
      <button
        type="button"
        onClick={onDiscard}
        className={cn(statusLink, "text-slate-500")}
      >
        Remove
      </button>
    </p>
  ) : (
    <p className="flex items-center gap-1 text-xs text-slate-400">
      <span className="sr-only">You · </span>
      {formatClock(message.at)} ·
      <Clock aria-hidden className="size-3" />
      Sending
    </p>
  );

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

/** Only web links open: a file's link is whatever the sender gave. */
const safeUrl = (url: string) => (/^https?:\/\//i.test(url) ? url : null);

const AttachmentCard = ({
  trip,
  message,
  attachment,
  sent,
}: {
  trip: Trip;
  message: ChatMessage;
  attachment: ChatAttachment;
  sent: boolean;
}) => {
  const isFile = attachment.kind === "file";
  const Icon = isFile ? FileText : MapPin;
  const privateFile = isFile && attachment.isPrivate;
  const href =
    isFile && !privateFile && attachment.url ? safeUrl(attachment.url) : null;
  const detail = isFile
    ? attachment.sizeKb
      ? `${attachment.sizeKb} KB`
      : "File"
    : attachment.address;
  const card =
    "flex w-full max-w-86 items-center gap-3 rounded-xl border border-slate-200 bg-white p-3";
  const content = (
    <>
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
        <span className="block truncate text-xs text-slate-500">{detail}</span>
      </span>
    </>
  );
  const clickable = cn(
    card,
    "cursor-pointer text-left transition-colors hover:border-slate-300 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500",
  );
  if (privateFile && sent) {
    return (
      <PrivateFileCard trip={trip} message={message} className={clickable}>
        {content}
      </PrivateFileCard>
    );
  }
  return href ? (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={clickable}
    >
      {content}
    </a>
  ) : (
    <div className={card}>{content}</div>
  );
};

/**
 * A private file's link only lasts a few minutes, so a fresh one is fetched
 * each time it's opened.
 */
const PrivateFileCard = ({
  trip,
  message,
  className,
  children,
}: {
  trip: Trip;
  message: ChatMessage;
  className: string;
  children: ReactNode;
}) => {
  const { chatFileLink } = useTrips();
  const [state, setState] = useState<"idle" | "opening" | "failed">("idle");
  /** Shown when the browser wouldn't open a tab, to click instead. */
  const [blocked, setBlocked] = useState<string | null>(null);

  const open = async () => {
    setBlocked(null);
    setState("opening");
    const tab = window.open("", "_blank");
    // The file mustn't be able to reach back into this page.
    if (tab) tab.opener = null;
    const url = await chatFileLink(trip.id, message).then(
      (link) => (link ? safeUrl(link) : null),
      () => null,
    );
    if (!url) {
      tab?.close();
      setState("failed");
      return;
    }
    setState("idle");
    if (tab) tab.location.replace(url);
    else setBlocked(url);
  };

  return (
    <div className="flex flex-col gap-1">
      {blocked ? (
        <a
          href={blocked}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setBlocked(null)}
          className={className}
        >
          {children}
        </a>
      ) : (
        <button
          type="button"
          aria-busy={state === "opening"}
          disabled={state === "opening"}
          onClick={() => void open()}
          className={className}
        >
          {children}
          <span className="sr-only"> (opens in a new tab)</span>
        </button>
      )}
      <p
        role="status"
        className={cn(
          "text-xs",
          state === "failed"
            ? "text-red-600"
            : blocked
              ? "text-slate-500"
              : "sr-only",
        )}
      >
        {state === "failed"
          ? "We couldn't open the file. Try again."
          : blocked
            ? "Your browser stopped the new tab. Click the file again to open it."
            : ""}
      </p>
    </div>
  );
};

/** The biggest file that can be shared in the chat. */
const MAX_CHAT_FILE_MB = 25;

const Composer = ({ trip }: { trip: Trip }) => {
  const { sendMessage, sendFile } = useTrips();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [fileProblem, setFileProblem] = useState("");
  const text = draft.trim();
  const cancelled = trip.status === "cancelled";

  const shareFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_CHAT_FILE_MB * 1024 * 1024) {
      setFileProblem(
        `${file.name} is too big. Share files up to ${MAX_CHAT_FILE_MB} MB.`,
      );
      return;
    }
    setFileProblem("");
    // Uploaded privately: it shows straight away, and can be sent again
    // from the chat if it fails.
    sendFile(trip.id, file);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!text || cancelled) return;
        // It shows in the chat straight away, and can be sent again from
        // there if it fails.
        sendMessage(trip.id, text);
        setDraft("");
      }}
      className="flex flex-wrap items-center gap-2 border-t border-slate-200 p-3 sm:p-4"
    >
      <DropdownMenu>
        <DropdownMenuTrigger className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500">
          <Plus className="size-4" />
          <span className="sr-only">Share something</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="top">
          <DropdownMenuItem
            disabled={cancelled}
            onSelect={() => fileInput.current?.click()}
          >
            Share a file
          </DropdownMenuItem>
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
        placeholder={
          cancelled ? "This trip was cancelled" : "Message the group"
        }
        disabled={cancelled}
        value={draft}
        maxLength={2000}
        onChange={(e) => setDraft(e.target.value)}
        className={cn(inputClass, "min-w-0 flex-1")}
      />
      <Button
        type="submit"
        disabled={!text || cancelled}
        className="h-11 shrink-0"
      >
        Send
      </Button>
      <input
        ref={fileInput}
        type="file"
        tabIndex={-1}
        aria-hidden
        className="sr-only"
        onChange={(e) => {
          shareFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {fileProblem && (
        <p role="alert" className="w-full text-xs text-red-600">
          {fileProblem}
        </p>
      )}
    </form>
  );
};

const AnnouncementCard = ({ trip }: { trip: Trip }) => {
  // A new key starts the form over once a post goes out.
  const [round, setRound] = useState(0);
  const [posted, setPosted] = useState("");

  useEffect(() => {
    if (!posted) return;
    const timer = setTimeout(() => setPosted(""), 4000);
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
        onPosted={(notified) => {
          setRound((n) => n + 1);
          setPosted(
            notified
              ? `Posted · ${plural(notified, "person", "people")} notified`
              : "Posted to the chat",
          );
        }}
      />
      <p role="status" className="mt-2 text-center text-xs text-green-700">
        {posted}
      </p>
    </SectionCard>
  );
};

const AnnouncementForm = ({
  trip,
  onPosted,
}: {
  trip: Trip;
  /** With how many people were notified. */
  onPosted: (notified: number) => void;
}) => {
  const { postAnnouncement } = useTrips();
  const { pending, error, run } = useAction();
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
      onSubmit={async (e) => {
        e.preventDefault();
        const data = validate(announcementSchema(reach));
        if (!data) return;
        let notified = 0;
        const done = await run(async () => {
          notified = await postAnnouncement(trip.id, data);
        }, "We couldn't post the announcement. Try again.");
        if (done) onPosted(notified);
      }}
      className="flex flex-col gap-4"
    >
      <FormAlert message={error} />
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

      <Button type="submit" isLoading={pending} className="w-full">
        Post announcement
      </Button>
    </form>
  );
};

const SharedInChat = ({ trip, chat }: { trip: Trip; chat: TripChat }) => {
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
    { label: "Files", value: String(chat.files) },
    { label: "Locations", value: String(chat.locations) },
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

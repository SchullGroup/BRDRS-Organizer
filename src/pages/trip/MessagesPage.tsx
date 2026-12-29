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
  ChevronRight,
  CircleAlert,
  Clock,
  EllipsisVertical,
  FileText,
  MapPin,
  Megaphone,
  Pin,
  Plus,
  X,
} from "lucide-react";
import { Empty, RowLink } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { Field, inputClass } from "@/components/form/Field";
import { PageLoading, PageMessage } from "@/components/PageMessage";
import { Avatar } from "@/components/ui/Avatar";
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
} from "@/components/format";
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
  { value: "going", label: "Going" },
  { value: "unpaid", label: "Still owe" },
] as const;

const AUDIENCE_LABEL: Record<AnnouncementAudience, string> = {
  everyone: "everyone",
  going: "people going",
  unpaid: "people who still owe",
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
        mood="oops"
        title="We couldn’t load the chat"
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
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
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
            error: errorMessage(failure, "We couldn’t search the chat."),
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
        "We couldn’t pin the message. Try again.",
      ),
    onUnpin: (message) =>
      void run(
        () => unpinMessage(trip.id, message.id),
        "We couldn’t unpin the message. Try again.",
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
      className="k-card flush flex h-[calc(100dvh-8.5rem)] min-h-120 flex-col xl:h-[calc(100dvh-9rem)]"
    >
      <div className="flex items-center gap-3 border-b border-(--line) px-5 py-4 sm:px-6">
        <div className="min-w-0 flex-1">
          <h2 id="chat-title" className="k-h2">
            Trip chat
          </h2>
          <p className="text-[15px] text-(--soft)">
            {plural(trip.members.length, "person", "people")}. Nobody else can
            read it.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          aria-pressed={chat.muted}
          disabled={pending}
          onClick={async () => {
            const done = await run(
              () => setChatMuted(trip.id, !chat.muted),
              "We couldn’t change your chat notifications. Try again.",
            );
            if (done) toast(chat.muted ? "Chat unmuted" : "Chat muted for you");
          }}
          className="shrink-0"
        >
          {chat.muted && <BellOff aria-hidden />}
          {chat.muted ? "Unmute" : "Mute"}
        </Button>
      </div>

      {error && (
        <p
          role="alert"
          className="bg-(--raise) px-5 py-3 text-[15px] font-semibold sm:px-6"
        >
          {error}
        </p>
      )}

      {pinned && !query && (
        <div className="flex items-start gap-3 bg-(--raise) py-3 pr-3 pl-5 sm:pl-6">
          <Pin
            aria-hidden
            className="mt-0.5 size-4.5 shrink-0 rotate-45 text-(--ink)"
          />
          <p className="line-clamp-2 min-w-0 flex-1 text-[15px]">
            <b className="font-semibold">
              Pinned by{" "}
              {authorName(pinned, members) === "You"
                ? "you"
                : authorName(pinned, members)}
              .
            </b>{" "}
            {pinned.text}
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() => actions.onUnpin(pinned)}
            className="o-icon -my-2"
          >
            <X aria-hidden />
            <span className="sr-only">Unpin</span>
          </button>
        </div>
      )}

      {query && (
        <p
          role="status"
          className="bg-(--raise) px-5 py-3 text-[15px] text-(--soft) sm:px-6"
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
                  "We couldn’t load earlier messages. Try again.",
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
              : `${authorName(deleting, members)}’s message shows as deleted for everyone.`
          }
          confirmLabel="Delete it"
          cancelLabel="Keep it"
          onConfirm={async () => {
            await deleteMessage(trip.id, deleting.id);
            toast("Message deleted");
          }}
          errorMessage="We couldn’t delete the message. Try again."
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
      <div className="relative grid flex-1 place-items-center overflow-y-auto">
        {searching ? (
          <Empty title="No messages match">Try a different word.</Empty>
        ) : (
          <Empty mood="hello" title="Say hello">
            Nobody has written anything yet. What you post here goes to everyone
            on the trip.
          </Empty>
        )}
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      role="log"
      aria-label="Messages"
      className="relative flex flex-1 flex-col gap-1 overflow-y-auto px-5 py-6 sm:px-6"
    >
      {earlier && (
        <Button
          variant="outline"
          size="sm"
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
              <p className="mt-2 mb-4 text-center text-[14px] font-semibold text-(--faint)">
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
  "max-w-[min(34rem,85%)] whitespace-pre-wrap break-words rounded-[20px] px-4 py-2.5 text-[15.5px] leading-normal";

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
      <DropdownMenuTrigger className="o-icon tap size-9 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 pointer-coarse:opacity-100">
        <EllipsisVertical aria-hidden />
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
          className="bad"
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
        <span className="text-center text-[14px] text-(--soft)">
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
    <CircleAlert aria-hidden className="size-4.5 shrink-0 text-(--bad)" />
  ) : (
    !message.deleted &&
    !outgoing && <MessageMenu message={message} actions={actions} />
  );
  /** The menu goes beside the text, or the attachment when there's none. */
  const withMenu = (node: ReactNode) =>
    menu ? (
      <div
        className={cn(
          "group flex w-full min-w-0 items-center gap-1 *:first:min-w-0",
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
          ? `seen by ${message.seenBy}`
          : "sent"
        : null,
    ].filter(Boolean);
    return (
      <div className="flex flex-col items-end gap-1.5">
        {message.announcement && (
          <p className="flex items-center gap-2 text-[14px] font-semibold text-(--ink)">
            <Megaphone aria-hidden className="size-4" />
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
                  ? "bg-(--raise) text-(--faint)"
                  : message.announcement
                    ? "bg-(--tint) text-(--text) shadow-[inset_0_0_0_1.5px_var(--ink)]"
                    : "bg-(--blue) text-white",
              )}
            >
              {message.text}
            </p>,
          )}
        {message.text ? attachments : withMenu(attachments)}
        {outgoing ? (
          <OutgoingStatus {...outgoing} />
        ) : (
          <p className="text-[14px] text-(--faint)">
            <span className="sr-only">You, </span>
            {meta.join(", ")}
          </p>
        )}
      </div>
    );
  }

  const role =
    author?.role === "co-organizer"
      ? "Co-organiser"
      : author?.role === "organizer"
        ? "Organiser"
        : null;

  return (
    <div className="flex gap-3">
      <div className="w-10 shrink-0">
        {showHeader && author && <Avatar name={author.name} />}
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
        {showHeader && (
          <p className="text-[14px] text-(--soft)">
            <b className="mr-1 font-semibold text-(--text)">
              {authorName(message, members)}
            </b>{" "}
            {[role, formatClock(message.at)].filter(Boolean).join(", ")}
          </p>
        )}
        {message.text &&
          withMenu(
            <p
              className={cn(
                bubble,
                "rounded-tl-md bg-(--raise) text-(--text)",
                message.deleted && "text-(--faint)",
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

const statusLink = "k-link cursor-pointer text-[14px]";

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
    <p className="flex flex-wrap items-center justify-end gap-x-3 text-[14px] font-semibold text-(--bad)">
      <span className="sr-only">Your message, </span>
      Didn’t send
      <button type="button" onClick={onResend} className={statusLink}>
        Try again
      </button>
      <button
        type="button"
        onClick={onDiscard}
        className={cn(statusLink, "text-(--soft)")}
      >
        Remove
      </button>
    </p>
  ) : (
    <p className="flex items-center gap-1 text-[14px] text-(--faint)">
      <Clock aria-hidden className="size-3.5" />
      Sending
    </p>
  );

const SplitCard = ({ trip, splitId }: { trip: Trip; splitId: string }) => {
  const split = trip.splits.find((s) => s.id === splitId);
  if (!split) return null;
  const progress = splitProgress(split);
  return (
    <Link
      to={`${tripPath(trip.id, "splits")}?split=${split.id}`}
      className="flex w-full max-w-86 items-center gap-3.5 rounded-(--r) bg-(--raise) p-3.5 transition-colors hover:bg-(--line) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--ink)"
    >
      <span
        aria-hidden
        className="grid size-11 shrink-0 place-items-center rounded-full bg-(--good-bg) text-lg font-bold text-(--good)"
      >
        {CURRENCY_SYMBOLS[trip.currency]}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-(--text)">
          {split.title}
        </span>
        <span className="block text-[14px] text-(--soft)">
          {formatMoney(split.amount, trip.currency)} between{" "}
          {plural(split.shares.length, "person", "people")}.{" "}
          {progress.done
            ? "All paid back"
            : `${progress.settled} of ${progress.total} paid back`}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-(--faint)" />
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
    "flex w-full max-w-86 items-center gap-3.5 rounded-(--r) bg-(--raise) p-3.5";
  const content = (
    <>
      <span
        aria-hidden
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-full",
          isFile ? "bg-(--line) text-(--text)" : "bg-(--warn-bg) text-(--warn)",
        )}
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-(--text)">
          {attachment.name}
        </span>
        <span className="block truncate text-[14px] text-(--soft)">
          {detail}
        </span>
      </span>
    </>
  );
  const clickable = cn(
    card,
    "cursor-pointer text-left transition-colors hover:bg-(--line) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--ink)",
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
    <div className="flex min-w-0 flex-col gap-1">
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
          "text-[14px]",
          state === "failed"
            ? "text-(--bad)"
            : blocked
              ? "text-(--soft)"
              : "sr-only",
        )}
      >
        {state === "failed"
          ? "We couldn’t open the file. Try again."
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

  const [dropping, setDropping] = useState(false);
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
      // Anywhere on the message bar: its file input has no box of its own to drop on.
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        setDropping(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setDropping(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDropping(false);
        shareFile(e.dataTransfer.files[0]);
      }}
      data-over={dropping ? "" : undefined}
      onSubmit={(e) => {
        e.preventDefault();
        if (!text || cancelled) return;
        // It shows in the chat straight away, and can be sent again from
        // there if it fails.
        sendMessage(trip.id, text);
        setDraft("");
      }}
      className="flex flex-wrap items-center gap-2 border-t border-(--line) p-3 sm:px-4"
    >
      <DropdownMenu>
        <DropdownMenuTrigger className="o-icon size-12 bg-(--raise) text-(--text)">
          <Plus aria-hidden />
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
            onSelect={() =>
              navigate(`${tripPath(trip.id, "itinerary")}?new=poll`)
            }
          >
            Start a poll
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        aria-label="Message the group"
        placeholder={cancelled ? "Trip cancelled" : "Message the group"}
        disabled={cancelled}
        value={draft}
        maxLength={2000}
        onChange={(e) => setDraft(e.target.value)}
        className={cn(inputClass, "min-w-0 flex-1 rounded-full px-5")}
      />
      <Button
        type="submit"
        disabled={!text || cancelled}
        className="min-h-12 shrink-0"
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
        <p role="alert" className="o-err w-full px-2">
          {fileProblem}
        </p>
      )}
    </form>
  );
};

const AnnouncementCard = ({ trip }: { trip: Trip }) => {
  // A new key starts the form over once a post goes out.
  const [round, setRound] = useState(0);

  return (
    <SectionCard
      title="Make an announcement"
      note="It goes in the chat and to people’s phones."
    >
      <AnnouncementForm
        key={round}
        trip={trip}
        onPosted={(notified) => {
          setRound((n) => n + 1);
          toast(
            notified
              ? `Posted. ${plural(notified, "person", "people")} told`
              : "Posted in the chat",
          );
        }}
      />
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
        }, "We couldn’t post the announcement. Try again.");
        if (done) onPosted(notified);
      }}
      className="flex flex-col gap-5"
    >
      <FormAlert message={error} />
      <Field
        group
        label="Who should see it?"
        hint={
          reach
            ? `That’s ${plural(reach, "person", "people")}.`
            : "There’s nobody in this group right now."
        }
        error={errors.audience}
      >
        {() => (
          <SegmentedTabs
            label="Send to"
            options={AUDIENCES}
            value={values.audience}
            onChange={(v) => setValue("audience", v)}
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
            placeholder="What do they need to know?"
            value={values.text}
            onChange={(e) => setValue("text", e.target.value)}
            className={inputClass}
          />
        )}
      </Field>

      <div className="flex items-center justify-between gap-3">
        <label htmlFor="announcement-pin" className="o-label">
          Keep it at the top of the chat
        </label>
        <Switch
          id="announcement-pin"
          checked={values.pin}
          onCheckedChange={(v) => setValue("pin", v)}
        />
      </div>

      <Button type="submit" isLoading={pending} className="w-full">
        Post it
      </Button>
    </form>
  );
};

const SharedInChat = ({ trip, chat }: { trip: Trip; chat: TripChat }) => {
  const polls = trip.polls.filter((p) => p.status === "open").length;
  const splits = openSplits(trip).length;
  const shared = [
    chat.files && plural(chat.files, "file"),
    chat.locations && plural(chat.locations, "place"),
  ].filter(Boolean);
  return (
    <SectionCard flush title="From the chat">
      <RowLink
        to={tripPath(trip.id, "itinerary")}
        title={polls ? `${plural(polls, "poll")} still open` : "No open polls"}
      />
      <RowLink
        to={tripPath(trip.id, "splits")}
        title={
          splits
            ? `${plural(splits, "split")} waiting to be paid back`
            : "No splits to pay back"
        }
      />
      {shared.length > 0 && (
        <p className="border-t border-(--line) px-6 py-4 text-[15px] text-(--soft)">
          {shared.join(" and ")} shared so far
        </p>
      )}
    </SectionCard>
  );
};

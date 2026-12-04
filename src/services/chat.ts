/**
 * A trip's chat and announcements, from BRDRS-BACKEND's
 * /group-trips/:id/chat and /group-trips/:id/announcements routes.
 */
import { api } from "@/services/api/client";
import { tripUrl } from "@/services/trips";
import type { AnnouncementAudience, ChatMessage, TripChat } from "@/types/trip";

/* ---------- Backend shapes ---------- */

type BackendAudience = "EVERYONE" | "GOING" | "UNPAID";

interface BackendMessage {
  id: string;
  type: "TEXT" | "ANNOUNCEMENT" | "SYSTEM" | "SPLIT" | "FILE" | "LOCATION";
  body: string | null;
  deleted: boolean;
  audience: BackendAudience | null;
  metadata: Record<string, unknown> | null;
  sender: { memberId: string | null; name: string } | null;
  seenBy: number;
  createdAt: string;
}

interface BackendChat {
  muted: boolean;
  unread: number;
  pinned: BackendMessage | null;
  messages: BackendMessage[];
  nextBefore: string | null;
}

/** What changed since `after`, from the live updates call. */
interface BackendChatUpdates {
  /** New ones only, oldest first. */
  messages: BackendMessage[];
  deletedIds: string[];
  pinned: BackendMessage | null;
  pinnedCount: number;
  unread: number;
  /** More new messages are waiting: ask again straight away. */
  hasMore: boolean;
  /** Send back as `after` next time. */
  serverTime: string;
}

interface BackendShared {
  files: number;
  locations: number;
}

/* ---------- Mapping ---------- */

const AUDIENCES: Record<BackendAudience, AnnouncementAudience> = {
  EVERYONE: "everyone",
  GOING: "going",
  UNPAID: "unpaid",
};

const BACKEND_AUDIENCES = Object.fromEntries(
  Object.entries(AUDIENCES).map(([backend, app]) => [app, backend]),
) as Record<AnnouncementAudience, BackendAudience>;

const text = (value: unknown) => (typeof value === "string" ? value : "");

function toMessage(message: BackendMessage): ChatMessage {
  const meta = message.metadata ?? {};
  const base: ChatMessage = {
    id: message.id,
    system: message.type === "SYSTEM",
    authorId: message.sender?.memberId ?? undefined,
    authorName: message.sender?.name,
    text: message.body ?? "",
    at: message.createdAt,
    deleted: message.deleted,
    seenBy: message.sender ? message.seenBy : undefined,
    announcement: message.audience ? AUDIENCES[message.audience] : undefined,
  };
  if (message.deleted) return base;
  if (message.type === "SPLIT" && !meta.removed) {
    return { ...base, splitId: text(meta.splitId) || undefined };
  }
  if (message.type === "FILE") {
    const size = Number(meta.size);
    return {
      ...base,
      attachment: {
        kind: "file",
        name: text(meta.name) || "File",
        // A private file's link lasts about 5 minutes: reload for a new one.
        url: text(meta.url) || null,
        sizeKb: size ? Math.max(1, Math.round(size / 1024)) : undefined,
        isPrivate: meta.isPrivate === true,
      },
    };
  }
  if (message.type === "LOCATION") {
    const lat = Number(meta.latitude);
    const lng = Number(meta.longitude);
    return {
      ...base,
      attachment: {
        kind: "location",
        name: text(meta.name) || "Location",
        address: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      },
    };
  }
  return base;
}

/* ---------- Requests ---------- */

const chatUrl = (tripId: string, path = "") => tripUrl(tripId, `/chat${path}`);

const messageUrl = (tripId: string, messageId: string, path = "") =>
  chatUrl(tripId, `/messages/${encodeURIComponent(messageId)}${path}`);

/** Oldest first, as the chat shows them. */
const page = (chat: BackendChat) => chat.messages.map(toMessage);

export const chatService = {
  /** The latest messages, and what the side panel shows. */
  get: async (tripId: string): Promise<TripChat> => {
    const [chat, shared] = await Promise.all([
      api.get<BackendChat>(chatUrl(tripId)),
      api.get<BackendShared>(chatUrl(tripId, "/shared")),
    ]);
    return {
      messages: page(chat),
      pinned: chat.pinned ? toMessage(chat.pinned) : null,
      muted: chat.muted,
      earlierBefore: chat.nextBefore,
      files: shared.files,
      locations: shared.locations,
      outgoing: [],
      unread: chat.unread ?? 0,
    };
  },

  /**
   * What changed since `after`: new messages (oldest first), deleted ones,
   * the pinned message and the unread count. With `wait`, the request stays
   * open up to that many seconds (25 at most) until something changes. Ask
   * again with the returned `serverTime`, straight away if `hasMore`.
   */
  updates: async (
    tripId: string,
    after: string,
    wait: number,
    signal?: AbortSignal,
  ) => {
    const update = await api.get<BackendChatUpdates>(chatUrl(tripId), {
      query: { after, wait },
      signal,
    });
    return {
      messages: update.messages.map(toMessage),
      deletedIds: update.deletedIds,
      pinned: update.pinned ? toMessage(update.pinned) : null,
      unread: update.unread,
      hasMore: update.hasMore,
      serverTime: update.serverTime,
    };
  },

  /** The page of messages before `before`. */
  earlier: async (tripId: string, before: string) => {
    const chat = await api.get<BackendChat>(chatUrl(tripId), {
      query: { before },
    });
    return { messages: page(chat), earlierBefore: chat.nextBefore };
  },

  /**
   * A fresh link to a private file shared in the chat: links only last a few
   * minutes, so it's fetched again with the message. Null if it can't be made.
   */
  fileLink: async (tripId: string, message: { id: string; at: string }) => {
    // The page of messages up to and including this one.
    const before = new Date(Date.parse(message.at) + 1).toISOString();
    const chat = await api.get<BackendChat>(chatUrl(tripId), {
      query: { before, limit: 5 },
    });
    const found = page(chat).find((m) => m.id === message.id);
    return found?.attachment?.kind === "file" ? found.attachment.url : null;
  },

  /** Messages whose text has `query` in it, the latest 100. */
  search: async (tripId: string, query: string) =>
    page(
      await api.get<BackendChat>(chatUrl(tripId), {
        query: { q: query, limit: 100 },
      }),
    ),

  /** Resolves to the message as saved. */
  send: async (tripId: string, body: string) =>
    toMessage(
      await api.post<BackendMessage>(chatUrl(tripId, "/messages"), {
        type: "TEXT",
        body,
      }),
    ),

  /**
   * Shares a file uploaded privately. Its key can't have been used anywhere
   * else: upload the file again for each place it goes.
   */
  sendFile: async (
    tripId: string,
    file: { objectKey: string; name: string; mimeType?: string; size: number },
  ) =>
    toMessage(
      await api.post<BackendMessage>(chatUrl(tripId, "/messages"), {
        type: "FILE",
        file,
      }),
    ),

  /** Resolves to how many people were notified. */
  announce: async (
    tripId: string,
    input: { audience: AnnouncementAudience; text: string; pin: boolean },
  ) =>
    (
      await api.post<{ notified: number }>(tripUrl(tripId, "/announcements"), {
        body: input.text,
        audience: BACKEND_AUDIENCES[input.audience],
        pin: input.pin,
      })
    ).notified,

  /** Shows it above the chat for everyone. */
  pin: async (tripId: string, messageId: string) => {
    await api.post(messageUrl(tripId, messageId, "/pin"));
  },

  /** Organizers can delete anyone's message; it shows as deleted. */
  remove: async (tripId: string, messageId: string) => {
    await api.delete(messageUrl(tripId, messageId));
  },

  unpin: async (tripId: string, messageId: string) => {
    await api.delete(messageUrl(tripId, messageId, "/pin"));
  },

  setMuted: async (tripId: string, muted: boolean) => {
    await api.put(chatUrl(tripId, "/mute"), { muted });
  },

  /** You've seen everything up to now. */
  markRead: async (tripId: string) => {
    await api.post(chatUrl(tripId, "/read"));
  },
};

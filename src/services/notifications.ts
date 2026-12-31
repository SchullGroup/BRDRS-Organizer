/**
 * The signed-in account's notifications from BRDRS-BACKEND's /notifications
 * routes. It's the same inbox as the mobile app's, so it has more than trips
 * in it, and reading one here reads it there too.
 */
import { eventPath, tripPath } from "@/config/navigation";
import { api } from "@/services/api/client";

interface BackendNotification {
  /** The notification, shared by everyone it went to. */
  id: string;
  /** This account's copy of it, which is what gets marked as read. */
  recipientId: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
  metadata: Record<string, unknown> | null;
}

interface BackendNotificationPage {
  notifications: BackendNotification[];
  total: number;
}

/** What a trip notification is about, which says what page it opens. */
export type NotificationTopic =
  "join-request" | "document" | "split" | "dispute" | "trip";

export interface AppNotification {
  /** The recipient id: marking as read takes this, not the notification's. */
  id: string;
  title: string;
  body: string;
  read: boolean;
  at: string;
  /** Set when it's about a group trip. */
  tripId?: string;
  topic?: NotificationTopic;
  /** Set when it's about an event, or about a trip's money. The page that answers it. */
  to?: string;
}

const text = (value: unknown) =>
  typeof value === "string" && value ? value : undefined;

function topicOf(metadata: Record<string, unknown>): NotificationTopic {
  if (text(metadata.requestId)) return "join-request";
  if (text(metadata.docId) || text(metadata.docType)) return "document";
  if (text(metadata.disputeId)) return "dispute";
  if (text(metadata.splitId)) return "split";
  return "trip";
}

/** By `topic` in the samples. For real, `path` says which page. */
const EVENT_PAGES: Record<string, string> = {
  refund: "orders?tab=asked",
  sales: "sales",
  "sold-out": "tickets",
  summary: "summary",
};
/** By `topic` in the samples, and by `event` or `kind` for real. The rest open the trip's home page. */
const TRIP_PAGES: Record<string, string> = {
  late: "collect?tab=late",
  paid: "collect",
  refund: "refund",
  deadline: "members",
  UNPAID: "collect?tab=late",
  PAYMENT: "collect",
  AUTO_CHARGE: "collect",
  AUTO_CHARGE_FAILED: "collect?tab=late",
  AUTO_CHARGE_GAVE_UP: "collect?tab=late",
  MEMBER_LEFT: "collect",
  SHARE_ASK: "collect",
  RSVP: "members",
  RSVP_CLOSED: "members",
  INVITE_DECLINED: "members",
  HANDED_OVER: "team",
  STOPPED_HELPING: "team",
  REVIEWS_ASKED: "finished",
  TRIP_CANCELLED: "cancel",
  SPLIT_NUDGE: "splits",
  SETTLE_UP: "settlement",
};
const ABOUT: Record<string, string> = {
  refundId: "collect",
  pollId: "itinerary",
  suggestionId: "itinerary",
  messageId: "messages",
};
function pageOf(metadata: Record<string, unknown> | null) {
  const topic = text(metadata?.topic) ?? "";
  const eventId = text(metadata?.eventId);
  if (eventId)
    return eventPath(
      eventId,
      text(metadata?.path)?.replace(/^\//, "") || EVENT_PAGES[topic],
    );
  const tripId = text(metadata?.tripId);
  const about = Object.keys(ABOUT).find((key) => text(metadata?.[key]));
  const page =
    TRIP_PAGES[
      topic || (text(metadata?.event) ?? text(metadata?.kind) ?? "")
    ] ??
    (about && ABOUT[about]);
  return tripId && page ? tripPath(tripId, page) : undefined;
}

const toNotification = (n: BackendNotification): AppNotification => {
  const tripId = text(n.metadata?.tripId);
  return {
    id: n.recipientId,
    title: n.title,
    body: n.body,
    read: n.isRead,
    at: n.createdAt,
    tripId,
    topic: tripId && n.metadata ? topicOf(n.metadata) : undefined,
    to: pageOf(n.metadata),
  };
};

/** How many the bell shows; older ones stay in the mobile app. */
export const NOTIFICATION_LIMIT = 20;

const notificationUrl = (id: string) =>
  `/notifications/${encodeURIComponent(id)}/read`;

export const notificationsService = {
  /** The newest ones, newest first. */
  list: async (): Promise<AppNotification[]> => {
    const page = await api.get<BackendNotificationPage>("/notifications", {
      query: { page: 1, limit: NOTIFICATION_LIMIT },
    });
    return page.notifications.map(toNotification);
  },

  /** Across the whole inbox, not only the ones listed. */
  unreadCount: async () =>
    (await api.get<{ count: number }>("/notifications/unread/count")).count,

  markRead: async (id: string) => {
    await api.patch(notificationUrl(id));
  },

  markAllRead: async () => {
    await api.patch("/notifications/read/all");
  },
};

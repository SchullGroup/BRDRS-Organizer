import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { tripPath } from "@/config/navigation";
import { formatTimeAgo } from "@/components/format";
import { cn } from "@/lib/utils";
import {
  NOTIFICATION_LIMIT,
  notificationsService,
  type AppNotification,
  type NotificationTopic,
} from "@/services/notifications";
import { useTrips } from "@/stores/trips-context";

/** How often the unread count is checked while the tab is open. */
const POLL_MS = 120_000;

const SECTIONS: Record<NotificationTopic, string> = {
  "join-request": "members",
  document: "docs",
  split: "splits",
  dispute: "splits",
  trip: "",
};

type ListState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; items: AppNotification[] };

export const NotificationsMenu = () => {
  const navigate = useNavigate();
  const { trips } = useTrips();
  const [unread, setUnread] = useState(0);
  const [list, setList] = useState<ListState>({ status: "loading" });

  const refreshCount = useCallback(() => {
    notificationsService
      .unreadCount()
      .then(setUnread)
      // The bell just stays as it was; the list says when loading fails.
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshCount();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshCount();
    }, POLL_MS);
    window.addEventListener("focus", refreshCount);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshCount);
    };
  }, [refreshCount]);

  const load = () => {
    setList({ status: "loading" });
    notificationsService.list().then(
      (items) => setList({ status: "ready", items }),
      () => setList({ status: "failed" }),
    );
    refreshCount();
  };

  /** Shows it as read straight away; the next count corrects any failure. */
  const showRead = (ids: string[]) => {
    if (list.status !== "ready") return;
    const newlyRead = list.items.filter((n) => ids.includes(n.id) && !n.read);
    setList({
      status: "ready",
      items: list.items.map((n) =>
        ids.includes(n.id) ? { ...n, read: true } : n,
      ),
    });
    setUnread((count) => Math.max(0, count - newlyRead.length));
  };

  /** Where it goes: only trips you manage open here. */
  const destination = (n: AppNotification) =>
    n.tripId && !trips?.some((t) => t.id === n.tripId)
      ? undefined
      : (n.to ??
        (n.tripId && n.topic
          ? tripPath(n.tripId, SECTIONS[n.topic])
          : undefined));

  const open = (n: AppNotification) => {
    if (!n.read) {
      showRead([n.id]);
      notificationsService.markRead(n.id).catch(refreshCount);
    }
    const to = destination(n);
    if (to) navigate(to);
  };

  const markAll = () => {
    if (list.status !== "ready") return;
    showRead(list.items.map((n) => n.id));
    setUnread(0);
    notificationsService.markAllRead().catch(refreshCount);
  };

  const items = list.status === "ready" ? list.items : [];
  const label = unread ? `Notifications, ${unread} unread` : "Notifications";

  return (
    <DropdownMenu onOpenChange={(isOpen) => isOpen && load()}>
      <DropdownMenuTrigger className="o-icon relative bg-(--raise) text-(--text) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--ink)">
        <Bell aria-hidden />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-(--bad) px-1 text-[11px] font-bold leading-none text-(--canvas)"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
        <span className="sr-only">{label}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="flex max-h-[min(32rem,calc(100dvh-6rem))] w-[min(26rem,calc(100vw-1.5rem))] flex-col p-0"
      >
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
          <p className="font-display text-xl font-extrabold tracking-tight">
            Notifications
          </p>
          {items.some((n) => !n.read) && (
            <DropdownMenuItem
              onSelect={(e) => {
                e.preventDefault();
                markAll();
              }}
              className="w-auto py-1.5 font-semibold text-(--ink)"
            >
              Mark all as read
            </DropdownMenuItem>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {list.status === "loading" && (
            <p className="px-3 py-8 text-center text-[15px] text-(--soft)">
              Loading…
            </p>
          )}
          {list.status === "failed" && (
            <div className="flex flex-col items-center gap-2 px-3 py-8 text-center">
              <p className="text-[15px] text-(--text)">
                We couldn’t load these just now.
              </p>
              <DropdownMenuItem
                onSelect={(e) => {
                  e.preventDefault();
                  load();
                }}
                className="w-auto font-semibold text-(--ink)"
              >
                Try again
              </DropdownMenuItem>
            </div>
          )}
          {list.status === "ready" && !items.length && (
            <p className="px-3 py-8 text-center text-[15px] text-(--soft)">
              Nothing new. We’ll tell you here when something happens on a trip
              or at an event.
            </p>
          )}
          {items.map((n) => (
            <DropdownMenuItem
              key={n.id}
              onSelect={() => open(n)}
              className="items-start gap-3 py-3"
            >
              <span
                aria-hidden
                className={cn(
                  "mt-1.5 size-2 shrink-0 rounded-full",
                  n.read ? "bg-transparent" : "bg-(--blue)",
                )}
              />
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block text-[15px] text-(--text)",
                    !n.read && "font-semibold",
                  )}
                >
                  {n.title}
                  {!n.read && <span className="sr-only"> (unread)</span>}
                </span>
                <span className="line-clamp-2 block text-[14px] text-(--soft)">
                  {n.body}
                </span>
              </span>
              <span className="shrink-0 text-[14px] text-(--faint)">
                {formatTimeAgo(n.at)}
              </span>
            </DropdownMenuItem>
          ))}
        </div>

        {items.length >= NOTIFICATION_LIMIT && (
          <p className="border-t border-(--line) px-5 py-3.5 text-[14px] text-(--soft)">
            Showing the latest {NOTIFICATION_LIMIT}. Older ones are in the BRDRS
            app.
          </p>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

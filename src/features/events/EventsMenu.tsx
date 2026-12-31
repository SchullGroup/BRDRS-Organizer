import { useEffect, useRef } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { CalendarHeart, Check, ChevronsUpDown, Plus } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { EVENT_NAV, eventPath } from "@/config/navigation";
import { cn } from "@/lib/utils";
import { when } from "./lib";
import { mayOpen } from "./live/may";
import { useEvents, useLastEvent } from "./store";
import type { Ev } from "./types";

const itemClass =
  "flex scroll-my-16 items-center gap-3 rounded-full px-4 py-2 text-[15px] font-semibold transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500";
const look = (on: boolean) =>
  cn(
    itemClass,
    on
      ? "bg-(--text) text-(--canvas)"
      : "text-(--soft) hover:bg-(--raise) hover:text-(--text)",
  );

const Cover = ({ e }: { e: Ev }) => (
  <img
    src={e.cover}
    alt=""
    className="size-9 shrink-0 rounded-lg object-cover"
  />
);

const Switcher = ({ e }: { e: Ev }) => {
  const events = useEvents();
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2 text-left hover:border-slate-300 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500">
        <Cover e={e} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{e.name}</span>
          <span className="block truncate text-xs text-(--soft)">
            {when(e)}
          </span>
        </span>
        <ChevronsUpDown
          aria-hidden
          className="size-4 shrink-0 text-slate-400"
        />
        <span className="sr-only">Switch event</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-(--radix-dropdown-menu-trigger-width)"
      >
        <DropdownMenuLabel>Your events</DropdownMenuLabel>
        {events.map((item) => (
          <DropdownMenuItem
            key={item.id}
            onSelect={() => navigate(eventPath(item.id))}
          >
            <Cover e={item} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{item.name}</span>
              <span className="block truncate text-xs text-(--soft)">
                {when(item)}
              </span>
            </span>
            {item.id === e.id && (
              <Check aria-hidden className="size-4 shrink-0 text-blue-600" />
            )}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate("/events/new")}>
          <Plus aria-hidden className="size-4" /> Create event
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/** What the sidebar shows while you're working on events. */
export const EventsMenu = () => {
  const { pathname } = useLocation();
  const e = useLastEvent();
  const id = e?.id ?? "";
  // Only the pages their role can open, and no heading over an empty group.
  const groups = EVENT_NAV.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => e && (!item.mas || e.mas) && mayOpen(e, item.section),
    ),
  })).filter((group) => group.items.length);
  const nav = useRef<HTMLElement>(null);
  // The menu is taller than most laptops, so bring the page you're on into view.
  useEffect(() => {
    nav.current
      ?.querySelector("[aria-current=page]")
      ?.scrollIntoView({ block: "nearest" });
  }, [pathname]);
  return (
    <>
      <nav ref={nav} aria-label="Main" className="flex flex-1 flex-col">
        <ul>
          <li>
            <Link
              to="/events"
              aria-current={pathname === "/events" ? "page" : undefined}
              className={look(pathname === "/events")}
            >
              <CalendarHeart
                aria-hidden
                className="size-5 shrink-0"
                strokeWidth={1.75}
              />
              All events
            </Link>
          </li>
        </ul>
        <div className="mt-4">{e && <Switcher e={e} />}</div>
        {groups.map((group) => (
          <div key={group.label ?? "home"} className="mt-4 first-of-type:mt-3">
            {group.label && (
              <p className="px-4 pb-1 text-sm font-semibold text-(--soft)">
                {group.label}
              </p>
            )}
            <ul className="flex flex-col gap-0.5">
              {group.items.map(({ label, icon: Icon, section }) => (
                <li key={section}>
                  <NavLink
                    to={eventPath(id, section)}
                    end
                    className={({ isActive }) => look(isActive)}
                  >
                    <Icon
                      aria-hidden
                      className="size-5 shrink-0"
                      strokeWidth={1.75}
                    />
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div className="mt-auto flex flex-col gap-1 pt-6 text-sm text-(--soft)">
          {(e && mayOpen(e, "details")
            ? [
                { to: eventPath(id, "details"), name: "Event details" },
                { to: eventPath(id, "team"), name: "Team and roles" },
              ]
            : []
          ).map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                cn(
                  "rounded-md px-1.5 py-1 hover:text-slate-900",
                  isActive && "text-blue-600",
                )
              }
            >
              {l.name}
            </NavLink>
          ))}
        </div>
      </nav>
    </>
  );
};

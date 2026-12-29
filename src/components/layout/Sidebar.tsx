import { useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { ChevronDown, ChevronUp, LogOut } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import {
  MY_TRIPS_ICON,
  NAV_GROUPS,
  TRIP_NAV,
  tripPath,
  type NavItem,
} from "@/config/navigation";
import { EventsMenu } from "@/features/events/EventsMenu";
import { cn } from "@/lib/utils";
import { useAuth } from "@/stores/auth-context";
import type { TripBasics } from "@/types/trip";
import { TripSwitcher } from "./TripSwitcher";

interface SidebarProps {
  trip: TripBasics | undefined;
  /** Shown beside the logo, e.g. the drawer's close button. */
  headerAction?: ReactNode;
  className?: string;
}

const itemClass =
  "flex items-center gap-3 rounded-full px-4 py-2.5 text-[15px] font-semibold transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-(--ink)";

const activeClass = "bg-(--text) text-(--canvas)";
const idleClass = "text-(--soft) hover:bg-(--raise) hover:text-(--text)";

export const Sidebar = ({ trip, headerAction, className }: SidebarProps) => {
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const onEvents = /^\/events(\/|$)/.test(pathname);
  // A trip's overview is opened from My trips, so it stays lit there too.
  const onMyTrips = /^\/trips(\/[^/]+)?\/?$/.test(pathname);

  const toggleGroup = (label: string) =>
    setCollapsed((open) =>
      open.includes(label) ? open.filter((l) => l !== label) : [...open, label],
    );

  const renderItem = (item: NavItem) => {
    const Icon = item.icon;
    if (item.path) {
      const active =
        pathname === item.path ||
        new RegExp(`^/trips/[^/]+/${item.section}$`).test(pathname);
      return (
        <li key={item.label}>
          <Link
            to={item.path}
            aria-current={active ? "page" : undefined}
            className={cn(itemClass, active ? activeClass : idleClass)}
          >
            <Icon className="size-5 shrink-0" strokeWidth={1.75} />
            {item.label}
          </Link>
        </li>
      );
    }
    if (!trip) {
      return (
        <li key={item.label}>
          <span
            aria-disabled
            className={cn(itemClass, "cursor-not-allowed text-(--faint)")}
          >
            <Icon className="size-5 shrink-0" strokeWidth={1.75} />
            {item.label}
          </span>
        </li>
      );
    }
    return (
      <li key={item.label}>
        <NavLink
          to={tripPath(trip.id, item.section)}
          end
          className={({ isActive }) =>
            cn(itemClass, isActive ? activeClass : idleClass)
          }
        >
          <Icon className="size-5 shrink-0" strokeWidth={1.75} />
          {item.label}
        </NavLink>
      </li>
    );
  };

  const tripMenu = (
    <>
      <TripSwitcher trip={trip} />

      <nav aria-label="Main" className="flex flex-1 flex-col">
        <p className="mt-3 px-4 text-sm font-semibold text-(--soft)">Trip</p>
        <ul className="mt-1 flex flex-col gap-0.5">
          <li>
            <Link
              to="/trips"
              aria-current={onMyTrips ? "page" : undefined}
              className={cn(itemClass, onMyTrips ? activeClass : idleClass)}
            >
              <MY_TRIPS_ICON className="size-5 shrink-0" strokeWidth={1.75} />
              My trips
            </Link>
          </li>
          {TRIP_NAV.map(renderItem)}
        </ul>

        {NAV_GROUPS.map((group) => {
          const open = !collapsed.includes(group.label);
          const listId = `nav-group-${group.label.toLowerCase()}`;
          return (
            <div key={group.label} className="mt-4">
              <button
                type="button"
                aria-expanded={open}
                aria-controls={listId}
                onClick={() => toggleGroup(group.label)}
                className="flex w-full cursor-pointer items-center gap-1.5 rounded-md px-4 py-0.5 text-sm font-semibold text-(--soft) hover:text-(--text) focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-(--ink)"
              >
                {open ? (
                  <ChevronUp className="size-3.5" />
                ) : (
                  <ChevronDown className="size-3.5" />
                )}
                {group.label}
              </button>
              {open && (
                <ul id={listId} className="mt-1 flex flex-col gap-0.5">
                  {group.items.map(renderItem)}
                </ul>
              )}
            </div>
          );
        })}

        <div className="mt-auto flex flex-col gap-1 pt-6 text-sm text-(--soft)">
          {trip ? (
            <NavLink
              to={tripPath(trip.id, "settings")}
              className={({ isActive }) =>
                cn(
                  "rounded-md px-1.5 py-1 hover:text-(--text)",
                  isActive && "text-(--ink)",
                )
              }
            >
              Trip settings
            </NavLink>
          ) : (
            <span aria-disabled className="px-1.5 py-1 text-(--faint)">
              Trip settings
            </span>
          )}
          <NavLink
            to="/help"
            className={({ isActive }) =>
              cn(
                "rounded-md px-1.5 py-1 hover:text-(--text)",
                isActive && "text-(--ink)",
              )
            }
          >
            Help
          </NavLink>
        </div>
      </nav>
    </>
  );

  return (
    <aside
      className={cn(
        "relative flex h-full w-66 shrink-0 flex-col gap-3 overflow-y-auto bg-(--canvas) px-4 py-3",
        className,
      )}
    >
      <div className="flex items-center gap-2">
        <Link
          to={onEvents ? "/events" : "/trips"}
          className="flex flex-1 items-center px-4 py-3"
        >
          <img
            src="/brand/brdrs.png"
            alt={onEvents ? "BRDRS, your events" : "BRDRS, your trips"}
            className="brand-img"
          />
        </Link>
        {headerAction}
      </div>

      <ProductSwitch onEvents={onEvents} />

      {onEvents ? <EventsMenu /> : tripMenu}

      <UserMenu role={onEvents ? "Event organiser" : "Trip organiser"} />
    </aside>
  );
};

/** Group trips and events are separate tools with their own menus. */
const ProductSwitch = ({ onEvents }: { onEvents: boolean }) => (
  <nav
    aria-label="Switch between group trips and events"
    className="grid shrink-0 grid-cols-2 rounded-full bg-(--raise) p-1"
  >
    {[
      { to: "/trips", name: "Group trips", on: !onEvents },
      { to: "/events", name: "Events", on: onEvents },
    ].map((item) => (
      <Link
        key={item.to}
        to={item.to}
        aria-current={item.on ? "true" : undefined}
        className={cn(
          "rounded-full px-3 py-2 text-center text-sm font-semibold transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-(--ink)",
          item.on
            ? "bg-(--text) text-(--canvas)"
            : "text-(--soft) hover:text-(--text)",
        )}
      >
        {item.name}
      </Link>
    ))}
  </nav>
);

const UserMenu = ({ role }: { role: string }) => {
  const { user, logout } = useAuth();
  const name = user?.name ?? "";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5 text-left hover:border-slate-300 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-(--ink)">
        <Avatar name={name} className="size-9" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-slate-900">
            {name}
          </span>
          <span className="block truncate text-xs text-(--soft)">{role}</span>
        </span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-(--faint)" />
        <span className="sr-only">Account menu</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side="top"
        className="w-(--radix-dropdown-menu-trigger-width)"
      >
        <DropdownMenuLabel className="truncate font-normal normal-case">
          {user?.email}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={logout}>
          <LogOut aria-hidden className="size-4" /> Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

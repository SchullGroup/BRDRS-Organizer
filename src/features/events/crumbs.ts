import { EVENT_NAV, eventPath } from "@/config/navigation";
import type { Crumb, RouteHandle } from "@/routes/route-handle";
import { mayOpen } from "./live/may";
import { findEvent } from "./store";

const list = { placeholder: "Search events…", path: () => "/events" };

const LABELS: Record<string, string> = {
  ...Object.fromEntries(
    EVENT_NAV.flatMap((g) => g.items.map((i) => [i.section, i.label])),
  ),
  details: "Event details",
  team: "Team and roles",
  summary: "How it went",
};
/** The top bar isn't told which event is open, so read it from the address. */
const here = () => {
  const [, , id = "", section = ""] = location.pathname.split("/");
  return { event: findEvent(id), section };
};
const crumbs = (): Crumb[] => {
  const { event, section } = here();
  if (!event)
    return [{ label: "Events", to: "/events" }, { label: "Not found" }];
  return section
    ? [
        { label: event.name, to: eventPath(event.id) },
        { label: LABELS[section] ?? "Page" },
      ]
    : [{ label: "Events", to: "/events" }, { label: event.name }];
};

export const handles = {
  list: {
    crumbs: () => [{ label: "Events" }],
    search: list,
  },
  create: {
    crumbs: () => [{ label: "Events", to: "/events" }, { label: "New event" }],
    search: list,
  },
  join: {
    crumbs: () => [
      { label: "Events", to: "/events" },
      { label: "Team invite" },
    ],
    search: list,
  },
  event: {
    crumbs,
    /** Not everybody on the team may see who's coming. */
    get search() {
      const { event } = here();
      return event && !mayOpen(event, "attendees")
        ? list
        : {
            placeholder: "Search attendees…",
            path: () => (event ? eventPath(event.id, "attendees") : "/events"),
          };
    },
  },
} satisfies Record<string, RouteHandle>;

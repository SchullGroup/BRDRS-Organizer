import { EVENT_NAV, eventPath } from "@/config/navigation";
import type { Crumb, RouteHandle } from "@/routes/route-handle";
import { findEvent } from "./store";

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
    search: { placeholder: "Search events…", path: () => "/events" },
  },
  create: {
    crumbs: () => [{ label: "Events", to: "/events" }, { label: "New event" }],
    search: { placeholder: "Search events…", path: () => "/events" },
  },
  event: {
    crumbs,
    search: {
      placeholder: "Search attendees…",
      path: () => {
        const { event } = here();
        return event ? eventPath(event.id, "attendees") : "/events";
      },
    },
  },
} satisfies Record<string, RouteHandle>;

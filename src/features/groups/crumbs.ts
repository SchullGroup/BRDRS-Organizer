import { tripPath } from "@/config/navigation";
import type { Crumb, RouteHandle } from "@/routes/route-handle";
import { findTrip } from "./store";

const LABELS: Record<string, string> = {
  collect: "Collect money",
  refund: "Refund someone",
  cancel: "Cancel the trip",
  team: "Co-organisers",
  copy: "Copy this trip",
  finished: "Final accounts",
};
/** The top bar may not have this trip loaded, so read it from the address. */
const here = () => {
  const [, , id = "", section = ""] = location.pathname.split("/");
  return { id, trip: findTrip(id), section };
};
const search: RouteHandle["search"] = {
  placeholder: "Search members…",
  path: () => tripPath(here().id, "members"),
};
const crumbs = (): Crumb[] => {
  const { id, trip, section } = here();
  return [
    { label: trip?.name ?? "Trip", to: tripPath(id) },
    { label: LABELS[section] ?? "Page" },
  ];
};
export const handles = {
  trip: { crumbs, search },
  templates: {
    crumbs: () => [{ label: "My trips", to: "/trips" }, { label: "Templates" }],
    search: { placeholder: "Search trips…", path: () => "/trips" },
  },
} satisfies Record<string, RouteHandle>;

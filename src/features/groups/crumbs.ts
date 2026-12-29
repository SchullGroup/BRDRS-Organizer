import { tripPath } from "@/config/navigation";
import type { Crumb, RouteHandle } from "@/routes/route-handle";
import type { TripBasics } from "@/types/trip";

const LABELS: Record<string, string> = {
  collect: "Collect money",
  refund: "Refund someone",
  cancel: "Cancel the trip",
  team: "Co-organisers",
  copy: "Copy this trip",
  finished: "Final accounts",
};
const search: RouteHandle["search"] = {
  placeholder: "Search members…",
  path: (trip) => (trip ? tripPath(trip.id, "members") : "/trips"),
};
/** The page is the part of the address after the trip. */
const crumbs = (trip: TripBasics | undefined): Crumb[] => {
  const [, , id = "", section = ""] = location.pathname.split("/");
  return [
    { label: trip?.name ?? "Trip", to: tripPath(trip?.id ?? id) },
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

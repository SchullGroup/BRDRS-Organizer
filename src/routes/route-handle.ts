import { useMatches } from "react-router-dom";
import { MEMBERS_PATH, SECTION_LABELS, tripPath } from "@/config/navigation";
import type { TripBasics } from "@/types/trip";

export interface Crumb {
  label: string;
  to?: string;
}

/** Per-route data the top bar reads: breadcrumbs and what search looks in. */
export interface RouteHandle {
  crumbs: (trip: TripBasics | undefined, section?: string) => Crumb[];
  search: {
    placeholder: string;
    /** Page that filters by `?q=`. Elsewhere, Enter goes there. */
    path: (trip: TripBasics | undefined) => string;
  };
}

const searchTrips: RouteHandle["search"] = {
  placeholder: "Search trips…",
  path: () => "/trips",
};

const searchMembers: RouteHandle["search"] = {
  placeholder: "Search members…",
  path: (trip) => (trip ? tripPath(trip.id, "members") : MEMBERS_PATH),
};

/** Payments live in the ledger, so wallet search lands there too. */
const searchLedger: RouteHandle["search"] = {
  placeholder: "Search payments, members…",
  path: (trip) => (trip ? tripPath(trip.id, "splits") : "/trips"),
};

const tripCrumbs = (trip: TripBasics | undefined, label: string): Crumb[] => [
  { label: trip?.name ?? "Trip", to: trip && tripPath(trip.id) },
  { label },
];

export const handles = {
  myTrips: {
    crumbs: () => [{ label: "My trips" }],
    search: searchTrips,
  },
  newTrip: {
    crumbs: () => [{ label: "My trips", to: "/trips" }, { label: "New trip" }],
    search: searchTrips,
  },
  importTrip: {
    crumbs: () => [
      { label: "My trips", to: "/trips" },
      { label: "Import itinerary" },
    ],
    search: searchTrips,
  },
  overview: {
    crumbs: (trip) => [
      { label: "My trips", to: "/trips" },
      { label: trip?.name ?? "Trip" },
    ],
    search: { ...searchMembers, placeholder: "Search members, bookings…" },
  },
  editDraft: {
    crumbs: (trip) => tripCrumbs(trip, "Edit draft"),
    search: searchTrips,
  },
  inviteStep: {
    crumbs: (trip) => tripCrumbs(trip, "Invite people"),
    search: searchTrips,
  },
  membersTrips: {
    crumbs: () => [{ label: "Members & RSVP" }],
    search: { placeholder: "Search trips…", path: () => MEMBERS_PATH },
  },
  members: {
    crumbs: (trip) => [
      { label: "Members & RSVP", to: MEMBERS_PATH },
      { label: trip?.name ?? "Trip" },
    ],
    search: searchMembers,
  },
  itinerary: {
    crumbs: (trip) => [
      { label: trip?.name ?? "Trip", to: trip && tripPath(trip.id) },
      { label: "Itinerary" },
    ],
    search: {
      placeholder: "Search plans, places…",
      path: (trip) => (trip ? tripPath(trip.id, "itinerary") : "/trips"),
    },
  },
  messages: {
    crumbs: (trip) => tripCrumbs(trip, "Messages"),
    search: {
      placeholder: "Search messages…",
      path: (trip) => (trip ? tripPath(trip.id, "messages") : "/trips"),
    },
  },
  wallet: {
    crumbs: (trip) => tripCrumbs(trip, "Group wallet"),
    search: { ...searchLedger, placeholder: "Search payments…" },
  },
  splits: {
    crumbs: (trip) => tripCrumbs(trip, "Splits & ledger"),
    search: searchLedger,
  },
  settlement: {
    crumbs: (trip) => tripCrumbs(trip, "Settlement"),
    search: { ...searchLedger, placeholder: "Search payments…" },
  },
  rooms: {
    crumbs: (trip) => tripCrumbs(trip, "Rooms"),
    search: {
      placeholder: "Search rooms, members…",
      path: (trip) => (trip ? tripPath(trip.id, "rooms") : "/trips"),
    },
  },
  docs: {
    crumbs: (trip) => tripCrumbs(trip, "Docs & checklist"),
    search: {
      placeholder: "Search documents, items…",
      path: (trip) => (trip ? tripPath(trip.id, "docs") : "/trips"),
    },
  },
  settings: {
    crumbs: (trip) => tripCrumbs(trip, "Trip settings"),
    search: searchTrips,
  },
  section: {
    crumbs: (trip, section) => [
      { label: trip?.name ?? "Trip", to: trip && tripPath(trip.id) },
      { label: SECTION_LABELS[section ?? ""] ?? "Page" },
    ],
    search: searchMembers,
  },
  plain: {
    crumbs: () => [{ label: "Help Centre" }],
    search: searchTrips,
  },
} satisfies Record<string, RouteHandle>;

/** The deepest route's handle and params. */
export function useRouteInfo() {
  const matches = useMatches();
  const deepest = matches.at(-1);
  const handle = [...matches].reverse().find((match) => match.handle)
    ?.handle as RouteHandle | undefined;
  return {
    handle,
    tripId: deepest?.params.tripId,
    section: deepest?.params.section,
  };
}

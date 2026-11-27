import {
  BedDouble,
  CalendarDays,
  CircleCheck,
  FileText,
  Map,
  MessageSquare,
  ReceiptText,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  icon: LucideIcon;
  /** Page under /trips/:tripId. */
  section: string;
  /**
   * Where the link goes instead, a page listing trips to choose from. The
   * item stays lit on each trip's own page for its section.
   */
  path?: string;
}

/** Members & RSVP before a trip is chosen. */
export const MEMBERS_PATH = "/members";

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** A trip's overview isn't listed: you get there by picking it in My trips. */
export const TRIP_NAV: NavItem[] = [
  {
    label: "Members & RSVP",
    icon: Users,
    section: "members",
    path: MEMBERS_PATH,
  },
  { label: "Itinerary & polls", icon: CalendarDays, section: "itinerary" },
  { label: "Messages", icon: MessageSquare, section: "messages" },
];

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Money",
    items: [
      { label: "Group wallet", icon: Wallet, section: "wallet" },
      { label: "Splits & ledger", icon: ReceiptText, section: "splits" },
      { label: "Settlement", icon: CircleCheck, section: "settlement" },
    ],
  },
  {
    label: "Logistics",
    items: [
      { label: "Rooms", icon: BedDouble, section: "rooms" },
      { label: "Docs & checklist", icon: FileText, section: "docs" },
    ],
  },
];

export const MY_TRIPS_ICON = Map;

/** Labels for trip pages that aren't built yet, keyed by section. */
export const SECTION_LABELS: Record<string, string> = Object.fromEntries(
  [...TRIP_NAV, ...NAV_GROUPS.flatMap((group) => group.items)].map(
    (item) => [item.section, item.label] as const,
  ),
);

export const tripPath = (tripId: string, section = "") =>
  section ? `/trips/${tripId}/${section}` : `/trips/${tripId}`;

/** The RSVP section of Trip settings, as a link's hash: `settings#rsvp`. */
export const RSVP_SECTION = "rsvp";

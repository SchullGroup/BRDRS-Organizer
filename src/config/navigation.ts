import {
  Banknote,
  BedDouble,
  CalendarDays,
  ChartLine,
  CircleCheck,
  ClipboardList,
  FileText,
  HandCoins,
  House,
  IdCard,
  LayoutTemplate,
  Map,
  MapPinned,
  Megaphone,
  MessageSquare,
  Mic,
  Network,
  ReceiptText,
  ScanLine,
  Share2,
  ShoppingBag,
  Sparkles,
  Store,
  Ticket,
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
      { label: "Collect money", icon: HandCoins, section: "collect" },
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

/* ---------- Events ---------- */

export interface EventNavItem {
  label: string;
  icon: LucideIcon;
  /** Page under /events/:eventId. */
  section: string;
  /** Only for events that also run a mas band. */
  mas?: boolean;
}

export const EVENT_NAV: { label: string | null; items: EventNavItem[] }[] = [
  {
    label: null,
    items: [
      { label: "Event home", icon: House, section: "" },
      { label: "Event page", icon: LayoutTemplate, section: "page" },
    ],
  },
  {
    label: "Selling",
    items: [
      { label: "Tickets", icon: Ticket, section: "tickets" },
      { label: "Costumes", icon: Sparkles, section: "costumes", mas: true },
      { label: "Merch", icon: ShoppingBag, section: "merch" },
      { label: "Marketing", icon: Share2, section: "marketing" },
    ],
  },
  {
    label: "People",
    items: [
      { label: "Attendees", icon: Users, section: "attendees" },
      { label: "Orders", icon: ReceiptText, section: "orders" },
      { label: "Announcements", icon: Megaphone, section: "announcements" },
      { label: "Networking", icon: Network, section: "networking" },
    ],
  },
  {
    label: "What’s on",
    items: [
      { label: "Programme", icon: CalendarDays, section: "programme" },
      { label: "Line-up", icon: Mic, section: "lineup" },
      { label: "Vendors", icon: Store, section: "stands" },
      { label: "Venue map", icon: MapPinned, section: "map" },
    ],
  },
  {
    label: "On the day",
    items: [
      { label: "Check-in", icon: ScanLine, section: "check-in" },
      { label: "Badges", icon: IdCard, section: "badges" },
      { label: "Survey", icon: ClipboardList, section: "survey" },
    ],
  },
  {
    label: "Money",
    items: [
      { label: "Sales", icon: ChartLine, section: "sales" },
      { label: "Payouts", icon: Banknote, section: "payouts" },
    ],
  },
];

export const eventPath = (eventId: string, section = "") =>
  section ? `/events/${eventId}/${section}` : `/events/${eventId}`;

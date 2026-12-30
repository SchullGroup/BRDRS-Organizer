/** One event and everything its organiser runs. TODO(backend): agree these shapes with the API. */
import type { Currency } from "@/types/trip";
import type { Marketing } from "./marketing/types";

export type { Currency };
export type EventStatus =
  | "draft"
  | "onsale"
  | "live"
  | "unpublished"
  | "postponed"
  | "cancelled"
  | "finished";

export interface Tier {
  id: string;
  name: string;
  about: string;
  price: number;
  /** How many can exist, in tickets. A crew of 6 counts once. */
  capacity: number;
  /** How many people one ticket lets in. */
  people: number;
  perOrder: number;
  opens: string | null;
  closes: string | null;
  /** Event days the ticket works on. */
  days: string[];
  paused: boolean;
}

export interface Promo {
  code: string;
  kind: "percent" | "amount";
  off: number;
  /** Empty means every ticket. */
  tiers: string[];
  limit: number | null;
  used: number;
  ends: string | null;
  on: boolean;
}

export interface Hold {
  id: string;
  tier: string;
  count: number;
  who: string;
}

export interface Waiter {
  id: string;
  name: string;
  email: string;
  tier: string;
  count: number;
  joined: string;
  state: "waiting" | "offered" | "bought";
  /** What was offered, when it isn't the ticket they asked for. */
  offer?: string;
}

export type OrderState = "paid" | "refunded" | "part" | "pending" | "failed";
export interface Order {
  ref: string;
  buyer: string;
  email: string;
  tier: string;
  qty: number;
  total: number;
  refunded: number;
  at: string;
  from: string;
  promo: string | null;
  free: boolean;
  state: OrderState;
  /** Set when the buyer has asked for their money back. */
  asked: string | null;
  /** The tracking link or seller they came through. None means they came straight to the page. */
  via?: string;
  /** What that seller earns from this order, fixed when it was placed. */
  cut?: number;
}

export interface Guest {
  code: string;
  name: string | null;
  email: string;
  tier: string;
  order: string;
  free: boolean;
  state: "valid" | "refunded";
  /** When they came in, by event day. */
  in: Record<string, { at: string; gate: string }>;
  movedFrom: string | null;
}

export type Size = "XS" | "S" | "M" | "L" | "XL" | "2XL" | "3XL" | "4XL";
/** What each band confirms for itself: BRDRS doesn't set these. */
export interface BandRules {
  /** The sizes it makes. Nobody can pick another. */
  sizes: Size[];
  /** The last day to pick or change a size. */
  sizesBy: string | null;
  /** True when a deposit goes back to someone who pulls out before the balance is due. */
  depositBack: boolean;
}
export interface CostumeTier {
  id: string;
  name: string;
  includes: string;
  price: number;
  deposit: number;
  stock: Partial<Record<Size, number>>;
}
export interface MasSection {
  id: string;
  name: string;
  about: string;
  img: string;
  open: boolean;
  tiers: CostumeTier[];
}
export interface Masquerader {
  id: string;
  name: string;
  email: string;
  section: string;
  tier: string;
  size: Size;
  paid: number;
  reminded: string | null;
  released: boolean;
  /** They have their costume. */
  collected?: boolean;
}

export interface Session {
  id: string;
  day: string;
  start: string;
  end: string;
  title: string;
  about: string;
  room: string;
  people: string[];
}

export interface Person {
  id: string;
  name: string;
  role: string;
  about: string;
  /** Size of the name on the bill: 1 headlines, 3 supports. */
  bill: 1 | 2 | 3;
  state: "confirmed" | "invited" | "declined";
  /** Where their invite goes: theirs, or their manager's. */
  email?: string;
  img?: string;
}

export interface Stand {
  id: string;
  name: string;
  sells: string;
  contact: string;
  stand: string | null;
  fee: number;
  state: "asked" | "invited" | "unpaid" | "confirmed";
  /** They paid the organiser themselves, so BRDRS isn't holding it. */
  direct?: boolean;
}

/** The same kinds the public map uses. */
export type PlaceKind = "stage" | "food" | "stand" | "help" | "toilet" | "way";
/** A picture of the site. x and y are its top left on the plan, 100 wide and 120 deep. */
export interface SitePlan {
  src: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** How far it's faded back, 0 to 90. */
  fade: number;
}
export interface MapPlace {
  id: string;
  kind: PlaceKind;
  name: string;
  /** Middle of the place, on a plan 100 wide and 120 deep. */
  x: number;
  y: number;
  /** Size of the shape drawn for it. 0 means a pin on its own. */
  w: number;
  h: number;
  how: string;
}

export type MerchArt = "tee" | "cap" | "tote" | "flask" | "towel";
/** One thing someone bought from the shop. */
export interface MerchSale {
  id: string;
  name: string;
  email: string;
  size: string | null;
  collected: boolean;
}

export interface MerchItem {
  id: string;
  name: string;
  note: string;
  art: MerchArt;
  price: number;
  colours: { name: string; hex: string }[];
  sizes: string[];
  /** How many went in each size, so they know what to print. */
  bySize?: Record<string, number>;
  /** Who bought each one. TODO(backend): from the shop's orders. */
  sales?: MerchSale[];
  /** Their own photo, instead of the drawing. */
  photo?: string;
  stock: number;
  sold: number;
  on: boolean;
}

export interface Note {
  title: string;
  text: string;
}

export type Channel = "push" | "email" | "sms";
export interface News {
  id: string;
  title: string;
  body: string;
  to: string;
  by: Channel[];
  at: string | null;
  state: "draft" | "scheduled" | "sent";
  reach: number;
  opened: number;
}

export interface Networking {
  on: boolean;
  requests: boolean;
  messages: boolean;
  scan: boolean;
  who: "everyone" | "passes";
  places: string[];
  slot: number;
  joined: number;
  meetings: number;
}

/** Who carries a badge on their phone, and from when. Whether there is one is the event page's own Badge page. */
export interface PhoneBadge {
  who: ("guests" | "people" | "team")[];
  from: "ticket" | "eve" | "day";
}
export interface BadgeDesign {
  phone?: PhoneBadge;
  size: "a6" | "credit" | "wrist";
  accent: boolean;
  photo: boolean;
  company: boolean;
  code: boolean;
  days: boolean;
  back: "programme" | "map" | "blank";
}

export interface Question {
  id: string;
  kind: "stars" | "choice" | "text";
  ask: string;
  options: string[];
}
export interface Answers {
  sent: number;
  replies: number;
  /** One tally per question: stars 5 to 1, or one per option. */
  tally: Record<string, number[]>;
  notes: { question: string; text: string }[];
}
export interface Survey {
  on: boolean;
  after: "2h" | "1d" | "3d";
  questions: Question[];
  answers: Answers | null;
}

export type Role = "owner" | "manager" | "marketing" | "finance" | "door";
export interface Mate {
  id: string;
  name: string;
  email: string;
  role: Role;
  state: "active" | "invited";
}
/** A number that opens the scanner for whoever the organiser reads it to. */
export interface ScanPin {
  /** TODO(backend): keep only a hash. The organiser sees the number once, when it's made. */
  code: string;
  /** When it works, local to the venue. No start means straight away. */
  from: string | null;
  until: string;
  /** Everyone who has typed it in. */
  phones: { id: string; name: string; scans: number; last: string | null }[];
}
/** A way onto the door: someone who was texted a link, or a PIN that several people can share. */
export interface DoorHand {
  id: string;
  name: string;
  phone: string;
  gate: string;
  state: "invited" | "ready" | "scanning" | "removed";
  scans: number;
  pin?: ScanPin;
}

export interface Payout {
  id: string;
  amount: number;
  label: string;
  state: "held" | "scheduled" | "sent" | "failed";
  on: string | null;
}

/** Pages a host can switch on for their event, named as on the live site. */
export type PageId =
  | "people"
  | "programme"
  | "tickets"
  | "map"
  | "band"
  | "merch"
  | "vendors"
  | "meet"
  | "badge"
  | "updates"
  | "survey"
  | "stay";
/** Everything a host decides about how their event looks. The live site works the rest out from these. */
export interface PageDesign {
  accent: string;
  paper: string;
  glow: [string, string];
  look: "dark" | "light";
  layout: "split" | "full" | "poster";
  corner: "soft" | "crisp";
  cover: string;
  /** object-position, so the subject stays in view. */
  focus: string;
  title: string;
  line: string;
  about: string;
  button: string;
  notes: Note[];
  /** Every page in the order the host chose, with the ones that are off left in place. */
  order: PageId[];
  off: PageId[];
  names: Partial<Record<PageId, string>>;
}

export interface Ev {
  id: string;
  name: string;
  kind: string;
  host: string;
  world: "detty" | "mash";
  currency: Currency;
  status: EventStatus;
  /** Local times at the venue. Null until the organiser sets them. */
  start: string | null;
  end: string | null;
  city: string;
  venue: string;
  address: string;
  at: [number, number];
  cover: string;
  blurb: string;
  age: "all" | "16" | "18" | "21";
  ageNote: string;
  mas: boolean;
  gates: string[];
  rooms: string[];
  tiers: Tier[];
  promos: Promo[];
  holds: Hold[];
  waiting: Waiter[];
  waitOn: boolean;
  orders: Order[];
  guests: Guest[];
  sections: MasSection[];
  masquerade: Masquerader[];
  balanceDue: string | null;
  band?: BandRules;
  sessions: Session[];
  people: Person[];
  stands: Stand[];
  places: MapPlace[];
  plan: {
    ground: string;
    lines: string;
    /** The organiser's own site plan, drawn instead of the ground and lines. */
    own?: SitePlan;
    /** The view visitors get before they touch the switch. */
    first?: "2d" | "3d";
  };
  merch: MerchItem[];
  news: News[];
  networking: Networking;
  badge: BadgeDesign;
  survey: Survey;
  team: Mate[];
  door: DoorHand[];
  /** Tracking links, people who sell for them, and ad IDs. */
  marketing?: Marketing;
  payouts: Payout[];
  tell: {
    sale: boolean;
    milestone: boolean;
    soldOut: boolean;
    summary: boolean;
  };
  page: { saved: PageDesign; live: PageDesign | null; at: string | null };
  /** Badges scanned at a session ("session:id") or a stand ("stand:id"): each code, and the time. */
  went: Record<string, Record<string, string>>;
  /** What was promised to ticket holders when plans changed. */
  change: {
    was: string | null;
    reason: string;
    refundsUntil: string | null;
    /** Everything sent back when it was cancelled: tickets, costumes, merch and stands. */
    returned?: number;
  } | null;
}

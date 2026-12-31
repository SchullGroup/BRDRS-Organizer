/** One event and everything its organiser runs. `live/shape.ts` fills these from the backend. */
import type { Currency } from "@/types/trip";
import type { Marketing } from "./marketing/types";

export type { Currency };
export type EventStatus =
  | "draft"
  /** With BRDRS, who check every event before it sells. */
  | "checking"
  /** BRDRS asked for something to be put right first. */
  | "changes"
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
  /** Left off the page until someone types an access code. */
  hidden?: boolean;
  /** Counted by the backend, which knows about baskets as well as orders. */
  count?: {
    sold: number;
    held: number;
    offered: number;
    left: number;
    waiting: number;
    state: "onsale" | "soldout" | "early" | "ended" | "paused";
  };
  /** Being paid for right now, so they aren't left or sold. */
  inBaskets?: number;
}

export interface Promo {
  /** Missing on the samples, where the code is enough. */
  id?: string;
  code: string;
  kind: "percent" | "amount";
  off: number;
  /** Empty means every ticket. */
  tiers: string[];
  limit: number | null;
  used: number;
  ends: string | null;
  on: boolean;
  /** How many times one person can use it. */
  perPerson?: number | null;
}
/** Shows hidden tickets to whoever types it. The code itself is only ever seen by the person who made it. */
export interface AccessCode {
  id: string;
  label: string;
  tiers: string[];
  ends: string | null;
  on: boolean;
}
/** Asked at checkout. No options means they type the answer, and no tiers means everybody is asked. */
export interface CheckoutQuestion {
  id: string;
  ask: string;
  hint: string;
  required: boolean;
  tiers: string[];
  options: string[];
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
  /** When their offer ends, at the venue. */
  until?: string | null;
}

export type OrderState = "paid" | "refunded" | "part" | "pending" | "failed";
export interface OrderItem {
  id: string;
  tier: string | null;
  name: string;
  qty: number;
  size: string | null;
  colour: string | null;
}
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
  /* ---- Only on real orders ---- */
  viaName?: string | null;
  /** Everything in it. One order can hold several kinds of ticket, and merch. */
  items?: OrderItem[];
  /** The service fee inside the total. */
  fee?: number;
  /** The organiser gave it, so it's on the guest list. A free ticket somebody took themselves isn't. */
  gift?: boolean;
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
  /** The organiser gave it. */
  gift?: boolean;
}

/** Usually XS to 4XL, but a band names its own. */
export type Size = string;
/** What each band confirms for itself: BRDRS doesn't set these. */
export interface BandRules {
  /** The sizes it makes. Nobody can pick another. */
  sizes: Size[];
  /** The last day to pick or change a size. */
  sizesBy: string | null;
  /** True when a deposit goes back to someone who pulls out before the balance is due. */
  depositBack: boolean;

  /* From the backend. */
  /** Whether anybody can order a costume at all. */
  isOpen?: boolean;
  /** The band's own, which may not be the event's. */
  currency?: Currency;
  /** What this page doesn't show. The rules are saved all together, so it goes back as it was. */
  rest?: Record<string, unknown>;
}
/** The band whose costumes an event shows. It has a team of its own: `role` is what this person is in it, if anything. */
export interface MasBand {
  bandId: string;
  entryId: string;
  name: string;
  carnival: string;
  role: string | null;
}
export interface CostumeTier {
  id: string;
  name: string;
  includes: string;
  price: number;
  deposit: number;
  stock: Partial<Record<Size, number>>;
  /** Counted by the backend. The demo counts its sample masqueraders. */
  taken?: Partial<Record<Size, number>>;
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

  /* From the backend. */
  /** With extras and fees. */
  total?: number;
  owed?: number;
  /** The day they were last reminded. They can be told once a day. */
  remindedOn?: string;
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
  /** Id of their place on the map. The samples match them by name. */
  place?: string;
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
  /** Written inside its shape on the live map. */
  short?: string;
}

export type MerchArt = "tee" | "cap" | "tote" | "flask" | "towel";
/** One thing someone bought from the shop. */
export interface MerchSale {
  id: string;
  name: string;
  email: string;
  size: string | null;
  collected: boolean;
  /* The rest only comes with real ones. */
  item?: string;
  what?: string;
  colour?: string | null;
  qty?: number;
  /** False when it's only reserved, and they pay at the stand. */
  paid?: boolean;
  ref?: string;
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
  /** Who bought each one, on the samples. Real ones are in `bought`. */
  sales?: MerchSale[];
  /** Their own photo, instead of the drawing. */
  photo?: string;
  stock: number;
  sold: number;
  /** How many of those sold are only reserved, to pay for at the stand. */
  reserved?: number;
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
  /** Not counted by the backend. */
  opened?: number;
  /** Still going out. */
  sending?: boolean;
  /** Kept as they are: the portal has no control for these. */
  kind?: "news" | "change" | "safety";
  place?: string;
}

export interface Networking {
  on: boolean;
  requests: boolean;
  messages: boolean;
  scan: boolean;
  who: "everyone" | "passes";
  /** Which tickets, when it isn't everyone. The samples just say "passes". */
  tiers?: string[];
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
  /** Owns or manages the company behind it, so they're on every event it runs. */
  company?: boolean;
}
/** A number that opens the scanner for whoever the organiser reads it to. */
export interface ScanPin {
  /** Only on the samples. A real one is seen once, when it's made. */
  code?: string;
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
  /** Their link has run out. */
  expired?: boolean;
  scans: number;
  pin?: ScanPin;
}

export interface Payout {
  id: string;
  amount: number;
  label: string;
  state: "held" | "scheduled" | "sent" | "failed";
  on: string | null;
  /** Its number, on a real one. */
  ref?: string;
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

/** Money and tickets as the backend counts them. */
export interface Sums {
  gross: number;
  refunded: number;
  net: number;
  tickets: number;
  capacity: number;
  people: number;
  free: number;
  /** Merch on its own, after refunds. */
  merch?: number;
  fees?: number;
  byDay?: { day: string; tickets: number; money: number }[];
  byTier?: { tier: string; name: string; tickets: number; money: number }[];
  byCity?: { name: string; value: number }[];
  byPromo?: { code: string; orders: number; off: number }[];
  /** People through the gate today. */
  inside?: number;
  /** Tickets nobody has put a name on. */
  unnamed?: number;
  /** Orders waiting for an answer about a refund, and ones that have had money back. */
  asked?: number;
  sentBack?: number;
  /** How many orders were paid for. */
  orders?: number;
  /** How many different people came in, on any day. */
  came?: number;
}
/** Who is paid, and when. */
export interface PayoutPlan {
  dueFrom: string | null;
  account: PayTo | null;
  holding: { tickets: number; merch: number; total: number };
  /** What BRDRS takes from it, and what's left to send. */
  fee: { percent: number; amount: number };
  toPay: number;
  /** How much of it has reached them already. */
  paid: number;
}
/** Where the company is paid. Only ever the end of the number. */
export interface PayTo {
  method: "bank" | "mobile";
  /** The bank, or the mobile money provider. */
  name: string;
  holder: string;
  last4: string;
  checked: boolean;
  /** Set while new details wait before they can be paid. */
  usableFrom: string | null;
}

export interface Ev {
  id: string;
  /* ---- Only on real events ---- */
  /** Its address on the website. */
  slug?: string;
  /** What the person signed in is on this event. The samples let you do everything. */
  role?: Role;
  companyId?: string;
  country?: string;
  area?: string;
  timezone?: string;
  /** The day the door is working on at the venue. Null when it isn't one of the event's days. */
  today?: string | null;
  /** What BRDRS asked to have put right. */
  note?: string | null;
  /** What still has to be done before BRDRS will check it. */
  missing?: string[];
  sums?: Sums;
  payoutPlan?: PayoutPlan;
  /** Everything bought or reserved from the shop. */
  bought?: MerchSale[];
  accessCodes?: AccessCode[];
  questions?: CheckoutQuestion[];
  /** The last day somebody can take their money back without asking. */
  refundUntil?: string | null;
  /** Only what the list of events needs is here so far. */
  brief?: boolean;
  /* ---- */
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
  masBand?: MasBand | null;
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

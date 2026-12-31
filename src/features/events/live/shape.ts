/* What the backend sends, turned into the shapes the pages use. Nothing here asks for anything. */
import { blank } from "../blank";
import { PHOTOS } from "../media";
import { FAR } from "../places";
import { shortDay } from "../lib";
import type {
  Answers,
  BandRules,
  DoorHand,
  Ev,
  Guest,
  Mate,
  MerchItem,
  News,
  Order,
  PageDesign,
  PayoutPlan,
  Payout,
  Sums,
  Tier,
  Waiter,
} from "../types";

type RawTier = Omit<Tier, "count"> & NonNullable<Tier["count"]>;
/** One event, as `GET /organiser/events/:id` sends it. Door staff only get the first half. */
export type RawEvent = Pick<
  Ev,
  "id" | "name" | "kind" | "host" | "world" | "currency" | "status" | "start"
> &
  Pick<Ev, "end" | "city" | "venue" | "address" | "blurb" | "age" | "ageNote"> &
  Pick<Ev, "gates" | "rooms" | "sessions" | "places" | "plan" | "cover"> &
  Required<
    Pick<Ev, "slug" | "role" | "companyId" | "country" | "area" | "timezone">
  > & {
    at: [number, number] | null;
    today: string | null;
    note: string | null;
    tiers?: RawTier[];
    networking?: Omit<Ev["networking"], "who"> & { tiers: string[] };
    door?: DoorHand[];
    merch?: MerchItem[];
    news?: News[];
    team?: Mate[];
    survey?: Ev["survey"] & { answers: Answers | null };
    page?: { saved: PageDesign; live: PageDesign | null; at: string | null };
    missing?: string[];
  } & Partial<
    Pick<
      Ev,
      | "promos"
      | "accessCodes"
      | "questions"
      | "refundUntil"
      | "holds"
      | "waitOn"
      | "people"
      | "stands"
      | "badge"
      | "tell"
      | "change"
      | "marketing"
      | "sections"
      | "masquerade"
      | "band"
      | "balanceDue"
      | "mas"
      | "masBand"
    >
  >;

export const toTier = ({
  sold,
  held,
  offered,
  left,
  waiting,
  state,
  ...t
}: RawTier): Tier => ({
  ...t,
  count: { sold, held, offered, left, waiting, state },
});

const design = (page: PageDesign, cover: string): PageDesign => ({
  ...page,
  cover: page.cover || cover,
  glow: [page.glow[0], page.glow[1] ?? page.glow[0]],
});

export function toEv(raw: RawEvent): Ev {
  // Without a photo of its own it borrows one, so no page has a hole in it.
  const cover = raw.cover || PHOTOS.dj;
  const { networking, tiers, page, ...rest } = raw;
  return blank({
    ...rest,
    cover,
    // The band's team decides who sees its costumes. Being on the event's isn't enough.
    mas: ["owner", "manager", "finance"].includes(raw.masBand?.role ?? ""),
    at: raw.at ?? FAR[raw.world],
    team: raw.team ?? [],
    door: raw.door ?? [],
    tiers: (tiers ?? []).map(toTier),
    ...(networking && {
      networking: {
        ...networking,
        who: networking.tiers.length ? "passes" : "everyone",
      },
    }),
    ...(page && {
      page: {
        saved: design(page.saved, cover),
        live: page.live && design(page.live, cover),
        at: page.at,
      },
    }),
  });
}

/** A row of `GET /organiser/events`. Enough for a card, and filled in when it's opened. */
export interface RawRow extends Pick<
  Ev,
  "id" | "name" | "kind" | "host" | "world" | "status" | "start" | "end"
> {
  slug: string;
  role: Ev["role"];
  currency: Ev["currency"];
  city: string;
  venue: string;
  cover: string;
  today: string | null;
  tickets: number;
  capacity: number;
  people: number;
  inside: number;
  /** Null when their role doesn't see money. */
  net: number | null;
}
export const toRow = ({
  tickets,
  capacity,
  people,
  inside,
  net,
  cover,
  ...row
}: RawRow): Ev =>
  blank({
    ...row,
    cover: cover || PHOTOS.dj,
    team: [],
    brief: true,
    sums: {
      tickets,
      capacity,
      people,
      inside,
      net: net ?? 0,
      gross: net ?? 0,
      refunded: 0,
      free: 0,
    },
  });

interface Money {
  gross: number;
  fees: number;
  refunded: number;
  net: number;
}
export interface RawSales {
  tickets: Money;
  merch: Money;
  total: Money;
  sold: number;
  capacity: number;
  people: number;
  free: number;
  inside: number;
  unnamed: number;
  asked: number;
  sentBack: number;
  orders: number;
  came: number;
  byDay: NonNullable<Sums["byDay"]>;
  byTier: NonNullable<Sums["byTier"]>;
  byCity: NonNullable<Sums["byCity"]>;
  byPromo: NonNullable<Sums["byPromo"]>;
}
/** The pages talk about tickets, with merch on a line of its own. */
export const toSums = (s: RawSales): Sums => ({
  gross: s.tickets.gross,
  refunded: s.tickets.refunded,
  net: s.tickets.gross - s.tickets.refunded,
  fees: s.tickets.fees,
  merch: s.merch.gross - s.merch.refunded,
  tickets: s.sold,
  capacity: s.capacity,
  people: s.people,
  free: s.free,
  inside: s.inside,
  unnamed: s.unnamed,
  asked: s.asked,
  sentBack: s.sentBack,
  orders: s.orders,
  came: s.came,
  byDay: s.byDay,
  byTier: s.byTier,
  byCity: s.byCity,
  byPromo: s.byPromo,
});

export type RawOrder = Omit<Order, "tier"> & { tier: string | null };
export const toOrder = (o: RawOrder): Order => ({ ...o, tier: o.tier ?? "" });
/** A band's costumes at one Carnival. Money comes as words. */
export interface RawShop {
  isOpen: boolean;
  opensOn: string | null;
  until: string | null;
  rules:
    | (Pick<BandRules, "sizes" | "sizesBy" | "depositBack"> & {
        currency: Ev["currency"];
        balanceDue: string | null;
        collection: Record<"place" | "from" | "until" | "notes", string | null>;
      } & Record<string, unknown>)
    | null;
  sections: {
    id: string;
    name: string;
    description: string | null;
    imageUrl: string | null;
    costumes: {
      id: string;
      name: string;
      includes: string[];
      price: string;
      deposit: string | null;
      closed: boolean;
      stock: { size: string; made: number; taken: number }[];
    }[];
  }[];
}
export interface RawCostume {
  id: string;
  name: string;
  email: string | null;
  section: { id: string };
  costume: { id: string };
  size: string;
  total: string;
  paid: string;
  owed: string;
  collectedAt: string | null;
  remindedAt: string | null;
}
const bySize = (
  stock: RawShop["sections"][number]["costumes"][number]["stock"],
  what: "made" | "taken",
) => Object.fromEntries(stock.map((s) => [s.size, s[what]]));
const toRules = ({
  rules,
  isOpen,
  opensOn,
  until,
}: RawShop): BandRules | undefined => {
  if (!rules) return undefined;
  const { sizes, sizesBy, depositBack, currency, collection, ...rest } = rules;
  return {
    sizes,
    sizesBy,
    depositBack,
    isOpen,
    currency,
    rest: {
      ...rest,
      opensOn,
      until,
      collectPlace: collection.place,
      collectFrom: collection.from,
      collectUntil: collection.until,
      collectNotes: collection.notes,
    },
  };
};
export const toBand = (shop: RawShop, orders: RawCostume[]): Partial<Ev> => ({
  band: toRules(shop),
  balanceDue: shop.rules?.balanceDue ?? null,
  sections: shop.sections.map((s) => ({
    id: s.id,
    name: s.name,
    about: s.description ?? "",
    img: s.imageUrl ?? "",
    open: !s.costumes.length || s.costumes.some((c) => !c.closed),
    tiers: s.costumes.map((c) => ({
      id: c.id,
      name: c.name,
      includes: c.includes.join(", "),
      price: Number(c.price),
      deposit: Number(c.deposit ?? 0),
      stock: bySize(c.stock, "made"),
      taken: bySize(c.stock, "taken"),
    })),
  })),
  masquerade: orders.map((o) => ({
    id: o.id,
    name: o.name,
    email: o.email ?? "",
    section: o.section.id,
    tier: o.costume.id,
    size: o.size,
    paid: Number(o.paid),
    total: Number(o.total),
    owed: Number(o.owed),
    reminded: o.remindedAt && shortDay(o.remindedAt.slice(0, 10)),
    remindedOn: o.remindedAt?.slice(0, 10),
    released: false,
    collected: !!o.collectedAt,
  })),
});
export type RawGuest = Omit<Guest, "tier"> & { tier: string | null };
export const toGuest = (g: RawGuest): Guest => ({ ...g, tier: g.tier ?? "" });
export type RawWaiter = Waiter;
export interface RawPayouts extends PayoutPlan {
  payouts: Payout[];
}

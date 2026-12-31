/* Every number shown on the pages is worked out here from the orders and guests, so they always agree. */
import { LIVE } from "@/config/env";
import { addDays, eventDays, many, shortDay, TODAY } from "./lib";
import { noPin } from "./places";
import type { Ev, Guest, Masquerader, Sums, Tier } from "./types";
import type { Tone } from "@/kit/kit";

/** Tickets sold or given away, not counting refunds. */
export const sold = (e: Ev, tier: Tier) =>
  tier.count?.sold ??
  e.guests.filter((g) => g.tier === tier.id && g.state === "valid").length /
    tier.people;
export const held = (e: Ev, tier: Tier) =>
  tier.count?.held ??
  e.holds.filter((h) => h.tier === tier.id).reduce((n, h) => n + h.count, 0);
/** Kept aside for people on the waiting list who have been offered one. */
export const offered = (e: Ev, tier: Tier) =>
  tier.count?.offered ??
  e.waiting
    .filter((w) => w.state === "offered" && (w.offer ?? w.tier) === tier.id)
    .reduce((n, w) => n + w.count, 0);
export const left = (e: Ev, tier: Tier) =>
  tier.count?.left ??
  Math.max(0, tier.capacity - sold(e, tier) - held(e, tier) - offered(e, tier));

export type TierState = "onsale" | "soldout" | "early" | "ended" | "paused";
export const tierState = (e: Ev, t: Tier): TierState =>
  isOver(e)
    ? "ended"
    : t.count
      ? t.count.state
      : t.paused || e.status === "postponed" || e.status === "unpublished"
        ? "paused"
        : t.opens && t.opens > TODAY
          ? "early"
          : t.closes && t.closes < TODAY
            ? "ended"
            : left(e, t) === 0
              ? "soldout"
              : "onsale";

export function totals(e: Ev): Sums {
  if (e.sums) return e.sums;
  const money = e.orders.filter(
    (o) => o.state === "paid" || o.state === "part" || o.state === "refunded",
  );
  const gross = money.reduce((n, o) => n + o.total, 0);
  const refunded = money.reduce((n, o) => n + o.refunded, 0);
  const tickets = e.tiers.reduce((n, t) => n + sold(e, t), 0);
  const capacity = e.tiers.reduce((n, t) => n + t.capacity, 0);
  const valid = e.guests.filter((g) => g.state === "valid");
  return {
    gross,
    refunded,
    net: gross - refunded,
    tickets,
    capacity,
    people: valid.length,
    free: valid.filter((g) => g.free).length,
  };
}

/** Everything BRDRS is holding for this event. Fees a vendor paid the organiser directly aren't part of it. */
export function holding(e: Ev) {
  if (e.payoutPlan) {
    const { merch, total } = e.payoutPlan.holding;
    return { costumes: 0, merch, fees: 0, total };
  }
  const tickets = totals(e);
  // A real band's money is its own, whoever's event it's on.
  const costumes = LIVE ? 0 : e.masquerade.reduce((n, m) => n + m.paid, 0);
  const merch = e.merch.reduce((n, m) => n + m.sold * m.price, 0);
  const fees = e.stands
    .filter((s) => s.state === "confirmed" && !s.direct)
    .reduce((n, s) => n + s.fee, 0);
  return {
    costumes,
    merch,
    fees,
    total: tickets.net + costumes + merch + fees,
  };
}

export const expected = (e: Ev, day: string) => {
  const works = new Set(
    e.tiers.filter((t) => t.days.includes(day)).map((t) => t.id),
  );
  return e.guests.filter((g) => g.state === "valid" && works.has(g.tier));
};
export const inside = (e: Ev, day: string) =>
  expected(e, day).filter((g) => g.in[day]);

/** How many are inside today, for when the whole guest list isn't here. */
export const cameIn = (e: Ev) => e.sums?.inside ?? inside(e, doorDay(e)).length;

/** Tickets and money for each day of the last `n` days on sale. */
export function byDay(e: Ev, n: number) {
  if (e.sums?.byDay) {
    const last = e.sums.byDay.slice(-n);
    return {
      days: last.map((d) => shortDay(d.day)),
      tickets: last.map((d) => d.tickets),
      money: last.map((d) => d.money),
    };
  }
  const end =
    e.status === "finished" || e.status === "cancelled"
      ? (e.start ?? TODAY).slice(0, 10)
      : TODAY;
  const days = Array.from({ length: n }, (_, i) => addDays(end, i - n + 1));
  const tickets = new Map(days.map((d) => [d, 0]));
  const money = new Map(days.map((d) => [d, 0]));
  for (const o of e.orders) {
    const d = o.at.slice(0, 10);
    if (
      !tickets.has(d) ||
      o.free ||
      o.state === "pending" ||
      o.state === "failed"
    )
      continue;
    tickets.set(d, (tickets.get(d) ?? 0) + o.qty);
    money.set(d, (money.get(d) ?? 0) + o.total);
  }
  return {
    days: days.map(shortDay),
    tickets: [...tickets.values()],
    money: [...money.values()],
  };
}

export function byCity(e: Ev) {
  if (e.sums?.byCity) return e.sums.byCity;
  const count = new Map<string, number>();
  for (const o of e.orders)
    if (o.state === "paid" && !o.free)
      count.set(o.from, (count.get(o.from) ?? 0) + o.qty);
  return [...count]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
}

/** People coming in, counted every half hour from doors. */
export function arrivals(e: Ev, day: string) {
  const mins = inside(e, day).map((g) => {
    const [h, m] = g.in[day].at.split(":").map(Number);
    return Math.floor((h * 60 + m) / 30);
  });
  if (!mins.length) return { times: [], values: [] };
  const from = Math.min(...mins);
  const to = Math.max(...mins);
  const slots = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return {
    times: slots.map((s) => `${Math.floor(s / 2)}:${s % 2 ? "30" : "00"}`),
    values: slots.map((s) => mins.filter((m) => m === s).length),
  };
}

export const costume = (e: Ev, m: Masquerader) =>
  e.sections
    .find((s) => s.id === m.section)
    ?.tiers.find((t) => t.id === m.tier);
export const owes = (e: Ev, m: Masquerader) =>
  m.owed ??
  (m.released ? 0 : Math.max(0, (costume(e, m)?.price ?? 0) - m.paid));
export const taken = (e: Ev, section: string, tier: string, size?: string) =>
  e.masquerade.filter(
    (m) =>
      !m.released &&
      m.section === section &&
      m.tier === tier &&
      (!size || m.size === size),
  ).length;

export const STATUS: Record<Ev["status"], { tone: Tone; name: string }> = {
  draft: { tone: "plain", name: "Draft" },
  checking: { tone: "info", name: "With BRDRS to check" },
  changes: { tone: "warn", name: "Changes needed" },
  onsale: { tone: "good", name: "On sale" },
  live: { tone: "info", name: "Happening now" },
  unpublished: { tone: "warn", name: "Taken down" },
  postponed: { tone: "warn", name: "Postponed" },
  cancelled: { tone: "bad", name: "Cancelled" },
  finished: { tone: "plain", name: "Finished" },
};

export interface Job {
  id: string;
  title: string;
  note: string;
  to: string;
  done: boolean;
  /** Can't go on sale without it. */
  must: boolean;
}
/** Orders whose buyer is waiting to hear about their money. */
export const askedBack = (e: Ev) =>
  e.sums?.asked ?? e.orders.filter((o) => o.asked).length;

/** What's left before launch. */
export function jobs(e: Ev): Job[] {
  const { line, about } = e.page.saved;
  // What they typed when they made the event counts. Nobody should have to describe it twice before it can sell.
  const described = `${line}${about}`.trim().length > 20;
  const list: (Job | false)[] = [
    {
      id: "dates",
      title: "Set the dates",
      note: "When doors open and when it ends",
      to: "details#when",
      done: !!e.start && !!e.end,
      must: true,
    },
    {
      id: "venue",
      title: "Add the venue",
      note: "People plan their trip around it",
      to: "details#where",
      done: !!e.venue,
      must: true,
    },
    noPin(e.at) && {
      id: "pin",
      title: "Put the pin on the entrance",
      note: "Drivers follow it, not the address",
      to: "details#where",
      done: false,
      must: !!e.venue,
    },
    {
      id: "tickets",
      title: "Create a ticket",
      note: "Name, price and how many",
      to: "tickets",
      done: e.tiers.length > 0,
      must: true,
    },
    {
      id: "words",
      title: "Write what it’s about",
      note: "Two sentences is enough",
      to: "page?panel=words",
      done: described,
      must: true,
    },
    described && {
      id: "more",
      title: "Say more about the day",
      note: "What it feels like, who it’s for, what to bring",
      to: "page?panel=words",
      done: about.trim().length > 20,
      must: false,
    },
    {
      id: "lineup",
      title: "Add your line-up",
      note: "Even one name helps it sell",
      to: "lineup",
      done: e.people.some((p) => p.state === "confirmed"),
      must: false,
    },
    e.mas && {
      id: "costumes",
      title: "Set your section sizes",
      note: "How many of each costume you can make",
      to: "costumes",
      done: e.sections.length > 0,
      must: false,
    },
    {
      id: "map",
      title: "Mark the venue map",
      note: "Gates, toilets, first aid",
      to: "map",
      done: e.places.length > 2,
      must: false,
    },
    {
      id: "door",
      title: "Invite door staff",
      note: "They scan tickets from their own phones",
      to: "check-in",
      done: e.door.some((d) => d.state !== "removed"),
      must: false,
    },
  ];
  return list.filter((j): j is Job => !!j);
}
/** Loose ends once tickets are selling: someone is waiting, or something will go wrong on the day. */
export function needs(e: Ev): Job[] {
  const list: Job[] = [];
  const add = (
    n: number,
    id: string,
    title: string,
    note: string,
    to: string,
  ) => {
    if (n) list.push({ id, title, note, to, done: false, must: false });
  };
  const asked = askedBack(e);
  add(
    asked,
    "refunds",
    `Answer ${many(asked, "refund request")}`,
    "The buyer is waiting to hear",
    "orders?tab=asked",
  );
  const owing = e.masquerade.filter((m) => owes(e, m) > 0).length;
  add(
    owing,
    "owing",
    `${many(owing, "masquerader")} still owe`,
    `Balances are due ${e.balanceDue ? shortDay(e.balanceDue) : "soon"}`,
    "costumes?tab=owing",
  );
  const acts = e.people.filter((p) => p.state === "invited");
  add(
    acts.length,
    "acts",
    acts.length === 1
      ? `${acts[0]?.name} hasn’t confirmed`
      : `${many(acts.length, "name")} on the line-up haven’t confirmed`,
    "They stay off your page until they do",
    "lineup",
  );
  const stalls = e.stands.filter((s) => s.state === "asked").length;
  add(
    stalls,
    "stalls",
    `${many(stalls, "vendor")} asked for a stand`,
    "Say yes or no, and give them a place",
    "stands",
  );
  const unnamed =
    e.sums?.unnamed ??
    e.guests.filter((g) => g.state === "valid" && !g.name).length;
  add(
    unnamed,
    "names",
    `${many(unnamed, "ticket")} without a name`,
    "Friends of the buyer who haven’t been added",
    "attendees?show=unnamed",
  );
  const door = e.door.filter((d) => d.state === "invited").length;
  add(
    door,
    "doorstaff",
    `${many(door, "door invite")} not answered`,
    "Resend it, or invite someone else",
    "check-in",
  );
  return list;
}
export const blockers = (e: Ev) => jobs(e).filter((j) => j.must && !j.done);

export const guestName = (g: Guest) => g.name ?? "No name yet";
export const tierName = (e: Ev, id: string) =>
  e.tiers.find((t) => t.id === id)?.name ?? "Ticket";
/** Not public yet: still being built, or with BRDRS to check. */
export const isDraft = (e: Ev) =>
  e.status === "draft" || e.status === "checking" || e.status === "changes";
export const isOver = (e: Ev) =>
  e.status === "finished" || e.status === "cancelled";
/** The event day the door is working on: today if it's one of them, otherwise the first. */
export const doorDay = (e: Ev) => {
  if (e.today) return e.today;
  const days = eventDays(e);
  return days.includes(TODAY) ? TODAY : (days[0] ?? TODAY);
};

/** The ticket a form starts on: the first one with any left. */
export const firstOpen = (e: Ev) =>
  (e.tiers.find((t) => left(e, t) > 0) ?? e.tiers[0])?.id ?? "";

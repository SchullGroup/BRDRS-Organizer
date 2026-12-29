/* The sample events, shared by every page so an action on one shows on the others.
   TODO(backend): each function here becomes a call to the events API. */
import { useSyncExternalStore } from "react";
import { SAMPLES } from "./data";
import { eventDays, toCents, TODAY } from "./lib";
import { holding } from "./stats";
import type { Ev, Guest, Order, PageDesign } from "./types";

interface State {
  events: Ev[];
  /** The event the menu shows when you're on a page that isn't about one. */
  last: string;
}
let state: State = { events: SAMPLES, last: "soca-sunrise" };
const heard = new Set<() => void>();
const read = () => state;
const watch = (f: () => void) => {
  heard.add(f);
  return () => {
    heard.delete(f);
  };
};
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  heard.forEach((f) => f());
};

export const useEvents = () => useSyncExternalStore(watch, read).events;
export const useEvent = (id: string | undefined) =>
  useSyncExternalStore(watch, read).events.find((e) => e.id === id);
export const useLastEvent = () => {
  const s = useSyncExternalStore(watch, read);
  return s.events.find((e) => e.id === s.last) ?? s.events[0];
};
export const findEvent = (id: string) => state.events.find((e) => e.id === id);
export const openEvent = (id: string) => {
  if (state.last !== id) set({ last: id });
};

/** Change one event. Give the new values, or a function of the event as it is now. */
export function edit(
  id: string,
  change: Partial<Ev> | ((e: Ev) => Partial<Ev>),
) {
  set({
    events: state.events.map((e) =>
      e.id === id
        ? { ...e, ...(typeof change === "function" ? change(e) : change) }
        : e,
    ),
  });
}

export function addEvent(e: Ev) {
  let id = e.id;
  for (let n = 2; findEvent(id); n++) id = `${e.id}-${n}`;
  set({ events: [{ ...e, id }, ...state.events], last: id });
  return id;
}
export function removeEvent(id: string) {
  const events = state.events.filter((e) => e.id !== id);
  set({ events, last: state.last === id ? events[0].id : state.last });
}

/* ---------- Status ---------- */
export const publish = (id: string) =>
  edit(id, (e) => ({
    status: "onsale",
    page: { ...e.page, live: e.page.saved, at: TODAY },
  }));
export const unpublish = (id: string) => edit(id, { status: "unpublished" });
export const postpone = (
  id: string,
  to: { start: string; end: string } | null,
  reason: string,
  refundsUntil: string | null,
) =>
  edit(id, (e) => ({
    status: to ? "onsale" : "postponed",
    ...(to ? moveTo(e, to) : {}),
    change: { was: e.change?.was ?? e.start, reason, refundsUntil },
  }));

/**
 * New dates move the tickets, sessions and check-in days with them. Tickets made before there were any dates, or left on
 * a day that's gone, work on every day: a ticket that works on none would turn people away at the door.
 */
function moveTo(e: Ev, to: { start: string; end: string }): Partial<Ev> {
  const from = Date.parse(`${(e.start ?? to.start).slice(0, 10)}T12:00Z`);
  const by = Date.parse(`${to.start.slice(0, 10)}T12:00Z`) - from;
  const move = (iso: string) =>
    new Date(Date.parse(`${iso}T12:00Z`) + by).toISOString().slice(0, 10);
  const had = eventDays(e);
  const days = eventDays({ ...e, ...to });
  return {
    start: to.start,
    end: to.end,
    tiers: e.tiers.map((t) => {
      const all = t.days.length >= had.length;
      const kept = t.days.map(move).filter((d) => days.includes(d));
      return {
        ...t,
        days: all || !kept.length ? days : kept,
        // Selling can't carry on after the doors open.
        closes: t.closes && days[0] && t.closes > days[0] ? days[0] : t.closes,
      };
    }),
    sessions: e.sessions.map((s) => {
      const day = move(s.day);
      return { ...s, day: days.includes(day) ? day : days[days.length - 1] };
    }),
  };
}
export const setDates = (id: string, to: { start: string; end: string }) =>
  edit(id, (e) => moveTo(e, to));

export const cancel = (id: string, reason: string) =>
  edit(id, (e) => ({
    status: "cancelled",
    change: {
      was: e.start,
      reason,
      refundsUntil: null,
      returned: holding(e).total,
    },
    orders: e.orders.map((o) =>
      o.state === "paid" || o.state === "part"
        ? { ...o, state: "refunded", refunded: o.total, asked: null }
        : { ...o, asked: null },
    ),
    guests: e.guests.map((g) => ({ ...g, state: "refunded" as const })),
    // Everything BRDRS is holding goes back: costumes, merch and stands as well as tickets.
    masquerade: e.masquerade.map((m) => ({ ...m, paid: 0, released: true })),
    merch: e.merch.map((m) => ({ ...m, sold: 0, sales: [], on: false })),
    stands: e.stands.map((s) =>
      s.state === "confirmed" && !s.direct ? { ...s, state: "unpaid" } : s,
    ),
    waiting: [],
    news: e.news.filter((n) => n.state !== "scheduled"),
    payouts: [],
  }));

/* ---------- Orders and guests ---------- */
/** Refund the tickets with these codes. They stop working at the door straight away. */
export function refund(id: string, ref: string, codes: string[]) {
  edit(id, (e) => {
    const order = e.orders.find((o) => o.ref === ref);
    const people = e.tiers.find((t) => t.id === order?.tier)?.people ?? 1;
    if (!order) return {};
    const gone = new Set(codes);
    const all = !e.guests.some(
      (g) => g.order === ref && g.state === "valid" && !gone.has(g.code),
    );
    const back = toCents((order.total / order.qty) * (codes.length / people));
    return {
      orders: e.orders.map((o): Order =>
        o.ref === ref
          ? {
              ...o,
              refunded: all ? o.total : o.refunded + back,
              state: all ? "refunded" : "part",
              asked: null,
            }
          : o,
      ),
      guests: e.guests.map((g): Guest =>
        gone.has(g.code) ? { ...g, state: "refunded" } : g,
      ),
    };
  });
}
export const declineRefund = (id: string, ref: string) =>
  edit(id, (e) => ({
    orders: e.orders.map((o) => (o.ref === ref ? { ...o, asked: null } : o)),
  }));

export const editGuest = (id: string, code: string, change: Partial<Guest>) =>
  edit(id, (e) => ({
    guests: e.guests.map((g) => (g.code === code ? { ...g, ...change } : g)),
  }));

const CODE = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const makeCode = (e: Ev) => {
  const prefix =
    e.guests[0]?.code.split("-")[0] ??
    e.name
      .replace(/[^a-z]/gi, "")
      .slice(0, 3)
      .toUpperCase();
  return `${prefix}-${Array.from({ length: 4 }, () => CODE[Math.floor(Math.random() * CODE.length)]).join("")}`;
};

/** Free tickets, or guests brought in from a list. */
export function giveTickets(
  id: string,
  tier: string,
  people: { name: string | null; email: string }[],
) {
  edit(id, (e) => {
    const size = e.tiers.find((t) => t.id === tier)?.people ?? 1;
    const orders: Order[] = [];
    const guests: Guest[] = [];
    people.forEach((p, i) => {
      const ref = `FREE${e.orders.filter((o) => o.free).length + i + 1}`;
      orders.push({
        ref,
        buyer: p.name ?? p.email,
        email: p.email,
        tier,
        qty: 1,
        total: 0,
        refunded: 0,
        at: `${TODAY}T12:00`,
        from: e.city,
        promo: null,
        free: true,
        state: "paid",
        asked: null,
      });
      for (let n = 0; n < size; n++)
        guests.push({
          code: makeCode(e),
          name: n ? null : p.name,
          email: p.email,
          tier,
          order: ref,
          free: true,
          state: "valid",
          in: {},
          movedFrom: null,
        });
    });
    return {
      orders: [...orders, ...e.orders],
      guests: [...guests, ...e.guests],
    };
  });
}

export const checkIn = (
  id: string,
  code: string,
  day: string,
  gate: string,
  at: string,
) =>
  edit(id, (e) => ({
    guests: e.guests.map((g) =>
      g.code === code ? { ...g, in: { ...g.in, [day]: { at, gate } } } : g,
    ),
  }));
export const undoCheckIn = (id: string, code: string, day: string) =>
  edit(id, (e) => ({
    guests: e.guests.map((g) =>
      g.code === code
        ? {
            ...g,
            in: Object.fromEntries(
              Object.entries(g.in).filter(([d]) => d !== day),
            ),
          }
        : g,
    ),
  }));

/** Someone scanned at a session or a stand. */
export const visit = (id: string, spot: string, code: string, at: string) =>
  edit(id, (e) => ({
    went: { ...e.went, [spot]: { ...e.went[spot], [code]: at } },
  }));
export const undoVisit = (id: string, spot: string, code: string) =>
  edit(id, (e) => ({
    went: {
      ...e.went,
      [spot]: Object.fromEntries(
        Object.entries(e.went[spot] ?? {}).filter(([c]) => c !== code),
      ),
    },
  }));

/* ---------- Page ---------- */
export const savePage = (id: string, page: PageDesign) =>
  edit(id, (e) => ({ page: { ...e.page, saved: page }, cover: page.cover }));
export const publishPage = (id: string, page: PageDesign) =>
  edit(id, { page: { saved: page, live: page, at: TODAY }, cover: page.cover });

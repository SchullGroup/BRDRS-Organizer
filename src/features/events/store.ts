/* Every event the pages know about, shared so an action on one shows on the others. A demo starts with made-up events and
   changes them here. A real one starts empty: `live/keep.ts` fills it, and every change goes to the backend first. */
import { useSyncExternalStore } from "react";
import { LIVE } from "@/config/env";
import { api, ApiError } from "@/services/api/client";
import { SAMPLES } from "./data";
import { addDays, eventDays, toCents, TODAY } from "./lib";
import { hosted } from "./live/pictures";
import { follow } from "./parts/merge";
import type { Part } from "./live/load";
import { holding } from "./stats";
import type { Ev, Guest, Order, PageDesign } from "./types";

interface State {
  events: Ev[];
  /** The event the menu shows when you're on a page that isn't about one. */
  last: string;
  /** Which long lists have been fetched, by event. */
  got: Record<string, Part[]>;
  /** The list of events has arrived. */
  listed: boolean;
}
const EMPTY: State = { events: [], last: "", got: {}, listed: false };
const START: State = LIVE
  ? EMPTY
  : { events: SAMPLES, last: "soca-sunrise", got: {}, listed: true };
let state = START;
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
export const useGot = (id: string | undefined): Part[] | undefined =>
  useSyncExternalStore(watch, read).got[id ?? ""];
export const useListed = () => useSyncExternalStore(watch, read).listed;
/** Missing until a real organiser has made their first event. */
export const useLastEvent = (): Ev | undefined => {
  const s = useSyncExternalStore(watch, read);
  return s.events.find((e) => e.id === s.last) ?? s.events[0];
};
export const findEvent = (id: string) => state.events.find((e) => e.id === id);
export const gotOf = (id: string) => state.got[id] ?? [];
export const openEvent = (id: string) => {
  if (state.last !== id) set({ last: id });
};

export type Change = Partial<Ev> | ((e: Ev) => Partial<Ev>);
const change = (id: string, to: Change) =>
  set({
    events: state.events.map((e) =>
      e.id === id ? { ...e, ...(typeof to === "function" ? to(e) : to) } : e,
    ),
  });
/** Change one sample event. Give the new values, or a function of the event as it is now. Real ones use `save`. */
export function edit(id: string, to: Change) {
  if (LIVE) throw new Error("This page changes a sample event. Use save()");
  change(id, to);
}

/* ---------- What the backend sent ---------- */
const LISTS = [
  "orders",
  "guests",
  "waiting",
  "sums",
  "payouts",
  "payoutPlan",
  "marketing",
  "went",
  "bought",
  "sections",
  "masquerade",
  "balanceDue",
  "band",
] as const;
/** What's still being saved, drawn over what the backend last sent. `live/soon.ts` hands this over. */
let over = (e: Ev) => e;
export const drawOver = (f: typeof over) => {
  over = f;
};
/** A whole event, as it is now. The long lists it already had stay until they're fetched again. */
export function put(e: Ev) {
  const had = findEvent(e.id);
  const kept =
    had && Object.fromEntries(LISTS.map((k) => [k, had[k] ?? e[k]] as const));
  const next = over({ ...e, ...kept });
  set({
    events: had
      ? state.events.map((x) => (x.id === e.id ? next : x))
      : [...state.events, next],
  });
}
export function putPart(id: string, part: Part, found: Partial<Ev>) {
  change(id, (e) => over({ ...e, ...found }));
  if (!gotOf(id).includes(part))
    set({ got: { ...state.got, [id]: [...gotOf(id), part] } });
}
/** The list of events. One that's already here in full only has its headline changed. */
export function putList(rows: Ev[]) {
  set({
    listed: true,
    events: rows.map((row) => {
      const had = findEvent(row.id);
      if (!had || had.brief || !row.brief) return row;
      const { name, status, start, end, city, venue, role } = row;
      return { ...had, name, status, start, end, city, venue, role };
    }),
  });
}
/** Someone else signed in, or nobody is. */
export const forget = () => set(START);

let refresh: (id: string, parts: Part[]) => Promise<unknown> = async () => {};
/** `live/keep.ts` hands this over, so the two files don't have to import each other. */
export const refreshWith = (f: typeof refresh) => {
  refresh = f;
};
/**
 * Makes one change. For a real event it asks the backend and then fetches the event as it now is, along with any
 * `lists` the change touches. For a sample it changes the sample. It fails with the backend's own words.
 */
export async function save(
  id: string,
  ask: (at: string) => Promise<unknown>,
  sample: Change,
  lists: Part[] = [],
) {
  if (!LIVE) return edit(id, sample);
  try {
    await ask(`/organiser/events/${id}`);
  } catch (error) {
    // Somebody else changed or removed it first, so show how it really is now.
    if (error instanceof ApiError && [404, 409].includes(error.status))
      void refresh(id, lists).catch(() => {});
    throw error;
  }
  // It's saved by now, so failing to read it back isn't failing to save it.
  await refresh(id, lists).catch(() => {});
}

export function addEvent(e: Ev) {
  let id = e.id;
  for (let n = 2; findEvent(id); n++) id = `${e.id}-${n}`;
  set({ events: [{ ...e, id }, ...state.events], last: id });
  return id;
}
const drop = (id: string) => {
  const events = state.events.filter((e) => e.id !== id);
  set({
    events,
    last: state.last === id ? (events[0]?.id ?? "") : state.last,
  });
};
export async function removeEvent(id: string) {
  if (LIVE) await api.delete(`/organiser/events/${id}`);
  drop(id);
}

/* ---------- Status ---------- */
/** A real event goes to BRDRS to check first, unless it has been on sale before. Read its status afterwards. */
export const publish = (id: string) =>
  save(
    id,
    (at) => api.post(`${at}/publish`),
    (e) => ({
      status: "onsale",
      page: { ...e.page, live: e.page.saved, at: TODAY },
    }),
  );
export const unpublish = (id: string) =>
  save(id, (at) => api.post(`${at}/unpublish`), { status: "unpublished" });
export const postpone = (
  id: string,
  to: { start: string; end: string } | null,
  reason: string,
  /** How many days people can ask for their money back. */
  refundDays: 0 | 7 | 14 | 30,
) =>
  save(
    id,
    (at) => api.post(`${at}/postpone`, { ...to, reason, refundDays }),
    (e) => ({
      status: to ? "onsale" : "postponed",
      ...(to ? moveTo(e, to) : {}),
      change: {
        was: e.change?.was ?? e.start,
        reason,
        refundsUntil: refundDays ? addDays(TODAY, refundDays) : null,
      },
    }),
  );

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

/** `name` is what they typed to show they mean it. */
export const cancel = (id: string, name: string, reason: string) =>
  save(
    id,
    (at) => api.post(`${at}/cancel`, { name, reason }),
    (e) => ({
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
    }),
    ["orders", "guests", "sales"],
  );

/* ---------- Orders and guests ---------- */
/**
 * Refund the tickets with these codes. They stop working at the door straight away. A real order can be refunded `whole`,
 * with any merch in it, and `amount` is what they were shown: if it isn't that any more, nothing happens.
 */
export const refund = (
  id: string,
  ref: string,
  codes: string[],
  { whole, amount }: { whole?: boolean; amount?: number } = {},
) =>
  save(
    id,
    (at) =>
      api.post(`${at}/orders/${ref}/refund`, {
        tickets: whole ? undefined : codes,
        amount,
      }),
    (e) => {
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
    },
    ["orders", "guests", "sales"],
  ).catch(async (failure: unknown) => {
    // Somebody else may have refunded some of it already, so the form shows what's left.
    if (LIVE) await refresh(id, ["orders", "guests"]).catch(() => {});
    throw failure;
  });
export const declineRefund = (id: string, ref: string, why = "") =>
  save(
    id,
    (at) => api.post(`${at}/orders/${ref}/decline-refund`, { why }),
    (e) => ({
      orders: e.orders.map((o) => (o.ref === ref ? { ...o, asked: null } : o)),
    }),
    ["orders"],
  );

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

type Given = { name: string | null; email: string };
/** The most people one request may bring. */
const BATCH = 200;
/** One key for each batch until it's through, so trying again after a lost answer doesn't send anybody a second ticket. */
const keys = new Map<string, string>();
/** Free tickets, or guests brought in from a list. If a batch is refused, the ones before it have gone and are on the list. */
export async function giveTickets(id: string, tier: string, people: Given[]) {
  for (let i = 0; i < people.length; i += BATCH)
    await giveBatch(id, tier, people.slice(i, i + BATCH));
}
const giveBatch = (id: string, tier: string, people: Given[]) =>
  save(
    id,
    async (at) => {
      const what = JSON.stringify([id, tier, people]);
      const idempotencyKey = keys.get(what) ?? crypto.randomUUID();
      keys.set(what, idempotencyKey);
      await api.post(`${at}/guests`, {
        tier,
        people: people.map((p) => ({ ...p, name: p.name ?? "" })),
        idempotencyKey,
      });
      keys.delete(what);
    },
    (e) => {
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
    },
    ["orders", "guests", "sales"],
  );

/* The next four are for the sample events. Real scans go through door/liveDoor.ts. */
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
const keepPage =
  (page: PageDesign, was: PageDesign, live: boolean) => async (at: string) => {
    // It goes back whole, so anything somebody else has saved since `was` goes with it.
    const now = await api.get<Pick<Ev, "page">>(at);
    const next = follow(page, was, now.page.saved);
    await api.put(`${at}/page`, {
      page: {
        ...next,
        cover: await hosted(next.cover),
        notes: next.notes.filter((n) => n.title.trim() || n.text.trim()),
      },
      publish: live,
    });
  };
export const savePage = (id: string, page: PageDesign, was: PageDesign) =>
  save(id, keepPage(page, was, false), (e) => ({
    page: { ...e.page, saved: page },
    cover: page.cover,
  }));
export const publishPage = (id: string, page: PageDesign, was: PageDesign) =>
  save(id, keepPage(page, was, true), {
    page: { saved: page, live: page, at: TODAY },
    cover: page.cover,
  });

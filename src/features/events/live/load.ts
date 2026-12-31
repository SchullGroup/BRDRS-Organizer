/* Fetching events. Every page reads the store, so a page never asks for the same thing twice. */
import { api } from "@/services/api/client";
import type { Marketing } from "../marketing/types";
import { findEvent } from "../store";
import type { Ev, Guest, MasBand, MerchSale, Order, Waiter } from "../types";
import {
  toBand,
  toEv,
  toGuest,
  toOrder,
  toRow,
  toSums,
  type RawCostume,
  type RawEvent,
  type RawGuest,
  type RawOrder,
  type RawPayouts,
  type RawRow,
  type RawSales,
  type RawShop,
} from "./shape";

export const at = (id: string) => `/organiser/events/${id}`;
/** A band has its own addresses, because it has its own team. */
export const bandAt = (b: MasBand) =>
  `/carnival/manage/bands/${b.bandId}/entries/${b.entryId}`;

/** The most rows one request may ask for. */
const PAGE = 1000;
interface Paged {
  pagination: { totalPages: number };
}
/** A whole list, however long: the first page says how many there are, and the rest come together. */
export async function every<T>(path: string, name: string): Promise<T[]> {
  const ask = (page: number) =>
    api.get<Paged & Record<string, T[]>>(path, {
      query: { page, limit: PAGE },
    });
  const first = await ask(1);
  const rest = await Promise.all(
    Array.from({ length: first.pagination.totalPages - 1 }, (_, i) =>
      ask(i + 2),
    ),
  );
  return [first, ...rest].flatMap((p) => p[name]);
}

export async function fetchList(): Promise<Ev[]> {
  const rows = await every<RawRow>("/organiser/events", "events");
  // A draft's card says what is left to do, which takes the whole event.
  return Promise.all(
    rows.map((r) =>
      ["draft", "checking", "changes"].includes(r.status) && r.role !== "door"
        ? fetchEvent(r.id).catch(() => toRow(r))
        : toRow(r),
    ),
  );
}
export const fetchEvent = async (id: string) =>
  toEv(await api.get<RawEvent>(at(id)));

/** The parts of an event that are too long, or too private, to come with it. */
export const PARTS = {
  orders: async (id: string) => ({
    orders: (await every<RawOrder>(`${at(id)}/orders`, "orders")).map(toOrder),
  }),
  guests: async (id: string) => ({
    guests: (await every<RawGuest>(`${at(id)}/guests`, "guests")).map(toGuest),
  }),
  waiting: async (id: string) => ({
    waiting: await every<Waiter>(`${at(id)}/waiting`, "waiting"),
  }),
  sales: async (id: string) => ({
    sums: toSums(
      // Twice the longest stretch on the Sales page, which compares it with the one before.
      await api.get<RawSales>(`${at(id)}/sales`, { query: { days: 180 } }),
    ),
  }),
  bought: async (id: string) => ({
    bought: await every<MerchSale>(`${at(id)}/merch/sales`, "sales"),
  }),
  marketing: async (id: string) => ({
    marketing: await api.get<Marketing>(`${at(id)}/marketing`),
  }),
  costumes: async (id: string): Promise<Partial<Ev>> => {
    const band = findEvent(id)?.masBand;
    if (!band) return {};
    const ask = (page: number) =>
      api.get<{ orders: RawCostume[]; pages: number }>(
        `${bandAt(band)}/orders`,
        { query: { page, limit: PAGE } },
      );
    const [shop, first] = await Promise.all([
      api.get<RawShop>(bandAt(band)),
      ask(1),
    ]);
    const more = await Promise.all(
      Array.from({ length: first.pages - 1 }, (_, i) => ask(i + 2)),
    );
    return toBand(
      shop,
      [first, ...more].flatMap((p) => p.orders),
    );
  },
  payouts: async (id: string) => {
    const { payouts, ...payoutPlan } = await api.get<RawPayouts>(
      `${at(id)}/payouts`,
    );
    return { payouts, payoutPlan };
  },
} satisfies Record<
  string,
  (
    id: string,
  ) => Promise<
    Partial<Ev> & { orders?: Order[]; guests?: Guest[]; waiting?: Waiter[] }
  >
>;
export type Part = keyof typeof PARTS;

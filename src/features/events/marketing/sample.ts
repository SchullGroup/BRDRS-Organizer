/* Marks some of the sample orders as coming through a link or a seller, so every figure on the Marketing page is a count
   of real rows. TODO(backend): replaced by what the event page records. */
import { toCents } from "../lib";
import { dice } from "../make";
import type { Ev } from "../types";
import { cutOf, NONE } from "./sums";
import type { Marketing, Pay, Seller, TrackLink } from "./types";

/** `pull` is their share of orders in every hundred, `rate` how many visitors buy. */
type Draw = { pull: number; rate: number };
export interface Spread {
  seed: number;
  links: (Pick<TrackLink, "name" | "where" | "code"> &
    Draw & { off?: boolean })[];
  sellers: (Pick<Seller, "name" | "kind" | "code"> &
    Partial<Draw> & {
      pay: Pay;
      state?: Seller["state"];
      /** Days the organiser settled up. Each covers everything owed by then. */
      settled?: string[];
    })[];
  ads?: Partial<Marketing["ads"]>;
}

export function spread(e: Ev, s: Spread): Marketing {
  const roll = dice(s.seed);
  const all = [
    ...s.links.map((l, i) => ({ id: `l${i + 1}`, pull: l.pull, pay: null })),
    ...s.sellers.map((x, i) => ({
      id: `s${i + 1}`,
      pull: x.pull ?? 0,
      pay: x.pay,
    })),
  ];
  for (const o of e.orders) {
    if (o.free) continue;
    let at = roll() * 100;
    const from = all.find((x) => (at -= x.pull) < 0);
    if (!from) continue;
    o.via = from.id;
    if (from.pay) o.cut = cutOf(from.pay, o);
  }
  const bought = (id: string) =>
    e.orders.filter((o) => o.via === id && o.state === "paid");
  const visits = (id: string, rate = 0) =>
    rate ? Math.round(bought(id).length / rate) : 0;
  return {
    links: s.links.map((l, i) => ({
      id: `l${i + 1}`,
      name: l.name,
      where: l.where,
      code: l.code,
      visits: visits(`l${i + 1}`, l.rate),
      on: !l.off,
    })),
    sellers: s.sellers.map((x, i) => {
      const id = `s${i + 1}`;
      let before = 0;
      return {
        id,
        name: x.name,
        kind: x.kind,
        pay: x.pay,
        code: x.code,
        visits: visits(id, x.rate),
        state: x.state ?? "selling",
        paid: (x.settled ?? []).map((on, n) => {
          const due = bought(id)
            .filter((o) => o.at.slice(0, 10) <= on)
            .reduce((sum, o) => sum + (o.cut ?? 0), 0);
          const amount = toCents(due - before);
          before = due;
          return { id: `p${n + 1}`, amount, on };
        }),
      };
    }),
    ads: { ...NONE.ads, ...s.ads },
  };
}

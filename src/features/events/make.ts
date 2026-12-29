/* Fills the sample events with believable orders and guests, the same every time, so every total on every page adds up. */
import { addDays, TODAY } from "./lib";
import type { Ev, Guest, MasSection, Masquerader, Order, Size } from "./types";

/** Repeatable random numbers. */
export function dice(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST =
  "Amara Tobi Kezia Femi Shanice Kwame Ngozi Andre Zola Dami Keisha Chidi Ayesha Marlon Efua Seun Nia Jerome Wanjiru Simone Bola Tariq Adwoa Leon Ife Candice Sipho Renee Uche Jamal Abena Dwight Yinka Alicia Otis Temi Carla Obi Safiya Rohan".split(
    " ",
  );
const LAST =
  "Okafor Joseph Mensah Bailey Adeyemi Charles Boateng Williams Eze Mohammed Nwosu Clarke Owusu Balogun Ramdeen Kamau Phillip Dlamini Grant Osei Bello Alexander Achieng Thomas Ojo Pierre Danso Lewis Umeh Samuel".split(
    " ",
  );
const CODE = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export interface Recipe {
  seed: number;
  prefix: string;
  /** Tickets sold per tier. */
  sold: Record<string, number>;
  free: Record<string, number>;
  from: [string, number][];
  opened: string;
  /** Last day of selling. */
  until?: string;
  promo?: { code: string; tier: string };
  /** Share of guests already inside on the event's first day, and by when. */
  arrived?: { share: number; from: number; to: number };
}

export function fill(e: Ev, r: Recipe): Pick<Ev, "orders" | "guests"> {
  const roll = dice(r.seed);
  const pick = <T>(list: T[]) => list[Math.floor(roll() * list.length)];
  const person = () => `${pick(FIRST)} ${pick(LAST)}`;
  const taken = new Set<string>();
  const code = () => {
    let c = "";
    do
      c = Array.from(
        { length: 4 },
        () => CODE[Math.floor(roll() * CODE.length)],
      ).join("");
    while (taken.has(c));
    taken.add(c);
    return `${r.prefix}-${c}`;
  };
  const weight = r.from.reduce((n, [, w]) => n + w, 0);
  const city = () => {
    let at = roll() * weight;
    return (r.from.find(([, w]) => (at -= w) < 0) ?? r.from[0])[0];
  };
  const until = r.until ?? TODAY;
  const span = Math.round(
    (Date.parse(`${until}T12:00`) - Date.parse(`${r.opened}T12:00`)) / 864e5,
  );
  const orders: Order[] = [];
  const guests: Guest[] = [];
  const add = (
    tierId: string,
    left: number,
    free: boolean,
    state: Order["state"],
  ) => {
    const tier = e.tiers.find((t) => t.id === tierId);
    if (!tier) return 0;
    const wave = roll();
    const qty = Math.min(
      left,
      tier.people > 1
        ? 1
        : wave < 0.42
          ? 1
          : wave < 0.8
            ? 2
            : wave < 0.93
              ? 3
              : 4,
    );
    // Sales start with a rush, dip, then build towards the day.
    const early = tier.closes && tier.closes < TODAY;
    const reach = early ? Math.min(span, 18) : span;
    const t = roll() < 0.25 ? roll() * 0.18 : 0.12 + 0.88 * Math.sqrt(roll());
    const on = addDays(r.opened, Math.min(span, Math.round(t * reach)));
    const buyer = person();
    const promo =
      !free && r.promo?.tier === tierId && roll() < 0.16 ? r.promo.code : null;
    const off = promo
      ? (e.promos.find((p) => p.code === promo)?.off ?? 0) / 100
      : 0;
    const total = free ? 0 : Math.round(tier.price * qty * (1 - off));
    const email = `${buyer.toLowerCase().replace(" ", ".")}@example.com`;
    const ref = `${r.prefix}${1000 + orders.length * 7}`;
    const hour = String(8 + Math.floor(roll() * 14)).padStart(2, "0");
    orders.push({
      ref,
      buyer,
      email,
      tier: tierId,
      qty,
      total,
      refunded: state === "refunded" ? total : 0,
      at: `${on}T${hour}:${String(Math.floor(roll() * 60)).padStart(2, "0")}`,
      from: city(),
      promo,
      free,
      state,
      asked: null,
    });
    if (state === "pending" || state === "failed") return qty;
    for (let i = 0; i < qty * tier.people; i++) {
      const named = i === 0 ? buyer : roll() < 0.14 ? null : person();
      const g: Guest = {
        code: code(),
        name: named,
        email,
        tier: tierId,
        order: ref,
        free,
        state: state === "refunded" ? "refunded" : "valid",
        in: {},
        movedFrom: null,
      };
      if (
        r.arrived &&
        state === "paid" &&
        tier.days.length &&
        roll() < r.arrived.share
      ) {
        const { from, to } = r.arrived;
        // Two sums of random numbers make a hump: quiet, busy, quiet.
        const mins = Math.round(
          from + ((roll() + roll() + roll()) / 3) * (to - from),
        );
        g.in[tier.days[0]] = {
          at: `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`,
          gate: roll() < 0.64 ? e.gates[0] : (e.gates[1] ?? e.gates[0]),
        };
      }
      guests.push(g);
    }
    return qty;
  };
  for (const [tier, n] of Object.entries(r.sold))
    for (let left = n; left > 0;)
      left -= add(tier, left, false, "paid") || left;
  for (const [tier, n] of Object.entries(r.free))
    for (let left = n; left > 0;) left -= add(tier, left, true, "paid") || left;
  const first = Object.keys(r.sold)[0];
  for (let i = 0; i < 6; i++) add(first, 2, false, "refunded");
  add(first, 2, false, "pending");
  add(first, 1, false, "failed");
  orders.sort((a, b) => b.at.localeCompare(a.at));
  return { orders, guests };
}

export const SIZES: Size[] = ["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL"];
/** Masqueraders in every section, leaving `spare` costumes unsold in each. Some have paid in full, some still owe. */
export function band(
  sections: MasSection[],
  spare: number[],
  seed: number,
): Masquerader[] {
  const roll = dice(seed);
  const pick = <T>(list: T[]) => list[Math.floor(roll() * list.length)];
  return sections.flatMap((s, si) => {
    const costumes = s.tiers.flatMap((t) =>
      SIZES.flatMap((size) =>
        Array.from({ length: t.stock[size] ?? 0 }, () => ({
          tier: t,
          size,
          at: roll(),
        })),
      ),
    );
    costumes.sort((a, b) => a.at - b.at);
    return costumes.slice(spare[si]).map(({ tier, size }, i) => {
      const name = `${pick(FIRST)} ${pick(LAST)}`;
      const luck = roll();
      const part = Math.round((tier.price - tier.deposit) / 200) * 100;
      return {
        id: `${s.id}-${i}`,
        name,
        email: `${name.toLowerCase().replace(" ", ".")}@example.com`,
        section: s.id,
        tier: tier.id,
        size,
        paid:
          luck < 0.36
            ? tier.price
            : luck < 0.9
              ? tier.deposit
              : tier.deposit + part,
        reminded: null,
        released: false,
      };
    });
  });
}

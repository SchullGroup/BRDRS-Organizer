/* What each link and seller brought in. The backend counts it. For the demo it's worked out from the sample orders. */
import { LIVE } from "@/config/env";
import { liveUrl, money, num, shortUrl, toCents } from "../lib";
import type { Currency, Ev, Order } from "../types";
import type { AdId, Came, Marketing, Pay, Seller } from "./types";

export const NONE: Marketing = {
  links: [],
  sellers: [],
  ads: { meta: "", google: "", tiktok: "" },
};
export const marketing = (e: Ev) => e.marketing ?? NONE;

const NOBODY: Came = { buyers: 0, tickets: 0, money: 0, earned: 0 };

/** Where every ticket came from. */
export function sources(e: Ev) {
  if (LIVE) {
    const { links, sellers, straight = 0, guestList = 0 } = marketing(e);
    const all = [...links, ...sellers];
    return {
      of: (id: string) => all.find((x) => x.id === id)?.came ?? NOBODY,
      straight,
      guestList,
    };
  }
  const holding = new Map<string, number>();
  for (const g of e.guests)
    if (g.state === "valid")
      holding.set(g.order, (holding.get(g.order) ?? 0) + 1);
  const by = new Map<string, Came>();
  let straight = 0;
  let guestList = 0;
  for (const o of e.orders) {
    const people = e.tiers.find((t) => t.id === o.tier)?.people ?? 1;
    const tickets = (holding.get(o.ref) ?? 0) / people;
    if (!tickets) continue;
    if (o.free) guestList += tickets;
    else if (!o.via) straight += tickets;
    else {
      const was = by.get(o.via) ?? NOBODY;
      by.set(o.via, {
        buyers: was.buyers + 1,
        tickets: was.tickets + tickets,
        money: toCents(was.money + o.total - o.refunded),
        earned: toCents(was.earned + ((o.cut ?? 0) * tickets) / o.qty),
      });
    }
  }
  return { of: (id: string) => by.get(id) ?? NOBODY, straight, guestList };
}
export const add = (all: Came[]): Came =>
  all.reduce(
    (a, b) => ({
      buyers: a.buyers + b.buyers,
      tickets: a.tickets + b.tickets,
      money: toCents(a.money + b.money),
      earned: toCents(a.earned + b.earned),
    }),
    NOBODY,
  );

/** What someone earns from one order. */
export const cutOf = (pay: Pay, o: Pick<Order, "qty" | "total">) =>
  pay.per === "ticket"
    ? pay.amount * o.qty
    : pay.per === "share"
      ? toCents((o.total * pay.amount) / 100)
      : 0;
export const paidTo = (s: Pick<Seller, "paid">) =>
  toCents(s.paid.reduce((n, p) => n + p.amount, 0));
/** Never below nothing: a refund after they were paid comes off what they earn next. */
export const owedTo = (s: Seller, came: Came) =>
  s.owed ?? Math.max(0, toCents(came.earned - paidTo(s)));

export const payWords = (pay: Pay, c: Currency) =>
  pay.per === "ticket"
    ? `${money(pay.amount, c)} a ticket`
    : pay.per === "share"
      ? `${num(pay.amount)}% of each ticket`
      : "Not paid for sales";

export const linkTo = (e: Pick<Ev, "id" | "slug">, code: string) =>
  `${liveUrl(e)}?via=${code}`;
export const shownLink = (e: Pick<Ev, "id" | "slug">, code: string) =>
  `${shortUrl(e)}?via=${code}`;
/** A tag nobody else on this event has. */
export function newCode(m: Marketing, name: string) {
  const taken = new Set([...m.links, ...m.sellers].map((x) => x.code));
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 24)
      .replace(/-$/, "") || "link";
  let code = base;
  for (let n = 2; taken.has(code); n++) code = `${base}-${n}`;
  return code;
}

/** People who bought, out of everyone who opened the link. */
export const share = (buyers: number, visits: number) =>
  !visits
    ? "0%"
    : buyers && buyers / visits < 0.01
      ? "Under 1%"
      : `${Math.round((buyers / visits) * 100)}%`;

export const WHERE = [
  "Instagram",
  "TikTok",
  "WhatsApp",
  "Facebook",
  "X",
  "YouTube",
  "LinkedIn",
  "Email",
  "Text message",
  "Poster or flyer",
  "Radio",
  "Another website",
  "Somewhere else",
];

/* ---------- Ad tracking ---------- */
export const ADS: {
  id: AdId;
  name: string;
  hint: string;
  example: string;
  wrong: string;
  /** Finds the ID in whatever was pasted, even if it's the whole script. */
  find: RegExp;
}[] = [
  {
    id: "meta",
    name: "Meta pixel ID",
    hint: "For ads on Facebook and Instagram",
    example: "123456789012345",
    wrong: "A Meta pixel ID is 15 or 16 digits",
    find: /(?<!\d)\d{15,16}(?!\d)/,
  },
  {
    id: "google",
    name: "Google tag ID",
    hint: "For Google Ads and Analytics",
    example: "G-AB12CD34EF",
    wrong: "A Google tag ID starts with G- or AW-",
    find: /\b(G-[A-Z0-9]{8,12}|AW-\d{9,12})\b/i,
  },
  {
    id: "tiktok",
    name: "TikTok pixel ID",
    hint: "For ads on TikTok",
    example: "C1AB2CDE3FGH4IJK5LMN",
    wrong: "A TikTok pixel ID is 20 letters and numbers",
    find: /\b(?=[A-Z]*\d)(?=\d*[A-Z])[A-Z0-9]{20}\b/i,
  },
];
/** The ID in what they typed, or null when there isn't one. Empty means they don't use it. */
export function readAd(id: AdId, text: string) {
  if (!text.trim()) return "";
  const found = ADS.find((a) => a.id === id)?.find.exec(text)?.[0];
  return found?.toUpperCase() ?? null;
}

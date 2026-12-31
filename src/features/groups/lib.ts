import type { Currency } from "@/types/trip";
import { LIVE } from "@/config/env";
import { formatMoney } from "@/lib/format";
import type { GroupTrip, Person } from "./types";

const at = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00`);
const iso = (d: Date) => d.toLocaleDateString("en-CA");
export const today = () => iso(new Date());
export const addDays = (from: string, n: number) => {
  const d = at(from);
  d.setDate(d.getDate() + n);
  return iso(d);
};
/** Days from today: negative once it has gone by. */
export const daysTo = (on: string) =>
  Math.round((at(on).getTime() - at(today()).getTime()) / 864e5);
export const nightsOf = (a: string, b: string) =>
  Math.round((at(b).getTime() - at(a).getTime()) / 864e5);
/** "Fri 8 Jan", or "Fri 8 Jan 2027". */
export const day = (on: string, year = false) =>
  at(on)
    .toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      ...(year && { year: "numeric" }),
    })
    .replace(",", "");
export const span = (a: string, b: string) => {
  const same = a.slice(0, 7) === b.slice(0, 7);
  return `${same ? day(a).replace(/ \w+$/, "") : day(a)} to ${day(b, true)}`;
};
export const money = (n: number, c: Currency) => formatMoney(n, c);
/** "−$300", which never breaks after the minus. */
export const less = (n: number, c: Currency) => `−\u2060${formatMoney(n, c)}`;
export const some = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;
/** "Dele", "Dele and Temi", "Dele, Temi and Zuri". */
export const names = (list: string[]) =>
  list.length < 2
    ? (list[0] ?? "")
    : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
export const first = (p: Person) => (p.you ? "You" : p.name.split(" ")[0]);

/* ---------- Who owes what ---------- */
export const waiting = (p: Person) =>
  p.bank?.state === "waiting" ? p.bank.amount : 0;
/** A bank transfer someone has only started doesn't count until it lands. */
const coming = (p: Person) => (LIVE ? 0 : waiting(p));
export const owed = (p: Person) =>
  p.out ? 0 : Math.max(0, p.share - p.paid - coming(p));
/** The payments that what they've sent so far doesn't cover, oldest first. */
export function toCome(p: Person) {
  if (p.out) return [];
  let left = p.paid + coming(p);
  return p.dues.flatMap((d) => {
    const short = Math.max(0, d.amount - left);
    left = Math.max(0, left - d.amount);
    return short > 0 ? [{ on: d.on, amount: short }] : [];
  });
}
export const lateBy = (p: Person) =>
  toCome(p)
    .filter((d) => daysTo(d.on) < 0)
    .reduce((n, d) => n + d.amount, 0);
export type Standing =
  "out" | "returned" | "late" | "paid" | "waiting" | "track" | "none";
export const standing = (p: Person): Standing =>
  p.out
    ? "out"
    : p.bank?.state === "returned"
      ? "returned"
      : lateBy(p) > 0
        ? "late"
        : p.paid >= p.share
          ? "paid"
          : waiting(p) && (LIVE || !owed(p))
            ? "waiting"
            : p.paid || waiting(p)
              ? "track"
              : "none";
export const going = (t: GroupTrip) => t.people.filter((p) => !p.out);
export const sum = (list: Person[], f: (p: Person) => number) =>
  list.reduce((n, p) => n + f(p), 0);

/** Splits an amount into equal payments, the first one taking any odd coins. */
export const pieces = (total: number, n: number) => {
  const each = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) =>
    i ? each : total - each * (n - 1),
  );
};

/* ---------- What comes back ---------- */
export const spent = (t: GroupTrip) => t.costs.reduce((n, c) => n + c.paid, 0);
/** Everyone's money, including people who have since dropped out. */
export const taken = (t: GroupTrip) =>
  sum(t.people, (p) => p.paid - (p.refund?.amount ?? 0));
export const wallet = (t: GroupTrip) =>
  Math.max(0, taken(t) - spent(t) - (t.cash ?? 0));
/** What one person's part of each booking would lose: money already paid that a business won't return. */
export const lostEach = (t: GroupTrip) =>
  t.costs
    .filter((c) => c.paid > c.back)
    .map((c) => ({
      id: c.id,
      title: c.title,
      amount: Math.round((c.paid - c.back) / t.people.length),
    }));
/** If it was called off today. `even` shares the loss equally, up to what each person paid. */
export function sharesBack(t: GroupTrip, even: boolean) {
  const payers = t.people.filter((p) => p.paid > 0 && !p.refund),
    paid = sum(payers, (p) => p.paid),
    pot = Math.min(
      paid,
      wallet(t) + (t.cash ?? 0) + t.costs.reduce((n, c) => n + c.back, 0),
    );
  let back = payers.map((p) =>
    even ? 0 : Math.floor((p.paid * pot) / (paid || 1)),
  );
  if (even) {
    // Take the same from everyone; anyone who paid less than that loses only what they paid.
    let loss = paid - pot,
      open = payers.map((_, i) => i);
    back = payers.map((p) => p.paid);
    while (loss > 0 && open.length) {
      const each = Math.max(1, Math.floor(loss / open.length));
      open.forEach((i) => {
        const cut = Math.min(each, back[i], loss);
        back[i] -= cut;
        loss -= cut;
      });
      open = open.filter((i) => back[i] > 0);
    }
  } else {
    // The odd ones left by rounding down go round one each, not all to one person.
    let odd = Math.round((pot - back.reduce((a, b) => a + b, 0)) * 100) / 100;
    for (let i = 0; odd > 0 && back.length; i = (i + 1) % back.length) {
      const one = Math.min(1, odd);
      back[i] += one;
      odd = Math.round((odd - one) * 100) / 100;
    }
  }
  return {
    paid,
    pot,
    lost: paid - pot,
    rows: payers.map((p, i) => ({ person: p, back: back[i] })),
  };
}

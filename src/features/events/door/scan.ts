import { clock, day as dayName } from "../lib";
import { guestName, tierName } from "../stats";
import type { Ev, Guest } from "../types";

export type Verdict =
  "valid" | "used" | "wrong-day" | "wrong-event" | "refunded" | "not-found";
export interface Result {
  verdict: Verdict;
  code: string;
  guest: Guest | null;
  /** The one thing door staff need to know, in a few words. */
  why: string;
}
export type Seen = Record<string, { at: string; gate: string }>;

export const WORDS: Record<Verdict, string> = {
  valid: "Let them in",
  used: "Already used",
  "wrong-day": "Wrong day",
  "wrong-event": "Wrong event",
  refunded: "Refunded",
  "not-found": "Not found",
};

/** Decides what a code means at this door, on this day. Works from the list on the phone, so it's the same offline. */
export function look(
  e: Ev,
  others: Ev[],
  typed: string,
  day: string,
  seen: Seen,
): Result {
  const code = typed.trim().toUpperCase();
  const guest = e.guests.find((g) => g.code === code) ?? null;
  if (!guest) {
    const other = others.find(
      (o) => o.id !== e.id && o.guests.some((g) => g.code === code),
    );
    return other
      ? {
          verdict: "wrong-event",
          code,
          guest: null,
          why: `This ticket is for ${other.name}.`,
        }
      : {
          verdict: "not-found",
          code,
          guest: null,
          why: "There's no ticket with this code. Try finding them by name.",
        };
  }
  if (guest.state === "refunded")
    return {
      verdict: "refunded",
      code,
      guest,
      why: "This ticket was refunded, so it no longer works.",
    };
  const tier = e.tiers.find((t) => t.id === guest.tier);
  if (tier && !tier.days.includes(day))
    return {
      verdict: "wrong-day",
      code,
      guest,
      why: `This ticket works on ${tier.days.map((d) => dayName(d)).join(" and ")}.`,
    };
  const was = seen[code] ?? guest.in[day];
  if (was)
    return {
      verdict: "used",
      code,
      guest,
      why: `Came in at ${clock(was.at)}, ${was.gate}.`,
    };
  return { verdict: "valid", code, guest, why: tierName(e, guest.tier) };
}

/** For crew and table tickets: how many of the group are in. */
export function crew(e: Ev, g: Guest, day: string, seen: Seen) {
  const size = e.tiers.find((t) => t.id === g.tier)?.people ?? 1;
  if (size === 1) return null;
  const all = e.guests.filter(
    (x) => x.order === g.order && x.state === "valid",
  );
  const at = Math.floor(all.findIndex((x) => x.code === g.code) / size) * size;
  const group = all.slice(at, at + size);
  return {
    of: group.length,
    in: group.filter((x) => seen[x.code] ?? x.in[day]).length,
    names: group.map(guestName),
  };
}

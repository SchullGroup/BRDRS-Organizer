import { clock, day as dayName } from "../lib";
import { tierName } from "../stats";
import type { Ev, Guest } from "../types";
import { stamp, type Spot, type Stamp } from "./spots";

export type Verdict =
  "valid" | "used" | "wrong-day" | "wrong-event" | "refunded" | "not-found";
export interface Result {
  verdict: Verdict;
  code: string;
  guest: Guest | null;
  /** What to do, in the biggest words on the screen. */
  say: string;
  /** The one thing door staff need to know, in a few words. */
  why: string;
}
export type Seen = Record<string, Stamp>;
/** What the scanner puts on the screen. */
export interface Shown {
  verdict: Verdict;
  code: string;
  name: string | null;
  say: string;
  why: string;
  /** For a ticket that lets in several people: how many of them are in. */
  group: { in: number; of: number } | null;
}

const WORDS: Record<Verdict, string> = {
  valid: "Let them in",
  used: "Already used",
  "wrong-day": "Wrong day",
  "wrong-event": "Wrong event",
  refunded: "Refunded",
  "not-found": "Not found",
};
/** The words for a verdict. The same whether the backend decided it or this phone did. */
export const saying = (
  verdict: Verdict,
  spot: Spot,
  about: { was?: Stamp; days?: string[]; tier?: string; other?: string },
) => ({
  say:
    spot.kind !== "gate" && verdict === "used"
      ? "Already counted"
      : spot.kind === "stand" && verdict === "valid"
        ? "Visit counted"
        : WORDS[verdict],
  why:
    {
      valid: about.tier ?? "",
      used:
        about.was &&
        (spot.kind === "gate"
          ? `Came in at ${clock(about.was.at)}, ${about.was.gate}.`
          : `Scanned here at ${clock(about.was.at)}.`),
      "wrong-day": `This ticket works on ${(about.days ?? []).map((d) => dayName(d)).join(" and ")}.`,
      "wrong-event": `This ticket is for ${about.other}.`,
      refunded: "This ticket was refunded, so it no longer works.",
      "not-found":
        "There’s no ticket with this code. Try finding them by name.",
    }[verdict] ?? "",
});

/** Decides what a code means at this door, on this day, from the sample guests. */
export function look(
  e: Ev,
  others: Ev[],
  typed: string,
  day: string,
  seen: Seen,
  spot: Spot,
): Result {
  const code = typed.trim().toUpperCase();
  const guest = e.guests.find((g) => g.code === code) ?? null;
  const say = (
    verdict: Verdict,
    about: Parameters<typeof saying>[2] = {},
  ): Result => ({ verdict, code, guest, ...saying(verdict, spot, about) });
  if (!guest) {
    const other = others.find(
      (o) => o.id !== e.id && o.guests.some((g) => g.code === code),
    );
    return other ? say("wrong-event", { other: other.name }) : say("not-found");
  }
  if (guest.state === "refunded") return say("refunded");
  const days = e.tiers.find((t) => t.id === guest.tier)?.days;
  if (days && !days.includes(day)) return say("wrong-day", { days });
  const was = seen[code] ?? stamp(e, spot, guest, day);
  return was
    ? say("used", { was })
    : say("valid", { tier: tierName(e, guest.tier) });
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
  };
}

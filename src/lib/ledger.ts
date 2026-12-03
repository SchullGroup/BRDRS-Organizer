import type { Member, MemberBalance, Split, Trip } from "@/types/trip";
import { firstName, formatWeekdayDate, localDay, plural } from "./format";

const NO_BALANCE: Omit<MemberBalance, "memberId"> = {
  paidIn: 0,
  share: 0,
  splitOwed: 0,
  owedToThem: 0,
  balance: 0,
  nextDue: { status: "paid-up" },
  lastNudgedAt: null,
};

/**
 * A member's balance across the wallet and splits, room included. Someone
 * who declined owes no share, as the rest of the backend counts it, though
 * the ledger still lists the standard one for them.
 */
export function memberBalance(trip: Trip, member: Member): MemberBalance {
  const balance = trip.balances.find((b) => b.memberId === member.id) ?? {
    ...NO_BALANCE,
    memberId: member.id,
  };
  if (member.rsvp !== "declined") return balance;
  return { ...balance, share: 0, balance: balance.balance + balance.share };
}

/** Whether there's anything to nudge them about: their share, or splits. */
export function canNudge(trip: Trip, member: Member) {
  const { balance, splitOwed } = memberBalance(trip, member);
  return balance < 0 || splitOwed > 0;
}

/** Who has paid their part back. Whoever paid has nothing to pay back. */
export function splitProgress(split: Split) {
  const owing = split.shares.filter((s) => s.memberId !== split.paidBy);
  const settled = owing.filter((s) => s.settled).length;
  return {
    settled,
    total: owing.length,
    done: settled === owing.length,
    /** What's still to be paid back. */
    left: owing.reduce((sum, s) => sum + (s.settled ? 0 : s.amount), 0),
  };
}

/** The day it was spent, or the day it was added when that wasn't given. */
export const splitDay = (split: Split) =>
  split.spentOn ?? localDay(split.createdAt);

/** "Paid by Ada · Wed, Nov 25" */
export function payerLabel(trip: Trip, split: Split) {
  const day = formatWeekdayDate(splitDay(split));
  if (split.fromWallet) return `Paid from wallet · ${day}`;
  const payer = trip.members.find((m) => m.id === split.paidBy);
  const name = payer
    ? payer.isYou
      ? "you"
      : firstName(payer.name)
    : "someone who left";
  return `Paid by ${name} · ${day}`;
}

export function splitMethodLabel(split: Split) {
  if (split.method === "custom") return "Custom";
  if (split.method === "by-room") return "By room";
  return `Even · ${split.shares.length}`;
}

/**
 * Organizers can mark anyone's part as paid back, except their own: that's
 * for whoever paid to say, as long as they're still on the trip. The backend
 * refuses it with a 403 too.
 */
export const canMarkPaidBack = (split: Split, member: Member | undefined) =>
  !member?.isYou || !split.paidBy;

/**
 * A split can be deleted until money moves: the wallet didn't pay it, and
 * nobody paid their part back in the app. Parts marked by hand are undone
 * first.
 */
export const splitDeleteBlock = (split: Split) => {
  if (split.fromWallet) return "It was paid from the group wallet";
  const paidInApp = split.shares.some(
    (s) => s.settled && !s.confirmedManually && s.memberId !== split.paidBy,
  );
  if (paidInApp) return "Someone has paid their part back in the app";
  return null;
};

/** Splits someone paid for that are still waiting on paybacks. */
export const openSplits = (trip: Trip) =>
  trip.splits.filter((s) => !s.fromWallet && !splitProgress(s).done);

/** Unpaid parts of splits: who owes whom, and for what. */
export const openPaybacks = (trip: Trip) =>
  openSplits(trip).flatMap((split) =>
    split.shares
      .filter((s) => !s.settled && s.memberId !== split.paidBy)
      .map((share) => ({
        split,
        fromId: share.memberId,
        toId: split.paidBy,
        amount: share.amount,
      })),
  );

/** A split someone paid for or still owes, so they can't just be removed. */
export const hasOpenSplits = (trip: Trip, memberId: string) =>
  openSplits(trip).some(
    (split) =>
      split.paidBy === memberId ||
      split.shares.some((s) => s.memberId === memberId && !s.settled),
  );

/** To the cent, with any left over going to the first people. */
export function evenShares(amount: number, people: number): number[] {
  if (!people) return [];
  const cents = Math.round(amount * 100);
  const base = Math.floor(cents / people);
  const left = cents - base * people;
  return Array.from(
    { length: people },
    (_, i) => (base + (i < left ? 1 : 0)) / 100,
  );
}

/** How long people have to pay back a split: "48 hours", "3 days", "1 week". */
export function payBackLabel(hours: number) {
  if (hours % 168 === 0) return plural(hours / 168, "week");
  if (hours > 48 && hours % 24 === 0) return plural(hours / 24, "day");
  return plural(hours, "hour");
}

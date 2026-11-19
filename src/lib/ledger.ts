import type { Member, Split, SplitShare, Trip } from "@/types/trip";
import { roomAdjustment } from "./rooms";
import { memberShare } from "./trip-stats";

/**
 * A member's running balance across the wallet and splits.
 *
 * Paid in: wallet contributions, plus splits they paid for out of pocket and
 * paybacks they've made, minus paybacks they've received.
 * Their share: their wallet share (if going) evened out for room costs, plus
 * their part of splits paid out of pocket. Splits paid from the wallet are
 * already covered by contributions, so they don't count twice.
 */
export function memberLedger(trip: Trip, member: Member) {
  let paidIn = member.paid;
  let share =
    member.rsvp === "going"
      ? memberShare(trip, member) + roomAdjustment(trip, member)
      : 0;
  let splitOwed = 0;

  for (const split of trip.splits) {
    if (split.fromWallet) continue;
    if (split.paidBy === member.id) paidIn += split.amount;
    for (const part of split.shares) {
      if (part.memberId === member.id) share += part.amount;
      if (part.memberId === split.paidBy) continue;
      if (part.settled) {
        if (part.memberId === member.id) paidIn += part.amount;
        if (split.paidBy === member.id) paidIn -= part.amount;
      } else if (part.memberId === member.id) {
        splitOwed += part.amount;
      }
    }
  }

  return { paidIn, share, balance: paidIn - share, splitOwed };
}

export function splitProgress(split: Split) {
  const settled = split.shares.filter((s) => s.settled).length;
  return {
    settled,
    total: split.shares.length,
    done: settled === split.shares.length,
  };
}

/** Splits someone paid for that are still waiting on paybacks. */
export const openSplits = (trip: Trip) =>
  trip.splits.filter((s) => !s.fromWallet && !splitProgress(s).done);

/** Whole naira, with the leftover spread over the first few people. */
export function evenShares(amount: number, memberIds: string[]): number[] {
  if (!memberIds.length) return [];
  const base = Math.floor(amount / memberIds.length);
  const remainder = amount - base * memberIds.length;
  return memberIds.map((_, i) => base + (i < remainder ? 1 : 0));
}

export const sharesFor = (
  memberIds: string[],
  amounts: number[],
  settled: (memberId: string) => boolean,
): SplitShare[] =>
  memberIds.map((memberId, i) => ({
    memberId,
    amount: amounts[i],
    settled: settled(memberId),
  }));

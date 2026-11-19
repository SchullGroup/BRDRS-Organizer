/**
 * Closing out a trip.
 *
 * Contributions: everyone who pays in should end up paying the same share of
 * what they put into the wallet together (or their own custom share of it),
 * evened out for room costs when rooms are split by occupants. Whoever paid
 * in less pays whoever paid in more, in as few payments as possible.
 *
 * Leftover: what's still in the wallet is refunded to those people by share,
 * or kept for the next trip. Chip-ins from people who weren't required stay
 * in the pot.
 *
 * Splits paid out of pocket keep their own paybacks: any still open show up
 * on the statement as they are.
 */
import type { Member, Trip } from "@/types/trip";
import { openSplits } from "./ledger";
import { roomAdjustments } from "./rooms";
import { memberShare, requiredMembers, tripPhase } from "./trip-stats";

export interface Transfer {
  fromId: string;
  toId: string;
  amount: number;
}

/** Splits `total` into whole naira by weight, adding up exactly. */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!sum) return weights.map(() => 0);
  const exact = weights.map((w) => (total * w) / sum);
  const floored = exact.map(Math.floor);
  let left = total - floored.reduce((a, b) => a + b, 0);
  const order = exact
    .map((value, i) => ({ i, rest: value - floored[i] }))
    .sort((a, b) => b.rest - a.rest);
  for (const { i } of order) {
    if (left <= 0) break;
    floored[i] += 1;
    left -= 1;
  }
  return floored;
}

/** People who split the trip's costs: going and not excused. */
export const settlementPayers = requiredMembers;

/** Positive: they're owed. Negative: they owe. Adds up to zero. */
export function settlementPositions(trip: Trip): Map<string, number> {
  const payers = settlementPayers(trip);
  const pool = payers.reduce((sum, m) => sum + m.paid, 0);
  const fair = allocate(
    pool,
    payers.map((m) => memberShare(trip, m)),
  );
  const rooms = roomAdjustments(trip);
  return new Map(
    payers.map((m, i) => [m.id, m.paid - fair[i] - (rooms.get(m.id) ?? 0)]),
  );
}

/** Largest debts settle against largest credits first. */
export function simplifyDebts(positions: Map<string, number>): Transfer[] {
  const debtors = [...positions]
    .filter(([, v]) => v < 0)
    .map(([id, v]) => ({ id, left: -v }))
    .sort((a, b) => b.left - a.left);
  const creditors = [...positions]
    .filter(([, v]) => v > 0)
    .map(([id, v]) => ({ id, left: v }))
    .sort((a, b) => b.left - a.left);

  const transfers: Transfer[] = [];
  let c = 0;
  for (const debtor of debtors) {
    while (debtor.left > 0 && c < creditors.length) {
      const creditor = creditors[c];
      const amount = Math.min(debtor.left, creditor.left);
      transfers.push({ fromId: debtor.id, toId: creditor.id, amount });
      debtor.left -= amount;
      creditor.left -= amount;
      if (creditor.left === 0) c += 1;
    }
  }
  return transfers;
}

export const isClosed = (trip: Trip) => !!trip.settlement.closedAt;

/** Settlement opens once the trip has ended. */
export const canSettle = (trip: Trip) =>
  isClosed(trip) || (trip.status !== "draft" && tripPhase(trip) === "past");

/** What's in the wallet now, or what was left at close. */
export const leftoverAmount = (trip: Trip) =>
  isClosed(trip) ? (trip.settlement.leftoverAtClose ?? 0) : trip.walletBalance;

/** Each payer's part of the leftover, by share. */
export function leftoverShares(trip: Trip) {
  const payers = settlementPayers(trip);
  const amounts = allocate(
    leftoverAmount(trip),
    payers.map((m) => memberShare(trip, m)),
  );
  return payers.map((member, i) => ({ member, amount: amounts[i] }));
}

/** Every payer gets the same, so "₦12,000 each" makes sense. */
export function evenLeftover(trip: Trip) {
  const shares = leftoverShares(trip);
  const first = shares[0]?.amount;
  return shares.every((s) => s.amount === first) ? first : null;
}

export function settlementTotals(trip: Trip) {
  const collected = trip.members.reduce((sum, m) => sum + m.paid, 0);
  const fromWallet = collected - leftoverAmount(trip);
  const outOfPocket = trip.splits
    .filter((s) => !s.fromWallet)
    .reduce((sum, s) => sum + s.amount, 0);
  const spent = fromWallet + outOfPocket;
  const payers = settlementPayers(trip).length;
  const abroad = [
    ...new Set(
      trip.members
        .filter((m) => m.paid > 0 && m.payCurrency && m.payCurrency !== "NGN")
        .map((m) => m.payCurrency!),
    ),
  ];
  return {
    spent,
    perPerson: payers ? Math.round(spent / payers) : 0,
    abroad,
  };
}

export function receiptStats(trip: Trip) {
  const bookings = trip.plans.filter((p) => p.status === "locked");
  const charges = [
    ...bookings.map((p) => ({ title: p.title, receipt: !!p.bookingRef })),
    ...trip.splits.map((s) => ({ title: s.title, receipt: !!s.receipt })),
  ];
  return {
    total: charges.length,
    withReceipt: charges.filter((c) => c.receipt).length,
    missing: charges.filter((c) => !c.receipt).map((c) => c.title),
  };
}

/** Unpaid parts of out-of-pocket splits: who owes whom, and for what. */
export function openPaybacks(trip: Trip) {
  return openSplits(trip).flatMap((split) =>
    split.shares
      .filter((s) => !s.settled && s.memberId !== split.paidBy)
      .map((share) => ({
        split,
        fromId: share.memberId,
        toId: split.paidBy!,
        amount: share.amount,
        nudged: !!share.nudged,
      })),
  );
}

/** One person's lines on their statement. */
export function statementFor(trip: Trip, member: Member) {
  const position = settlementPositions(trip).get(member.id) ?? 0;
  const leftover =
    leftoverShares(trip).find((s) => s.member.id === member.id)?.amount ?? 0;
  return {
    paidIn: member.paid,
    /** Positive: they receive it. Negative: they pay it. */
    evensOut: position,
    leftover,
    /** What the trip cost them, once everything settles. */
    tripCost: member.paid - position - leftover,
  };
}

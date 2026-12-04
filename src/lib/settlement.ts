/** Closing out a trip, from the backend's figures for it. */
import type { Debt, Settlement, Trip } from "@/types/trip";
import { tripPhase } from "./trip-stats";

export const isClosed = (trip: Trip) => !!trip.settledAt;

/** Settlement opens once the trip has ended. Drafts and cancelled trips can't be closed. */
export const canSettle = (trip: Trip) =>
  isClosed(trip) ||
  (trip.status !== "draft" &&
    trip.status !== "cancelled" &&
    tripPhase(trip) === "past");

/** Only the organizer can close a trip. */
export const canClose = (trip: Trip) => trip.myRole === "organizer";

/**
 * Who owes whom. People who declined owe nothing, and unpaid shares are owed
 * to the group wallet, not a person.
 */
export const openDebts = (settlement: Settlement): Debt[] => settlement.debts;

/** Debts that involve this member, either way. */
export const debtsOf = (settlement: Settlement, memberId: string) =>
  settlement.debts.filter(
    (debt) => debt.fromId === memberId || debt.toId === memberId,
  );

/** What a member got back when the trip closed. */
export const refundedTo = (settlement: Settlement, memberId: string) =>
  settlement.refunds
    .filter((refund) => refund.memberId === memberId)
    .reduce((sum, refund) => sum + refund.amount, 0);

/** What a member would get back if the trip closed now. */
export const refundPreviewFor = (settlement: Settlement, memberId: string) =>
  settlement.leftover.refundPreview.find((r) => r.memberId === memberId)
    ?.amount ?? 0;

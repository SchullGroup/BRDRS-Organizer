import { memberOverdue } from "@/lib/trip-stats";
import type { Member, Trip } from "@/types/trip";

/** Behind on a payment that's due, as the backend works it out. */
export const isLate = (trip: Trip, member: Member) => {
  const balance = trip.balances.find((b) => b.memberId === member.id);
  return balance
    ? balance.nextDue.status === "overdue"
    : memberOverdue(trip, member) > 0;
};

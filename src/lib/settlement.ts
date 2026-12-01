/** Closing out a trip, from the backend's figures for it. */
import type { Debt, Settlement, Trip } from "@/types/trip";
import { tripPhase } from "./trip-stats";

export const isClosed = (trip: Trip) => !!trip.settledAt;

/** Settlement opens once the trip has ended. */
export const canSettle = (trip: Trip) =>
  isClosed(trip) || (trip.status !== "draft" && tripPhase(trip) === "past");

/** Only the organizer can close a trip. */
export const canClose = (trip: Trip) => trip.myRole === "organizer";

/**
 * Who owes whom. The backend also lists the shares of people who aren't
 * going; they don't owe anything, so those are left out.
 */
export function openDebts(trip: Trip, settlement: Settlement): Debt[] {
  const going = new Set(
    trip.members.filter((m) => m.rsvp === "going").map((m) => m.name),
  );
  return settlement.debts.filter(
    (debt) => debt.reason !== "share" || going.has(debt.from),
  );
}

/**
 * The leftover is split evenly between everyone who paid in, so someone who
 * paid little can get back more than they put in.
 */
export const overRefunded = (trip: Trip, settlement: Settlement) =>
  trip.members.filter(
    (m) => m.paid > 0 && m.paid < settlement.leftover.perMember,
  );

import type { Member, Room, Trip } from "@/types/trip";
import { parseISODate } from "./format";

const DAY_MS = 86_400_000;

/** Nights between the trip's start and end dates. */
export function tripNights(trip: Trip) {
  if (!trip.startDate || !trip.endDate) return 0;
  return Math.max(
    0,
    Math.round(
      (parseISODate(trip.endDate).getTime() -
        parseISODate(trip.startDate).getTime()) /
        DAY_MS,
    ),
  );
}

export const roomTotal = (trip: Trip, room: Room) =>
  room.pricePerNight * tripNights(trip);

/** What each person in the room pays; the whole room when it's empty. */
export const roomCostEach = (trip: Trip, room: Room) =>
  Math.round(roomTotal(trip, room) / Math.max(1, room.occupantIds.length));

export const roomOf = (trip: Trip, memberId: string) =>
  trip.rooms.find((r) => r.occupantIds.includes(memberId));

/** People who could share a room: everyone who hasn't declined. */
export const roomableMembers = (trip: Trip) =>
  trip.members.filter((m) => m.rsvp !== "declined");

export const unassignedMembers = (trip: Trip) =>
  roomableMembers(trip).filter((m) => !roomOf(trip, m.id));

export const openSpots = (room: Room) =>
  Math.max(0, room.beds - room.occupantIds.length);

/**
 * With room costs split by occupants, the wallet still charges everyone the
 * same share, so the ledger evens it out afterwards: each person who pays in
 * is charged their room's cost minus the average across everyone who pays in.
 * The adjustments add up to zero.
 */
export function roomAdjustments(trip: Trip): Map<string, number> {
  const adjustments = new Map<string, number>();
  if (!trip.roomSplit) return adjustments;
  const costs = trip.members
    .filter((m) => m.rsvp === "going" && !m.exempt)
    .flatMap((m) => {
      const room = roomOf(trip, m.id);
      return room ? [{ id: m.id, cost: roomCostEach(trip, room) }] : [];
    });
  if (!costs.length) return adjustments;
  const mean = costs.reduce((sum, c) => sum + c.cost, 0) / costs.length;
  for (const c of costs) adjustments.set(c.id, Math.round(c.cost - mean));
  // Rounding can leave a naira or two over; give it to the first person.
  const drift = [...adjustments.values()].reduce((sum, a) => sum + a, 0);
  if (drift) {
    const first = costs[0].id;
    adjustments.set(first, adjustments.get(first)! - drift);
  }
  return adjustments;
}

export const roomAdjustment = (trip: Trip, member: Member) =>
  roomAdjustments(trip).get(member.id) ?? 0;

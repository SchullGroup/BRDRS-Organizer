import type { Member, Room, Trip } from "@/types/trip";
import { parseISODate } from "./format";

const DAY_MS = 86_400_000;

/** Nights from one day to another, YYYY-MM-DD. A day trip counts as one. */
export const nightsBetween = (from: string, to: string) =>
  Math.max(
    1,
    Math.round(
      (parseISODate(to).getTime() - parseISODate(from).getTime()) / DAY_MS,
    ),
  );

/** Nights between the trip's start and end dates. */
export function tripNights(trip: Trip) {
  if (!trip.startDate || !trip.endDate) return 1;
  return nightsBetween(trip.startDate, trip.endDate);
}

/** A stay that isn't the whole trip, if the room has one. */
export const ownStay = (trip: Trip, room: Room) =>
  room.checkIn &&
  room.checkOut &&
  (room.checkIn !== trip.startDate || room.checkOut !== trip.endDate)
    ? { checkIn: room.checkIn, checkOut: room.checkOut }
    : null;

/** Nights in the room: its own stay, or the whole trip. */
export function roomNights(trip: Trip, room: Room) {
  if (room.checkIn && room.checkOut) {
    return nightsBetween(room.checkIn, room.checkOut);
  }
  return tripNights(trip);
}

export const roomTotal = (trip: Trip, room: Room) =>
  room.pricePerNight * roomNights(trip, room);

/** What each person in the room pays; the whole room when it's empty. */
export const roomCostEach = (trip: Trip, room: Room) =>
  Math.round(
    (roomTotal(trip, room) / Math.max(1, room.occupantIds.length)) * 100,
  ) / 100;

export const roomOf = (trip: Trip, memberId: string) =>
  trip.rooms.find((r) => r.occupantIds.includes(memberId));

/** Puts a member in a room, or in none with null. */
export const moveMember = (
  rooms: Room[],
  memberId: string,
  roomId: string | null,
) =>
  rooms.map((room) => {
    const others = room.occupantIds.filter((id) => id !== memberId);
    return {
      ...room,
      occupantIds: room.id === roomId ? [...others, memberId] : others,
    };
  });

/** People who could share a room: everyone who hasn't declined. */
export const roomableMembers = (trip: Trip) =>
  trip.members.filter((m) => m.rsvp !== "declined");

export const unassignedMembers = (trip: Trip) =>
  roomableMembers(trip).filter((m) => !roomOf(trip, m.id));

export const openSpots = (room: Room) =>
  Math.max(0, room.beds - room.occupantIds.length);

/** Where someone stands on coming, under their name in room lists. */
export function memberStatus(member: Member) {
  if (member.rsvp === "going") return "Going";
  if (member.rsvp === "declined") return "Not coming";
  if (member.rsvp === "pending") {
    return member.lastActiveAt ? "Hasn't replied" : "Invite pending";
  }
  return `RSVP ${member.rsvp}`;
}

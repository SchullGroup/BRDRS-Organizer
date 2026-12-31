import { daysUntil } from "@/components/format";
import type { Trip } from "@/types/trip";

const base = (trip: Trip) => trip.inviteBase ?? "https://brdrs.app/join/";

export const inviteUrl = (trip: Trip) => base(trip) + trip.inviteCode;

/** The same, the way people read it: "brdrs.app/join/". */
export const inviteHost = (trip: Trip) =>
  base(trip).replace(/^https?:\/\//, "");

/** What's typed for the end of the link, as it will look: "Old Girls 27!" → "old-girls-27". */
export const cleanCode = (typed: string) =>
  typed
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-/, "")
    .slice(0, 30);

/** The last day the invite link works, YYYY-MM-DD, or null if it always does. */
export function inviteEndsOn(trip: Trip): string | null {
  const expiry = trip.inviteExpiry;
  if (expiry.kind === "date") return expiry.day;
  if (expiry.kind === "rsvp-deadline") return trip.rsvpDeadline;
  return null;
}

/** People who open it are told to ask for a new one. */
export const inviteExpired = (trip: Trip) => {
  const day = inviteEndsOn(trip);
  return !!day && daysUntil(day) < 0;
};

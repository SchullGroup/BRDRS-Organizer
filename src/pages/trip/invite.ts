import { daysUntil } from "@/components/format";
import type { Trip } from "@/types/trip";

export const INVITE_HOST = "brdrs.app/join";

export const inviteUrl = (trip: Trip) =>
  `https://${INVITE_HOST}/${trip.inviteCode}`;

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

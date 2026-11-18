import type { Trip } from "@/types/trip";

export const INVITE_HOST = "brdrs.app/join";

export const inviteUrl = (trip: Trip) =>
  `https://${INVITE_HOST}/${trip.inviteCode}`;

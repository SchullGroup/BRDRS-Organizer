import type { BadgeTone } from "@/components/ui/Badge";
import type { Trip, TripStatus } from "@/types/trip";

/** How a trip's status shows in lists. */
export const TRIP_STATUS_BADGE: Record<
  TripStatus,
  { label: string; tone: BadgeTone }
> = {
  collecting: { label: "Collecting", tone: "info" },
  draft: { label: "Draft", tone: "neutral" },
  locked: { label: "Locked", tone: "success" },
  settled: { label: "Settled", tone: "success" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

/** Only the organizer can cancel, and not once it's cancelled or settled. */
export const canCancel = (trip: Trip) =>
  trip.myRole === "organizer" &&
  trip.status !== "draft" &&
  trip.status !== "cancelled" &&
  !trip.settledAt;

/**
 * Only the organizer can delete, and only a draft or a cancelled trip. One
 * with money in its history is refused, and stays cancelled.
 */
export const canDelete = (trip: Trip) =>
  trip.myRole === "organizer" &&
  (trip.status === "draft" || trip.status === "cancelled");

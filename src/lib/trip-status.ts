import type { BadgeTone } from "@/components/ui/Badge";
import type { TripStatus } from "@/types/trip";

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

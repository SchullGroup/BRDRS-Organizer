import { cn } from "@/lib/utils";
import type { TripBasics } from "@/types/trip";

/** A trip's cover, or its colours when nobody has added one. */
export const TripPhoto = ({
  trip,
  className,
}: {
  trip: Pick<TripBasics, "coverImageUrl">;
  className?: string;
}) =>
  trip.coverImageUrl ? (
    <img src={trip.coverImageUrl} alt="" className={cn("o-photo", className)} />
  ) : (
    <span aria-hidden className={cn("o-photo block", className)} />
  );

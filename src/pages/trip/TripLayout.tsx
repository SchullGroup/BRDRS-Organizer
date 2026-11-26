import { useEffect, useState } from "react";
import { Outlet, useNavigate, useParams } from "react-router-dom";
import { CloudOff, MapPinOff } from "lucide-react";
import { PageLoading, PageMessage } from "@/components/PageMessage";
import { Button } from "@/components/ui/Button";
import { ApiError, errorMessage } from "@/services/api/client";
import { useTrips } from "@/stores/trips-context";

/** Not yours to manage, deleted, or not a trip id at all. */
const isMissing = (error: unknown) =>
  error instanceof ApiError && [400, 403, 404].includes(error.status);

/** Loads the trip in the URL for its pages and makes it the sidebar's trip. */
export const TripLayout = () => {
  const { tripId } = useParams();
  const { getTrip, loadTrip, selectTrip } = useTrips();
  const navigate = useNavigate();
  const [failure, setFailure] = useState<{
    tripId: string;
    error: unknown;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);

  const trip = getTrip(tripId);
  const error = failure?.tripId === tripId ? failure?.error : undefined;

  // A trip that's already loaded shows right away and updates in place.
  useEffect(() => {
    if (!tripId) return;
    let current = true;
    loadTrip(tripId).then(
      () => current && setFailure(null),
      (error: unknown) => current && setFailure({ tripId, error }),
    );
    return () => {
      current = false;
    };
  }, [tripId, loadTrip, attempt]);

  useEffect(() => {
    if (trip) selectTrip(trip.id);
  }, [trip?.id, selectTrip]); // eslint-disable-line react-hooks/exhaustive-deps

  if (isMissing(error)) {
    return (
      <PageMessage
        icon={MapPinOff}
        title="We couldn't find that trip"
        text="It may have been deleted, the link may be wrong, or you may not be one of its organizers."
        action={
          <Button variant="outline" onClick={() => navigate("/trips")}>
            Back to my trips
          </Button>
        }
      />
    );
  }

  if (trip) return <Outlet context={trip} />;

  if (error) {
    return (
      <PageMessage
        icon={CloudOff}
        title="We couldn't load this trip"
        text={errorMessage(error, "Something went wrong on our side.")}
        action={
          <Button
            variant="outline"
            onClick={() => {
              setFailure(null);
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
        }
      />
    );
  }

  return <PageLoading label="Loading the trip…" />;
};

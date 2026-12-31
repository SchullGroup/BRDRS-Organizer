import { useEffect, useState } from "react";
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { PageLoading, PageMessage } from "@/components/PageMessage";
import { Button } from "@/components/ui/Button";
import { LIVE } from "@/config/env";
import { tripPath } from "@/config/navigation";
import { Notice } from "@/kit/kit";
import { ApiError, errorMessage } from "@/services/api/client";
import { useTrips } from "@/stores/trips-context";
import type { Permission, Trip } from "@/types/trip";

/** Not yours to manage, deleted, or not a trip id at all. */
const isMissing = (error: unknown) =>
  error instanceof ApiError && [400, 403, 404].includes(error.status);

/** What a helper needs to be allowed to do before a page is any use to them. */
const NEEDS: Record<string, [Permission, string] | undefined> = {
  members: ["invite", "invite people or let them in"],
  itinerary: ["plan", "change the plan"],
  rooms: ["plan", "change the rooms"],
  docs: ["plan", "ask for documents or change who sees them"],
};

const NotAllowed = ({ trip }: { trip: Trip }) => {
  const [need, what] = NEEDS[useLocation().pathname.split("/")[3]] ?? [],
    can = trip.members.find((m) => m.isYou)?.can;
  if (!LIVE || !need || !can || can.includes(need)) return null;
  return (
    <div className="mb-7">
      <Notice title={`You can’t ${what} on this trip`}>
        The main organiser chooses what each helper does.{" "}
        <Link className="k-link" to={tripPath(trip.id, "team")}>
          See what you can do
        </Link>
      </Notice>
    </div>
  );
};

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
        mood="lost"
        title="We couldn’t find that trip"
        text="It may have been deleted, the link may be wrong, or you may not be one of its organisers."
        action={
          <Button variant="outline" onClick={() => navigate("/trips")}>
            Back to my trips
          </Button>
        }
      />
    );
  }

  if (trip)
    return (
      <>
        <NotAllowed trip={trip} />
        <Outlet context={trip} />
      </>
    );

  if (error) {
    return (
      <PageMessage
        mood="oops"
        title="We couldn’t load this trip"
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

import { useEffect } from "react";
import { Outlet, useNavigate, useParams } from "react-router-dom";
import { MapPinOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useTrips } from "@/stores/trips-context";

/** Loads the trip in the URL for its pages and makes it the sidebar's trip. */
export const TripLayout = () => {
  const { tripId } = useParams();
  const { getTrip, selectTrip } = useTrips();
  const navigate = useNavigate();
  const trip = getTrip(tripId);

  useEffect(() => {
    if (trip) selectTrip(trip.id);
  }, [trip?.id, selectTrip]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!trip) {
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
          <MapPinOff className="size-5" />
        </span>
        <h1 className="text-lg font-semibold text-slate-900">
          We couldn't find that trip
        </h1>
        <p className="max-w-sm text-sm text-slate-500">
          It may have been deleted, or the link is wrong.
        </p>
        <Button variant="outline" onClick={() => navigate("/trips")}>
          Back to my trips
        </Button>
      </div>
    );
  }

  return <Outlet context={trip} />;
};

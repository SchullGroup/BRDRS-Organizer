import { useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronRight, CloudOff, SearchX, Users } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { PageLoading, PageMessage } from "@/components/PageMessage";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { tripPath } from "@/config/navigation";
import { formatDateRange, plural } from "@/lib/format";
import { TRIP_STATUS_BADGE } from "@/lib/trip-status";
import { useTrips } from "@/stores/trips-context";
import type { TripSummary } from "@/types/trip";

/** Members & RSVP without a trip yet: pick one to see its people. */
export const MembersTripsPage = () => {
  const { trips, tripsError, reloadTrips } = useTrips();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const query = (params.get("q") ?? "").trim().toLowerCase();

  // Member counts change as people join, so get them fresh each visit.
  useEffect(() => {
    void reloadTrips();
  }, [reloadTrips]);

  if (!trips) {
    return tripsError ? (
      <PageMessage
        icon={CloudOff}
        title="We couldn't load your trips"
        text={tripsError}
        action={
          <Button variant="outline" onClick={() => void reloadTrips()}>
            Try again
          </Button>
        }
      />
    ) : (
      <PageLoading label="Loading your trips…" />
    );
  }

  const visible = trips.filter(
    (trip) =>
      !query ||
      trip.name.toLowerCase().includes(query) ||
      trip.destination?.toLowerCase().includes(query),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Members & RSVP"
        description="Choose a trip to see who's coming, share its invite link and manage roles"
      />

      {trips.length === 0 ? (
        <PageMessage
          icon={Users}
          title="No trips yet"
          text="Create a trip, then invite people to it."
          action={
            <Button onClick={() => navigate("/trips/new")}>Create trip</Button>
          }
        />
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-200 py-14 text-center">
          <SearchX className="size-5 text-slate-400" />
          <p className="text-sm font-medium text-slate-900">No trips match</p>
          <p className="text-sm text-slate-500">
            Nothing found for “{params.get("q")}”.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200">
          {visible.map((trip) => (
            <li key={trip.id}>
              <TripRow trip={trip} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const TripRow = ({ trip }: { trip: TripSummary }) => {
  const badge = TRIP_STATUS_BADGE[trip.status];
  return (
    <Link
      to={tripPath(trip.id, "members")}
      className="group flex items-center gap-4 bg-white px-4 py-3.5 hover:bg-slate-50 focus-visible:relative focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
    >
      {trip.coverImageUrl ? (
        <img
          src={trip.coverImageUrl}
          alt=""
          className="size-11 shrink-0 rounded-lg object-cover"
        />
      ) : (
        <span aria-hidden className="size-11 shrink-0 rounded-lg bg-blue-50" />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-slate-900 group-hover:text-blue-600">
          {trip.name}
        </p>
        <p className="truncate text-sm text-slate-500">
          {trip.destination ?? "Destination not set"} ·{" "}
          {formatDateRange(trip.startDate, trip.endDate)}
        </p>
      </div>
      <p className="hidden shrink-0 text-sm tabular-nums text-slate-600 sm:block">
        {trip.memberCount
          ? `${trip.going} of ${plural(trip.memberCount, "member")} going`
          : "No one invited yet"}
      </p>
      <Badge tone={badge.tone} className="shrink-0">
        {badge.label}
      </Badge>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-slate-400" />
    </Link>
  );
};

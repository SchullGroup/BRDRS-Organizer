import { useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { Empty } from "@/kit/kit";
import { PageHeader } from "@/components/PageHeader";
import { PageLoading, PageMessage } from "@/components/PageMessage";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { tripPath } from "@/config/navigation";
import { formatDateRange, plural } from "@/components/format";
import { TRIP_STATUS_BADGE } from "@/lib/trip-status";
import { useTrips } from "@/stores/trips-context";
import type { TripSummary } from "@/types/trip";
import { TripPhoto } from "./TripPhoto";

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
        mood="oops"
        title="We couldn’t load your trips"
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
    <div className="k-page">
      <PageHeader
        title="Members & RSVP"
        description="Pick a trip to see who’s coming, share its invite link or chase an answer."
      />

      {trips.length === 0 ? (
        <PageMessage
          mood="looking"
          title="No trips yet"
          text="Create a trip, then invite people to it."
          action={
            <Button onClick={() => navigate("/trips/new")}>Create trip</Button>
          }
        />
      ) : visible.length === 0 ? (
        <div className="k-card">
          <Empty mood="lost" title={`Nothing called “${params.get("q")}”`}>
            Try another name or place, or clear the search.
          </Empty>
        </div>
      ) : (
        <ul className="k-card flush o-list">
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
      className="flex items-center max-sm:flex-wrap gap-x-5 gap-y-3 px-5 py-4 transition-colors hover:bg-(--raise) focus-visible:outline-3 focus-visible:-outline-offset-4 focus-visible:outline-(--ink) sm:px-6 sm:py-5"
    >
      <TripPhoto trip={trip} className="size-18 rounded-(--r)" />
      <span className="min-w-0 flex-1 basis-44">
        <b className="block text-lg leading-snug font-semibold">{trip.name}</b>
        <small className="block text-[15px] text-(--soft)">
          {trip.destination ?? "No destination yet"}
          {trip.startDate &&
            `, ${formatDateRange(trip.startDate, trip.endDate)}`}
        </small>
      </span>
      <span className="w-full max-w-36 text-[15px] lg:max-w-56 max-sm:order-1 max-sm:max-w-none">
        <span className="mb-2 block tabular-nums">
          {trip.memberCount
            ? `${trip.going} of ${plural(trip.memberCount, "person", "people")} going`
            : "Nobody invited yet"}
        </span>
        <ProgressBar
          value={trip.memberCount ? trip.going / trip.memberCount : 0}
          tone="green"
          label={`Going on ${trip.name}`}
        />
      </span>
      <span className="flex w-28 shrink-0 justify-end max-sm:hidden">
        <Badge tone={badge.tone}>{badge.label}</Badge>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-(--faint)" />
    </Link>
  );
};

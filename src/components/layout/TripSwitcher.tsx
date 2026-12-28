import { Link, useNavigate } from "react-router-dom";
import { Check, ChevronsUpDown, Plus } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { tripPath } from "@/config/navigation";
import { formatDateRange } from "@/components/format";
import { useTrips } from "@/stores/trips-context";
import type { TripBasics } from "@/types/trip";

const Thumbnail = ({ trip }: { trip: TripBasics }) =>
  trip.coverImageUrl ? (
    <img
      src={trip.coverImageUrl}
      alt=""
      className="o-photo size-10 rounded-xl"
    />
  ) : (
    <span aria-hidden className="o-photo size-10 rounded-xl" />
  );

const tripSummary = (trip: TripBasics) =>
  trip.startDate && trip.endDate
    ? `${trip.destination ? `${trip.destination}, ` : ""}${formatDateRange(trip.startDate, trip.endDate, { withYear: false })}`
    : (trip.destination ?? "No dates yet");

export const TripSwitcher = ({ trip }: { trip: TripBasics | undefined }) => {
  const { trips, selectTrip } = useTrips();
  const navigate = useNavigate();

  if (!trip) {
    return (
      <Link
        to="/trips/new"
        className="flex items-center gap-3 rounded-(--r) bg-(--surface) p-2.5 transition-colors hover:bg-(--raise) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--ink)"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-(--tint) text-(--ink)">
          <Plus className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold text-(--text)">
            No trip yet
          </span>
          <span className="block text-[14px] text-(--soft)">
            Create one to start
          </span>
        </span>
      </Link>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex w-full cursor-pointer items-center gap-2.5 rounded-(--r) bg-(--surface) p-2.5 text-left transition-colors hover:bg-(--raise) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--ink)">
        <Thumbnail trip={trip} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-(--text)">
            {trip.name}
          </span>
          <span className="block truncate text-[14px] text-(--soft)">
            {tripSummary(trip)}
          </span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-(--faint)" />
        <span className="sr-only">Switch trip</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-(--radix-dropdown-menu-trigger-width)"
      >
        <DropdownMenuLabel>Your trips</DropdownMenuLabel>
        {trips?.map((item) => (
          <DropdownMenuItem
            key={item.id}
            onSelect={() => {
              selectTrip(item.id);
              navigate(tripPath(item.id));
            }}
          >
            <Thumbnail trip={item} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{item.name}</span>
              <span className="block truncate text-[14px] text-(--soft)">
                {tripSummary(item)}
              </span>
            </span>
            {item.id === trip.id && (
              <Check aria-label="Open now" className="shrink-0 text-(--ink)" />
            )}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate("/trips/new")}>
          <Plus aria-hidden /> Create trip
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

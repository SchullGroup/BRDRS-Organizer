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
import { formatDateRange } from "@/lib/format";
import { useTrips } from "@/stores/trips-context";
import type { TripBasics } from "@/types/trip";

const Thumbnail = ({ trip }: { trip: TripBasics }) =>
  trip.coverImageUrl ? (
    <img
      src={trip.coverImageUrl}
      alt=""
      className="size-9 shrink-0 rounded-lg object-cover"
    />
  ) : (
    <span aria-hidden className="size-9 shrink-0 rounded-lg bg-blue-50" />
  );

const tripSummary = (trip: TripBasics) =>
  `${trip.destination ?? "Destination not set"} · ${formatDateRange(trip.startDate, trip.endDate, { withYear: false })}`;

export const TripSwitcher = ({ trip }: { trip: TripBasics | undefined }) => {
  const { trips, selectTrip } = useTrips();
  const navigate = useNavigate();

  if (!trip) {
    return (
      <Link
        to="/trips/new"
        className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 hover:bg-white focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500">
          <Plus className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-slate-900">
            No trip yet
          </span>
          <span className="block text-xs text-slate-500">
            Create one to start
          </span>
        </span>
      </Link>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2 text-left shadow-xs hover:border-slate-300 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500">
        <Thumbnail trip={trip} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-slate-900">
            {trip.name}
          </span>
          <span className="block truncate text-xs text-slate-500">
            {tripSummary(trip)}
          </span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-slate-400" />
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
              <span className="block truncate text-xs text-slate-500">
                {tripSummary(item)}
              </span>
            </span>
            {item.id === trip.id && (
              <Check className="size-4 shrink-0 text-blue-600" />
            )}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate("/trips/new")}>
          <Plus className="size-4" /> Create trip
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

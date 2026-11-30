import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CloudOff, Map as MapIcon, SearchX } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { PageLoading, PageMessage } from "@/components/PageMessage";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { StatGroup, type Stat } from "@/components/ui/StatGroup";
import { tripPath } from "@/config/navigation";
import {
  formatDateRange,
  formatMoney,
  formatMoneyShort,
  plural,
} from "@/lib/format";
import { tripPhase } from "@/lib/trip-stats";
import { TRIP_STATUS_BADGE } from "@/lib/trip-status";
import { useTrips } from "@/stores/trips-context";
import type { Currency, TripsStats, TripSummary } from "@/types/trip";
import { ImportDialog } from "./import/ImportDialog";

const TABS = [
  { value: "all", label: "All" },
  { value: "upcoming", label: "Upcoming" },
  { value: "drafts", label: "Drafts" },
  { value: "past", label: "Past" },
] as const;
type Tab = (typeof TABS)[number]["value"];

function matchesTab(trip: TripSummary, tab: Tab) {
  const phase = tripPhase(trip);
  if (tab === "upcoming") return phase === "upcoming" || phase === "ongoing";
  if (tab === "drafts") return phase === "draft";
  if (tab === "past") return phase === "past" || phase === "cancelled";
  return true;
}

/** Trips can be in different currencies, so each one is added up alone. */
function collectedStat(trips: TripSummary[]): Pick<Stat, "value" | "hint"> {
  const totals = new Map<Currency, { collected: number; target: number }>();
  for (const { currency, collected, target } of trips) {
    const sum = totals.get(currency) ?? { collected: 0, target: 0 };
    totals.set(currency, {
      collected: sum.collected + collected,
      target: sum.target + target,
    });
  }
  const all = [...totals];
  if (all.length === 1) {
    const [[currency, { collected, target }]] = all;
    return {
      value: formatMoney(collected, currency),
      hint: target
        ? `${Math.round((collected / target) * 100)}% of target`
        : undefined,
    };
  }
  return {
    value: all
      .map(([currency, { collected }]) => formatMoneyShort(collected, currency))
      .join(" + "),
  };
}

function overviewStats(trips: TripSummary[], stats: TripsStats): Stat[] {
  const { nextTripInDays, travelersInvitedThisWeek, joinRequests } = stats;
  return [
    {
      label: "Upcoming trips",
      value: stats.upcomingTrips,
      hint:
        nextTripInDays === null
          ? undefined
          : `Next in ${plural(nextTripInDays, "day")}`,
    },
    {
      label: "Travelers invited",
      value: stats.travelersInvited,
      hint: travelersInvitedThisWeek
        ? `+${travelersInvitedThisWeek} this week`
        : undefined,
      hintTone: "positive",
    },
    { label: "Collected", ...collectedStat(trips) },
    {
      label: "Join requests",
      value: joinRequests,
      hint: joinRequests ? "Needs review" : "All clear",
      hintTone: joinRequests ? "warning" : "muted",
    },
  ];
}

export const MyTripsPage = () => {
  const { trips, stats, tripsError, reloadTrips } = useTrips();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>("all");
  const [importing, setImporting] = useState(false);
  const query = (params.get("q") ?? "").trim().toLowerCase();

  // Totals change as people join and pay, so get them fresh each visit.
  useEffect(() => {
    void reloadTrips();
  }, [reloadTrips]);

  if (!trips || !stats) {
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
      matchesTab(trip, tab) &&
      (!query ||
        trip.name.toLowerCase().includes(query) ||
        trip.destination.toLowerCase().includes(query)),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="My trips"
        description="Trips you organize or co-organize"
        actions={
          <>
            <Button variant="outline" onClick={() => setImporting(true)}>
              Import a solo itinerary
            </Button>
            <Button onClick={() => navigate("/trips/new")}>Create trip</Button>
          </>
        }
      />
      <ImportDialog open={importing} onOpenChange={setImporting} />

      {trips.length === 0 ? (
        <EmptyState onImport={() => setImporting(true)} />
      ) : (
        <>
          <StatGroup stats={overviewStats(trips, stats)} />
          <SegmentedTabs
            label="Filter trips"
            options={TABS}
            value={tab}
            onChange={setTab}
            className="self-start"
          />
          {visible.length ? (
            <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {visible.map((trip) => (
                <li key={trip.id}>
                  <TripCard trip={trip} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-200 py-14 text-center">
              <SearchX className="size-5 text-slate-400" />
              <p className="text-sm font-medium text-slate-900">
                No trips match
              </p>
              <p className="text-sm text-slate-500">
                {query
                  ? `Nothing found for “${params.get("q")}”.`
                  : "There are no trips in this tab yet."}
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
};

const TripCard = ({ trip }: { trip: TripSummary }) => {
  const badge = TRIP_STATUS_BADGE[trip.status];
  const settled = trip.status === "settled";

  const audience =
    trip.status === "draft"
      ? "Draft"
      : settled
        ? plural(trip.memberCount, "member")
        : `${trip.memberCount} invited`;

  return (
    <Link
      to={tripPath(trip.id)}
      className="group block overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-md focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
    >
      <div className="relative h-30 bg-blue-50">
        {trip.coverImageUrl && (
          <img
            src={trip.coverImageUrl}
            alt=""
            className="absolute inset-0 size-full object-cover"
          />
        )}
        <Badge
          tone={badge.tone}
          className="absolute left-4 top-4 rounded-md bg-white/80 backdrop-blur-sm"
        >
          {badge.label}
        </Badge>
      </div>
      <div className="flex flex-col gap-3 p-4">
        <div>
          <h2 className="font-semibold text-slate-900 group-hover:text-blue-600">
            {trip.name}
          </h2>
          <p className="text-sm text-slate-500">
            {trip.destination} · {formatDateRange(trip.startDate, trip.endDate)}{" "}
            · {audience}
          </p>
        </div>
        <Meter
          label={settled ? "Went" : "Going"}
          value={`${trip.going} of ${trip.memberCount}`}
          ratio={trip.memberCount ? trip.going / trip.memberCount : 0}
          tone="green"
        />
        <Meter
          label={settled ? "Settled" : "Group wallet"}
          value={
            trip.target
              ? `${formatMoneyShort(trip.collected, trip.currency)} / ${formatMoneyShort(trip.target, trip.currency)}`
              : "Not set up"
          }
          ratio={trip.target ? trip.collected / trip.target : 0}
          tone="blue"
        />
      </div>
    </Link>
  );
};

const Meter = ({
  label,
  value,
  ratio,
  tone,
}: {
  label: string;
  value: string;
  ratio: number;
  tone: "green" | "blue";
}) => (
  <div className="flex flex-col gap-1.5">
    <div className="flex items-center justify-between text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="font-semibold tabular-nums text-slate-900">{value}</span>
    </div>
    <ProgressBar value={ratio} tone={tone} label={label} />
  </div>
);

const STEPS = [
  {
    title: "Create the trip",
    text: "Destination, dates and a budget per person so everyone knows what to expect.",
  },
  {
    title: "Invite with one link",
    text: "Share it anywhere. You approve who joins and set an RSVP deadline.",
  },
  {
    title: "Collect and settle",
    text: "Members pay into the group wallet. Splits, reminders and the final statement run for you.",
  },
];

const EmptyState = ({ onImport }: { onImport: () => void }) => {
  const navigate = useNavigate();
  return (
    <>
      <section className="flex flex-col items-center rounded-xl border border-slate-200 px-6 py-16 text-center sm:py-20">
        <span className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <MapIcon className="size-5" />
        </span>
        <h2 className="mt-4 font-semibold text-slate-900">
          Plan your first group trip
        </h2>
        <p className="mt-2 max-w-sm text-sm text-pretty text-slate-500">
          Set the destination, dates and budget, then invite your squad with one
          link. You can also turn a solo itinerary into a group trip.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Button onClick={() => navigate("/trips/new")}>Create trip</Button>
          <Button variant="outline" onClick={onImport}>
            Import a solo itinerary
          </Button>
        </div>
      </section>
      <ol className="grid gap-5 md:grid-cols-3">
        {STEPS.map((step, index) => (
          <li
            key={step.title}
            className="rounded-xl border border-slate-200 p-5"
          >
            <span className="flex size-8 items-center justify-center rounded-full bg-blue-50 text-sm font-semibold text-blue-600">
              {index + 1}
            </span>
            <h3 className="mt-3 font-semibold text-slate-900">{step.title}</h3>
            <p className="mt-1 text-sm text-slate-500">{step.text}</p>
          </li>
        ))}
      </ol>
    </>
  );
};

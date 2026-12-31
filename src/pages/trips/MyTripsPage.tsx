import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { Btn, Empty } from "@/kit/kit";
import { Mascot } from "@/kit/Mascot";
import { PageHeader } from "@/components/PageHeader";
import { PageLoading, PageMessage } from "@/components/PageMessage";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { StatGroup, type Stat } from "@/components/ui/StatGroup";
import { LIVE } from "@/config/env";
import { tripPath } from "@/config/navigation";
import {
  countdown,
  daysUntil,
  formatDateRange,
  formatMoney,
  formatMoneyShort,
  plural,
} from "@/components/format";
import arrivals from "@/features/groups/media/arrivals.jpg";
import { tripPhase } from "@/lib/trip-stats";
import { TRIP_STATUS_BADGE } from "@/lib/trip-status";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { TripsStats, TripSummary } from "@/types/trip";
import { ImportDialog } from "./import/ImportDialog";
import { TripPhoto } from "./TripPhoto";

const TABS = [
  { value: "all", label: "All" },
  { value: "upcoming", label: "Upcoming" },
  { value: "drafts", label: "Drafts" },
  { value: "past", label: "Past" },
] as const;
type Tab = (typeof TABS)[number]["value"];
type Group = Exclude<Tab, "all">;

const groupOf = (trip: TripSummary): Group => {
  const phase = tripPhase(trip);
  return phase === "draft"
    ? "drafts"
    : phase === "past" || phase === "cancelled"
      ? "past"
      : "upcoming";
};

const EMPTY_TABS: Record<Group, { title: string; text: string }> = {
  upcoming: {
    title: "Nothing coming up",
    text: "Every trip you’ve planned has been and gone. Time for another?",
  },
  drafts: {
    title: "No drafts",
    text: "Save a trip before it’s ready and you’ll find it here.",
  },
  past: {
    title: "No past trips yet",
    text: "Once a trip is over it moves here, ready to copy for next time.",
  },
};

/** Trips can be in different currencies, so the backend totals each alone. */
function collectedStat(stats: TripsStats): Pick<Stat, "value" | "hint"> {
  const totals = stats.byCurrency.filter(
    (total, _, all) => all.length === 1 || total.collected > 0,
  );
  if (!totals.length) return { value: "None yet" };
  if (totals.length === 1) {
    const [{ currency, collected, target, percentOfTarget }] = totals;
    return {
      value: formatMoney(collected, currency),
      hint: target ? `${percentOfTarget}% of what’s due` : undefined,
    };
  }
  return {
    value: totals
      .map(({ currency, collected }) => formatMoneyShort(collected, currency))
      .join(" + "),
    hint: "Each currency on its own",
  };
}

function overviewStats(stats: TripsStats): Stat[] {
  const { nextTripInDays, travelersInvitedThisWeek, joinRequests } = stats;
  return [
    {
      label: "Trips coming up",
      value: stats.upcomingTrips,
      hint:
        nextTripInDays === null
          ? undefined
          : nextTripInDays > 0
            ? `The next is in ${plural(nextTripInDays, "day")}`
            : "One is happening now",
    },
    {
      label: "People invited",
      value: stats.travelersInvited,
      hint: travelersInvitedThisWeek
        ? `${travelersInvitedThisWeek} this week`
        : undefined,
      hintTone: "positive",
    },
    { label: "Collected", ...collectedStat(stats) },
    {
      label: "Asking to join",
      value: joinRequests,
      hint: joinRequests ? "Waiting for your answer" : "Nobody waiting",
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

  const importDialog = (
    <ImportDialog open={importing} onOpenChange={setImporting} />
  );
  if (!trips.length) {
    return (
      <>
        <FirstTime onImport={() => setImporting(true)} />
        {importDialog}
      </>
    );
  }

  const found = trips.filter(
    (trip) =>
      !query ||
      trip.name.toLowerCase().includes(query) ||
      trip.destination?.toLowerCase().includes(query),
  );
  const inGroup = (group: Group) =>
    tab === "all" || tab === group
      ? found.filter((trip) => groupOf(trip) === group)
      : [];
  const upcoming = inGroup("upcoming").sort((a, b) =>
    (a.startDate ?? "").localeCompare(b.startDate ?? ""),
  );
  const drafts = inGroup("drafts");
  const past = inGroup("past");
  const [next, ...later] = upcoming;

  return (
    <div className="k-page">
      <PageHeader
        title="My trips"
        description="Everything you’re organising, soonest first."
        actions={
          <>
            <Btn kind="soft" to="/templates">
              Use a template
            </Btn>
            <Button variant="outline" onClick={() => setImporting(true)}>
              Import a solo trip
            </Button>
            <Button onClick={() => navigate("/trips/new")}>Create trip</Button>
          </>
        }
      />
      {importDialog}

      <SegmentedTabs
        label="Filter trips"
        options={TABS}
        value={tab}
        onChange={setTab}
      />

      {next && <NextTrip trip={next} />}
      {tab === "all" && !query && <StatGroup stats={overviewStats(stats)} />}
      {later.length > 0 && (
        <Section title="After that">
          <ul
            className={cn("grid gap-4", later.length > 1 && "xl:grid-cols-2")}
          >
            {later.map((trip) => (
              <li key={trip.id}>
                <LaterTrip trip={trip} />
              </li>
            ))}
          </ul>
        </Section>
      )}
      {drafts.length > 0 && (
        <Section title="Drafts">
          <ul className="k-card flush o-list">
            {drafts.map((trip) => (
              <TripRow key={trip.id} trip={trip} to={tripPath(trip.id)}>
                <Btn small kind="soft" to={tripPath(trip.id, "edit")}>
                  Finish it
                </Btn>
              </TripRow>
            ))}
          </ul>
        </Section>
      )}
      {past.length > 0 && (
        <Section title="Been and gone">
          <ul className="k-card flush o-list">
            {past.map((trip) => (
              <PastTrip key={trip.id} trip={trip} />
            ))}
          </ul>
        </Section>
      )}

      {!upcoming.length && !drafts.length && !past.length && (
        <div className="k-card">
          {query ? (
            <Empty mood="lost" title={`Nothing called “${params.get("q")}”`}>
              Try another name or place, or clear the search.
            </Empty>
          ) : (
            tab !== "all" && (
              <Empty mood="asleep" title={EMPTY_TABS[tab].title}>
                {EMPTY_TABS[tab].text}
              </Empty>
            )
          )}
        </div>
      )}
    </div>
  );
};

const Section = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <section className="grid grid-cols-1 gap-4">
    <h2 className="k-h2">{title}</h2>
    {children}
  </section>
);

const placeAndDates = (trip: TripSummary) =>
  `${trip.destination ?? "No destination yet"}, ${trip.startDate ? formatDateRange(trip.startDate, trip.endDate) : "no dates yet"}`;

/** The soonest trip, across the page. */
const NextTrip = ({ trip }: { trip: TripSummary }) => {
  const away = trip.startDate ? countdown(daysUntil(trip.startDate)) : null;
  return (
    <section className="k-card flush">
      <Link to={tripPath(trip.id)} className="o-hero rounded-b-none">
        <TripPhoto trip={trip} />
        <div className="words">
          <h2>{trip.name}</h2>
          <p>{placeAndDates(trip)}</p>
        </div>
        {away && (
          <p className="count">
            <b>{away.big}</b>
            {away.small}
          </p>
        )}
      </Link>
      <div className="flex flex-wrap items-center gap-x-10 gap-y-5 p-5 sm:px-7 sm:py-6">
        <Meters
          trip={trip}
          className="flex-1 basis-80 sm:basis-110 sm:grid-cols-2"
        />
        <div className="flex flex-wrap gap-2.5">
          <Btn small kind="soft" to={tripPath(trip.id, "members")}>
            See who’s coming
          </Btn>
          <Btn small kind="soft" to={tripPath(trip.id, "collect")}>
            Collect money
          </Btn>
        </div>
      </div>
    </section>
  );
};

const LaterTrip = ({ trip }: { trip: TripSummary }) => (
  <Link
    to={tripPath(trip.id)}
    className="k-card flush grid h-full transition-colors hover:bg-(--raise) focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-(--ink) sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]"
  >
    <TripPhoto trip={trip} className="h-44 w-full sm:h-full sm:min-h-56" />
    <div className="flex min-w-0 flex-col justify-between gap-6 p-5 sm:p-6">
      <div>
        <h3 className="text-[22px] leading-tight font-extrabold tracking-tight">
          {trip.name}
        </h3>
        <p className="mt-1.5 text-[15px] text-(--soft)">
          {placeAndDates(trip)}
        </p>
      </div>
      <Meters trip={trip} />
    </div>
  </Link>
);

const Meters = ({
  trip,
  className = "",
}: {
  trip: TripSummary;
  className?: string;
}) => (
  <div className={`grid gap-x-8 gap-y-4 ${className}`}>
    <Meter
      label="Going"
      value={`${trip.going} of ${trip.memberCount}`}
      ratio={trip.memberCount ? trip.going / trip.memberCount : 0}
      tone="green"
    />
    <Meter
      label="Paid in"
      value={
        !trip.target
          ? "No budget set"
          : LIVE && trip.collected > trip.target
            ? // It still counts people who’ve since dropped out.
              formatMoney(trip.collected, trip.currency)
            : `${formatMoney(trip.collected, trip.currency)} of ${formatMoney(trip.target, trip.currency)}`
      }
      ratio={trip.target ? trip.collected / trip.target : 0}
      tone="blue"
    />
  </div>
);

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
  <div className="flex flex-col gap-2">
    <div className="flex items-baseline justify-between gap-3 text-[15px]">
      <span className="text-(--soft)">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </div>
    <ProgressBar value={ratio} tone={tone} label={label} />
  </div>
);

/** One line in a list, with a button of its own at the end. */
const TripRow = ({
  trip,
  to,
  note,
  children,
}: {
  trip: TripSummary;
  to: string;
  note?: ReactNode;
  children: ReactNode;
}) => (
  <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4 transition-colors hover:bg-(--raise) sm:px-6">
    <Link
      to={to}
      className="group flex min-w-0 flex-1 basis-60 items-center gap-4 rounded-2xl focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-(--ink)"
    >
      <TripPhoto trip={trip} className="size-16 rounded-2xl" />
      <span className="min-w-0">
        <b className="block truncate text-[17px] font-semibold">{trip.name}</b>
        <small className="block text-[15px] text-(--soft)">
          {placeAndDates(trip)}
        </small>
      </span>
      <ChevronRight
        aria-hidden
        className="size-5 shrink-0 text-(--faint) transition-transform group-hover:translate-x-0.5"
      />
    </Link>
    <div className="flex items-center gap-3">
      {note}
      {children}
    </div>
  </li>
);

const PastTrip = ({ trip }: { trip: TripSummary }) => {
  const called = trip.status === "cancelled";
  const badge = TRIP_STATUS_BADGE[trip.status];
  return (
    <TripRow
      trip={trip}
      to={tripPath(trip.id, called ? "" : "finished")}
      note={
        <Badge
          tone={called || trip.status === "settled" ? badge.tone : "warning"}
        >
          {called || trip.status === "settled" ? badge.label : "Not closed yet"}
        </Badge>
      }
    >
      <Btn small kind="soft" to={tripPath(trip.id, "copy")}>
        Copy<span className="sr-only"> {trip.name}</span>
      </Btn>
    </TripRow>
  );
};

/** Nothing here yet: offer to walk them through it. */
const FirstTime = ({ onImport }: { onImport: () => void }) => (
  <section className="k-card flush grid min-h-[min(76vh,680px)] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
    <div className="flex flex-col justify-center gap-5 p-7 sm:p-12">
      <Mascot mood="hello" size={150} />
      <h1 className="k-h1 text-[clamp(38px,4.6vw,64px)] leading-none">
        Your people are waiting for a plan
      </h1>
      <p className="max-w-[46ch] text-[17px] leading-relaxed text-(--soft)">
        Set up your first trip and we’ll help with the rest: who’s coming, who’s
        paid and who still hasn’t sent their passport.
      </p>
      <div className="mt-2 flex flex-wrap gap-2.5">
        <Btn to="/welcome">Plan my first trip</Btn>
        <Btn kind="soft" to="/templates">
          Look at templates
        </Btn>
      </div>
      <p className="text-[15px] text-(--soft)">
        Know what you’re doing?{" "}
        <Link to="/trips/new" className="k-link">
          Create a trip yourself
        </Link>{" "}
        or{" "}
        <button
          type="button"
          onClick={onImport}
          className="k-link cursor-pointer"
        >
          import a solo one
        </button>
        .
      </p>
    </div>
    <img
      src={arrivals}
      alt=""
      className="h-72 w-full object-cover lg:h-full lg:max-h-[860px]"
    />
  </section>
);

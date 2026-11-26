import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChartNoAxesColumn, Lock, Map as MapIcon, SearchX } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import {
  daysUntil,
  formatDateRange,
  formatNaira,
  formatNairaShort,
  formatShortDate,
  formatWeekdayDate,
  parseISODate,
  plural,
  toISODate,
} from "@/lib/format";
import {
  bookingStats,
  memberOverdue,
  planDisplayStatus,
  planPrice,
  planTitle,
  tripStats,
  type PlanDisplayStatus,
} from "@/lib/trip-stats";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { Plan, Poll, Trip } from "@/types/trip";
import { LockBookingsDialog } from "./LockBookingsDialog";
import { useTripOutlet } from "./trip-outlet";

const STATUS_BADGE: Record<
  PlanDisplayStatus,
  { label: string; tone: BadgeTone }
> = {
  locked: { label: "Locked", tone: "success" },
  held: { label: "Held", tone: "warning" },
  "in-poll": { label: "In poll", tone: "info" },
  "needs-approval": { label: "Needs approval", tone: "danger" },
};

/** Every date from the start of the trip to the end. */
function tripDays(trip: Trip) {
  if (!trip.startDate || !trip.endDate) return [];
  const days: string[] = [];
  const end = parseISODate(trip.endDate);
  for (
    let day = parseISODate(trip.startDate);
    day <= end && days.length < 60;
    day.setDate(day.getDate() + 1)
  ) {
    days.push(toISODate(day));
  }
  return days;
}

const timeLabel = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  const hour = h % 12 || 12;
  return `${hour}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

function priceLabel(trip: Trip, plan: Plan) {
  const { min, max } = planPrice(trip, plan);
  if (!max) return "—";
  if (min === max) return formatNaira(min);
  return `${formatNairaShort(min)}–${formatNairaShort(max).slice(1)}`;
}

function bookingLabel(trip: Trip, plan: Plan) {
  const status = planDisplayStatus(trip, plan);
  if (status === "in-poll") {
    const poll = trip.polls.find((p) => p.id === plan.pollId);
    return poll?.closesOn
      ? `Poll · closes ${formatShortDate(poll.closesOn)}`
      : "Poll";
  }
  if (status === "needs-approval") {
    return `Over ${formatNairaShort(trip.approvalThreshold ?? 0)} limit`;
  }
  return plan.bookingRef ?? "—";
}

const byTime = (a: Plan, b: Plan) =>
  a.date.localeCompare(b.date) || a.time.localeCompare(b.time);

export const ItineraryPage = () => {
  const trip = useTripOutlet();
  const [params] = useSearchParams();
  const query = (params.get("q") ?? "").trim().toLowerCase();
  const days = tripDays(trip);
  // Open on the first day with something still to sort out.
  const [day, setDay] = useState(
    () =>
      [...trip.plans].sort(byTime).find((p) => p.status !== "locked")?.date ??
      days[0] ??
      "",
  );
  const [lockOpen, setLockOpen] = useState(false);
  const bookings = bookingStats(trip);

  const shown = (
    query
      ? trip.plans.filter((p) =>
          [planTitle(trip, p), p.category, p.bookingRef].some((v) =>
            v?.toLowerCase().includes(query),
          ),
        )
      : trip.plans.filter((p) => p.date === day)
  ).sort(byTime);
  const heldToday = trip.plans.filter(
    (p) => p.date === day && p.status === "held",
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Itinerary & polls"
        description="The shared plan everyone sees. Lock bookings once RSVPs and payments clear."
        actions={
          <>
            <Button variant="outline">Start a poll</Button>
            <Button>Add plan</Button>
          </>
        }
      />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21.25rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <section
            aria-label="Plans"
            className="overflow-hidden rounded-xl border border-slate-200"
          >
            <div className="flex flex-wrap items-center gap-3 p-4 sm:flex-nowrap">
              {days.length > 0 && !query && (
                <SegmentedTabs
                  label="Day"
                  options={days.map((date, index) => ({
                    value: date,
                    label: `Day ${index + 1}`,
                  }))}
                  value={day}
                  onChange={setDay}
                  className="min-w-0"
                />
              )}
              {query && (
                <p className="text-sm text-slate-600">
                  {plural(shown.length, "plan")} matching “{params.get("q")}”
                </p>
              )}
              <p className="ml-auto shrink-0 whitespace-nowrap text-sm text-slate-500">
                {bookings.total
                  ? `${plural(bookings.total, "plan")} · ${bookings.locked} locked`
                  : `${formatDateRange(trip.startDate, trip.endDate, { withYear: false })} · nothing planned yet`}
              </p>
            </div>

            {trip.plans.length === 0 ? (
              <NoPlans />
            ) : shown.length === 0 ? (
              <div className="flex flex-col items-center gap-2 border-t border-slate-200 py-14 text-center">
                <SearchX className="size-5 text-slate-400" />
                <p className="text-sm font-medium text-slate-900">
                  {query ? "No plans match" : "Nothing planned for this day"}
                </p>
                <p className="text-sm text-slate-500">
                  {query
                    ? "Try a different word."
                    : "Add a plan or start a poll to fill it."}
                </p>
              </div>
            ) : (
              <PlansTable trip={trip} plans={shown} showDate={!!query} />
            )}
          </section>

          {!query && heldToday.length > 0 && (
            <HeldBanner
              trip={trip}
              held={heldToday}
              onReview={() => setLockOpen(true)}
            />
          )}
        </div>

        <PollsPanel trip={trip} />
      </div>

      <LockBookingsDialog
        trip={trip}
        open={lockOpen}
        onOpenChange={setLockOpen}
        plans={heldToday}
      />
    </div>
  );
};

const headCell =
  "whitespace-nowrap px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500";

const PlansTable = ({
  trip,
  plans,
  showDate,
}: {
  trip: Trip;
  plans: Plan[];
  showDate: boolean;
}) => {
  const going = tripStats(trip).going;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-170 border-t border-slate-200">
        <thead className="bg-slate-50">
          <tr className="border-b border-slate-200">
            <th scope="col" className={headCell}>
              Time
            </th>
            <th scope="col" className={headCell}>
              Plan
            </th>
            <th scope="col" className={headCell}>
              Per person
            </th>
            <th scope="col" className={headCell}>
              Booking
            </th>
            <th scope="col" className={headCell}>
              Going
            </th>
            <th scope="col" className={headCell}>
              Status
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {plans.map((plan) => {
            const status = planDisplayStatus(trip, plan);
            const badge = STATUS_BADGE[status];
            return (
              <tr key={plan.id}>
                <td className="whitespace-nowrap px-4 py-3.5 text-[15px] text-slate-900">
                  {timeLabel(plan.time)}
                  {showDate && (
                    <span className="block text-xs text-slate-500">
                      {formatWeekdayDate(plan.date)}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3.5">
                  <p className="text-[15px] text-slate-900">
                    {planTitle(trip, plan)}
                  </p>
                  <p className="text-xs text-slate-500">{plan.category}</p>
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-[15px] tabular-nums text-slate-900">
                  {priceLabel(trip, plan)}
                </td>
                <td className="px-4 py-3.5 text-sm text-slate-700">
                  {bookingLabel(trip, plan)}
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-sm text-slate-700">
                  {plan.going} of {going}
                </td>
                <td className="px-4 py-3.5">
                  <Badge tone={badge.tone}>
                    {badge.label}
                    {plan.autoLock && status !== "locked" && " · auto-lock"}
                  </Badge>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const HeldBanner = ({
  trip,
  held,
  onReview,
}: {
  trip: Trip;
  held: Plan[];
  onReview: () => void;
}) => {
  const overdue = trip.members.filter((m) => memberOverdue(trip, m) > 0);
  const rsvpOpen = !!trip.rsvpDeadline && daysUntil(trip.rsvpDeadline) >= 0;
  const waitingOn = [
    overdue.length === 1
      ? `${overdue[0].name.split(" ")[0]} pays`
      : overdue.length > 1
        ? "everyone's paid"
        : null,
    rsvpOpen ? "RSVPs close" : null,
  ].filter(Boolean);
  const advice = waitingOn.length
    ? `Lock them once ${waitingOn.join(" and ")}.`
    : "They're ready to lock.";

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-blue-200 bg-blue-50/60 px-4 py-3.5">
      <Lock aria-hidden className="size-4 shrink-0 text-blue-600" />
      <p className="min-w-0 flex-1 text-sm text-slate-700">
        <span className="font-semibold text-slate-900">
          {held.length === 1
            ? "1 plan is held, not locked."
            : `${held.length} plans are held, not locked.`}
        </span>{" "}
        {advice}
      </p>
      <button
        type="button"
        onClick={onReview}
        className="cursor-pointer text-sm font-semibold text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        Review & lock
      </button>
    </div>
  );
};

const NoPlans = () => (
  <div className="flex flex-col items-center border-t border-slate-200 px-6 py-24 text-center">
    <span className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
      <MapIcon className="size-5" />
    </span>
    <h2 className="mt-4 font-semibold text-slate-900">No plans yet</h2>
    <p className="mt-2 max-w-sm text-sm text-pretty text-slate-500">
      Add bookings from BRDRS, something booked elsewhere, or start a poll and
      let the group decide.
    </p>
    <div className="mt-5 flex flex-wrap justify-center gap-3">
      <Button>Add plan</Button>
      <Button variant="outline">Start a poll</Button>
    </div>
  </div>
);

const PollsPanel = ({ trip }: { trip: Trip }) => {
  const open = trip.polls.filter((p) => p.status === "open").length;
  const closed = trip.polls.length - open;
  return (
    <section
      aria-labelledby="polls-title"
      className="rounded-xl border border-slate-200 p-4"
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="polls-title" className="font-semibold text-slate-900">
          Polls
        </h2>
        {trip.polls.length > 0 && (
          <p className="text-sm text-slate-500">
            {open} open · {closed} closed
          </p>
        )}
      </div>
      {trip.polls.length ? (
        <ul className="flex flex-col gap-3">
          {[...trip.polls]
            .sort(
              (a, b) =>
                Number(b.status === "open") - Number(a.status === "open"),
            )
            .map((poll) => (
              <li key={poll.id}>
                <PollCard trip={trip} poll={poll} />
              </li>
            ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center px-2 py-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
            <ChartNoAxesColumn className="size-5" />
          </span>
          <h3 className="mt-4 font-semibold text-slate-900">No polls yet</h3>
          <p className="mt-2 text-sm text-pretty text-slate-500">
            Ask the group to vote on a restaurant, an activity or dates.
          </p>
          <Button variant="outline" className="mt-4">
            Start a poll
          </Button>
        </div>
      )}
    </section>
  );
};

const PollCard = ({ trip, poll }: { trip: Trip; poll: Poll }) => {
  const { closePoll, remindPollVoters } = useTrips();
  const [reminded, setReminded] = useState(false);
  const isOpen = poll.status === "open";
  const topVotes = Math.max(...poll.options.map((o) => o.votes));
  const winner = poll.options.find((o) => o.votes === topVotes);
  const going = tripStats(trip).going;

  const meta = isOpen
    ? [
        poll.date && formatWeekdayDate(poll.date),
        `by ${poll.createdBy}`,
        poll.closesOn && `closes ${formatShortDate(poll.closesOn)}`,
        `${poll.voted} of ${going} voted`,
      ]
    : [
        `by ${poll.createdBy}`,
        poll.closedOn && `closed ${formatShortDate(poll.closedOn)}`,
      ];

  return (
    <article className="rounded-xl border border-slate-200 p-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold text-slate-900">{poll.question}</h3>
        <Badge tone={isOpen ? "info" : "neutral"}>
          {isOpen ? "Open" : "Closed"}
        </Badge>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {meta.filter(Boolean).join(" · ")}
      </p>
      <ul className="mt-3 flex flex-col gap-3">
        {poll.options.map((option) => {
          const leading = topVotes > 0 && option.votes === topVotes;
          return (
            <li key={option.id} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span
                  className={cn("text-slate-900", leading && "font-semibold")}
                >
                  {option.label}
                </span>
                <span className="shrink-0 tabular-nums text-slate-500">
                  {plural(option.votes, "vote")}
                </span>
              </div>
              <div
                aria-hidden
                className="h-1 overflow-hidden rounded-full bg-slate-100"
              >
                <div
                  className={cn(
                    "h-full rounded-full",
                    leading ? "bg-blue-500" : "bg-blue-200",
                  )}
                  style={{
                    width: `${poll.voted ? (option.votes / poll.voted) * 100 : 0}%`,
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      {isOpen ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={reminded}
            onClick={() => {
              remindPollVoters(trip.id, poll.id);
              setReminded(true);
            }}
          >
            {reminded ? "Reminded" : "Remind"}
          </Button>
          <Button
            disabled={topVotes === 0}
            onClick={() => closePoll(trip.id, poll.id)}
          >
            {poll.planId ? "Close & add winner" : "Close poll"}
          </Button>
        </div>
      ) : (
        <p className="mt-3 text-xs text-green-700">
          {poll.winnerAdded
            ? "Winner added to the itinerary"
            : winner && `${winner.label} won`}
        </p>
      )}
    </article>
  );
};

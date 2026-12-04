import { useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ChartNoAxesColumn,
  CircleCheck,
  EllipsisVertical,
  Lock,
  Map as MapIcon,
  SearchX,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import {
  daysUntil,
  firstName,
  formatDateRange,
  formatMoney,
  formatMoneyShort,
  formatShortDate,
  formatWeekdayDate,
  plural,
} from "@/lib/format";
import { timeLabel, tripDays } from "@/lib/itinerary";
import { MAX_OPTIONS } from "@/lib/schemas/itinerary";
import {
  bookingStats,
  isLockable,
  memberOverdue,
  planPrice,
  tripPhase,
  tripStats,
} from "@/lib/trip-stats";
import { cn } from "@/lib/utils";
import { useAction } from "@/hooks/useAction";
import { ApiError } from "@/services/api/client";
import { useTrips } from "@/stores/trips-context";
import type {
  ItineraryImport,
  Plan,
  PlanStatus,
  Poll,
  PollOption,
  Trip,
} from "@/types/trip";
import { PlanDialog } from "./itinerary/PlanDialog";
import { PollDialog } from "./itinerary/PollDialog";
import { PollOptionDialog } from "./itinerary/PollOptionDialog";
import { LockBookingsDialog } from "./LockBookingsDialog";
import { useTripOutlet } from "./trip-outlet";

const STATUS_BADGE: Record<PlanStatus, { label: string; tone: BadgeTone }> = {
  locked: { label: "Locked", tone: "success" },
  held: { label: "Held", tone: "warning" },
  "in-poll": { label: "In poll", tone: "info" },
  "needs-approval": { label: "Needs approval", tone: "danger" },
};

function priceLabel(trip: Trip, plan: Plan) {
  const { min, max } = planPrice(trip, plan);
  if (!max) return "—";
  if (min === max) return formatMoney(min, trip.currency);
  return `${formatMoneyShort(min, trip.currency)}–${formatMoneyShort(max, trip.currency).slice(1)}`;
}

function bookingLabel(trip: Trip, plan: Plan) {
  if (plan.status === "in-poll") {
    const poll = trip.polls.find((p) => p.id === plan.pollId);
    return poll?.closesOn
      ? `Poll · closes ${formatShortDate(poll.closesOn)}`
      : "Poll";
  }
  if (plan.status === "needs-approval") {
    return `Over ${formatMoneyShort(trip.approvalThreshold ?? 0, trip.currency)} limit`;
  }
  // Booked through your solo itinerary, before it was imported.
  if (plan.bookedSpots && plan.status !== "locked") {
    return `Yours · ${plural(plan.bookedSpots, "spot")}`;
  }
  if (plan.bookedElsewhere) {
    return plan.bookingRef
      ? `Booked elsewhere · ${plan.bookingRef}`
      : "Booked elsewhere";
  }
  return plan.bookingRef ?? "—";
}

/** "Ada, Tolu and 3 more", for who's going to a plan. */
function attendeeNames(plan: Plan) {
  const names = plan.attendees.map((a) => firstName(a.name));
  if (names.length <= 3) return names.join(", ");
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
}

/**
 * A plan in a poll is named after its options. The backend names it after
 * the poll's question as well, which is too long for the table.
 */
function planName(trip: Trip, plan: Plan) {
  const poll =
    plan.status === "in-poll"
      ? trip.polls.find((p) => p.id === plan.pollId)
      : undefined;
  return poll ? poll.options.map((o) => o.label).join(" or ") : plan.title;
}

/** Held plans can still change; plans in a poll wait for it to close. */
const canChange = (plan: Plan) =>
  plan.status === "held" || plan.status === "needs-approval";

/** A plan picked from its row, kept while its dialog closes. */
interface RowAction {
  action: "edit" | "remove";
  plan: Plan;
}

/** All-day plans go after the timed ones, as the backend orders them. */
const byTime = (a: Plan, b: Plan) =>
  a.date.localeCompare(b.date) ||
  (a.time ?? "99:99").localeCompare(b.time ?? "99:99");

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
  /** The plans the lock dialog offers, while it's open. */
  const [locking, setLocking] = useState<string[] | null>(null);
  const [adding, setAdding] = useState<"plan" | "poll" | null>(null);
  const [row, setRow] = useState<RowAction | null>(null);
  const [rowOpen, setRowOpen] = useState(false);
  const { removePlan } = useTrips();
  const bookings = bookingStats(trip);
  // Plans and polls are for trips still to come or under way.
  const phase = tripPhase(trip);
  const closed = phase === "past" || phase === "cancelled";
  const closedReason = closed
    ? phase === "past"
      ? "This trip is over"
      : "This trip was cancelled"
    : undefined;
  const actions: Actions = {
    disabled: closed,
    onPlan: () => setAdding("plan"),
    onPoll: () => setAdding("poll"),
  };

  const shown = (
    query
      ? trip.plans.filter((p) =>
          [planName(trip, p), p.category, p.bookingRef].some((v) =>
            v?.toLowerCase().includes(query),
          ),
        )
      : trip.plans.filter((p) => p.date === day)
  ).sort(byTime);
  const heldToday = trip.plans.filter((p) => p.date === day && isLockable(p));
  // Booked for you alone; locking books the rest of the group in.
  const soloBooked = trip.plans.filter(
    (p) => p.needsSpots > 0 && isLockable(p),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Itinerary & polls"
        description="The shared plan everyone sees. Lock bookings once RSVPs and payments clear."
        actions={
          <>
            <Button
              variant="outline"
              disabled={closed}
              title={closedReason}
              onClick={actions.onPoll}
            >
              Start a poll
            </Button>
            <Button
              disabled={closed}
              title={closedReason}
              onClick={actions.onPlan}
            >
              Add plan
            </Button>
          </>
        }
      />

      {trip.itineraryImport && (
        <ImportBanner
          key={trip.itineraryImport.plans}
          trip={trip}
          imported={trip.itineraryImport}
        />
      )}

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
              <NoPlans {...actions} />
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
              <PlansTable
                trip={trip}
                plans={shown}
                showDate={!!query}
                onAction={
                  closed
                    ? undefined
                    : (action) => {
                        setRow(action);
                        setRowOpen(true);
                      }
                }
              />
            )}
          </section>

          {!query && heldToday.length > 0 && (
            <HeldBanner
              trip={trip}
              held={heldToday}
              onReview={() => setLocking(heldToday.map((p) => p.id))}
            />
          )}
          {soloBooked.length > 0 && trip.soloBookings.forPeople > 0 && (
            <Banner
              text={
                <>
                  <span className="font-semibold text-slate-900">
                    {soloBooked.length === 1
                      ? "1 booking was"
                      : `${soloBooked.length} bookings were`}{" "}
                    made for{" "}
                    {plural(trip.soloBookings.forPeople, "person", "people")}.
                  </span>{" "}
                  Locking them books everyone else going.
                </>
              }
              action="Review"
              onAction={() => setLocking(soloBooked.map((p) => p.id))}
            />
          )}
        </div>

        <PollsPanel trip={trip} {...actions} />
      </div>

      <PlanDialog
        trip={trip}
        open={adding === "plan"}
        onOpenChange={(open) => setAdding(open ? "plan" : null)}
        day={day}
        onSaved={(date) => {
          // Show the day it went on, unless a search is showing it already.
          if (!query) setDay(date);
        }}
      />
      {row?.action === "edit" && (
        <PlanDialog
          trip={trip}
          open={rowOpen}
          onOpenChange={setRowOpen}
          plan={row.plan}
          day={day}
          onSaved={(date) => {
            if (!query) setDay(date);
          }}
        />
      )}
      {row?.action === "remove" && (
        <ConfirmDialog
          open={rowOpen}
          onOpenChange={setRowOpen}
          title={`Remove ${row.plan.title}?`}
          description="It comes off the shared itinerary for everyone."
          confirmLabel="Remove"
          cancelLabel="Keep it"
          onConfirm={() => removePlan(trip.id, row.plan.id)}
          errorMessage="We couldn't remove the plan. Try again."
        />
      )}
      <PollDialog
        trip={trip}
        open={adding === "poll"}
        onOpenChange={(open) => setAdding(open ? "poll" : null)}
        day={day}
      />

      <LockBookingsDialog
        trip={trip}
        open={!!locking}
        onOpenChange={(open) => !open && setLocking(null)}
        // Locked plans drop out as the trip reloads.
        plans={trip.plans.filter(
          (p) => locking?.includes(p.id) && isLockable(p),
        )}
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
  onAction,
}: {
  trip: Trip;
  plans: Plan[];
  showDate: boolean;
  /** Unset when the trip is over and its plans can't change. */
  onAction?: (action: RowAction) => void;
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
            {onAction && (
              <th scope="col" className="w-12">
                <span className="sr-only">Actions</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {plans.map((plan) => {
            const status = plan.status;
            const badge =
              status === "held" && plan.needsSpots > 0
                ? ({ label: "Needs spots", tone: "warning" } as const)
                : STATUS_BADGE[status];
            return (
              <tr key={plan.id}>
                <td className="whitespace-nowrap px-4 py-3.5 text-[15px] text-slate-900">
                  {plan.time ? timeLabel(plan.time) : "All day"}
                  {showDate && (
                    <span className="block text-xs text-slate-500">
                      {formatWeekdayDate(plan.date)}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3.5">
                  <p className="text-[15px] text-slate-900">
                    {planName(trip, plan)}
                  </p>
                  <p className="text-xs text-slate-500">
                    {[
                      plan.category,
                      plan.supplier,
                      plan.eachPays && "each pays their own",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </td>
                <td className="whitespace-nowrap px-4 py-3.5 text-[15px] tabular-nums text-slate-900">
                  {priceLabel(trip, plan)}
                </td>
                <td className="px-4 py-3.5 text-sm text-slate-700">
                  {bookingLabel(trip, plan)}
                </td>
                <td className="px-4 py-3.5 text-sm text-slate-700">
                  <span className="whitespace-nowrap">
                    {plan.going} of {going}
                  </span>
                  {/* Only some people: say who. */}
                  {plan.attendees.length > 0 && plan.going < going && (
                    <span
                      className="block max-w-40 truncate text-xs text-slate-500"
                      title={plan.attendees.map((a) => a.name).join(", ")}
                    >
                      {attendeeNames(plan)}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3.5">
                  <Badge tone={badge.tone}>
                    {badge.label}
                    {plan.autoLock && status !== "locked" && " · auto-lock"}
                  </Badge>
                  {status === "needs-approval" &&
                    trip.myRole === "organizer" && (
                      <ApproveButton trip={trip} plan={plan} />
                    )}
                </td>
                {onAction && (
                  <td className="py-3.5 pr-3">
                    {canChange(plan) && (
                      <PlanMenu plan={plan} onAction={onAction} />
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const PlanMenu = ({
  plan,
  onAction,
}: {
  plan: Plan;
  onAction: (action: RowAction) => void;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500">
      <EllipsisVertical className="size-4" />
      <span className="sr-only">Actions for {plan.title}</span>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuItem onSelect={() => onAction({ action: "edit", plan })}>
        Edit plan
      </DropdownMenuItem>
      <DropdownMenuItem
        className="text-red-600 data-highlighted:bg-red-50"
        onSelect={() => onAction({ action: "remove", plan })}
      >
        Remove from itinerary
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

/** The organizer signs off a plan a co-organizer added over the limit. */
const ApproveButton = ({ trip, plan }: { trip: Trip; plan: Plan }) => {
  const { approvePlan } = useTrips();
  const { pending, error, run } = useAction();
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          void run(
            () => approvePlan(trip.id, plan.id),
            "We couldn't approve it. Try again.",
          )
        }
        className="ml-2 cursor-pointer rounded text-sm font-semibold text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? "Approving…" : "Approve"}
        <span className="sr-only"> {plan.title}</span>
      </button>
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </>
  );
};

/** Plans copied from a solo itinerary, with a way to take them off again. */
const ImportBanner = ({
  trip,
  imported,
}: {
  trip: Trip;
  imported: ItineraryImport;
}) => {
  const { undoImport } = useTrips();
  const { pending, error, run } = useAction();
  const [hidden, setHidden] = useState(false);
  const [confirming, setConfirming] = useState(false);
  if (hidden) return null;
  const canUndo = imported.canUndo && trip.myRole === "organizer";
  const from = imported.fromTitle ? ` from “${imported.fromTitle}”` : "";

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <CircleCheck aria-hidden className="size-4 shrink-0 text-green-700" />
        <p className="min-w-0 flex-1 text-sm text-green-800">
          {confirming ? (
            <span className="font-semibold">
              Take the {plural(imported.plans, "imported plan")} and their polls
              off the trip? Your solo itinerary stays as it is.
            </span>
          ) : (
            <>
              <span className="font-semibold">
                Imported {plural(imported.plans, "plan")}
                {from}.
              </span>{" "}
              Your solo itinerary hasn't changed.
            </>
          )}
        </p>
        {confirming ? (
          <>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Keep them
            </Button>
            <Button
              isLoading={pending}
              onClick={() =>
                void run(
                  () => undoImport(trip.id),
                  "We couldn't undo the import. Try again.",
                )
              }
            >
              Undo import
            </Button>
          </>
        ) : (
          <>
            {canUndo && (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="cursor-pointer rounded text-sm font-semibold text-green-800 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-green-600"
              >
                Undo import
              </button>
            )}
            <button
              type="button"
              onClick={() => setHidden(true)}
              className="cursor-pointer rounded-md p-1 text-green-800 hover:bg-green-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-green-600"
            >
              <X className="size-4" />
              <span className="sr-only">Hide</span>
            </button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
};

/** A note under the plans, with one thing to do about it. */
const Banner = ({
  text,
  action,
  onAction,
}: {
  text: ReactNode;
  action: string;
  onAction: () => void;
}) => (
  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-blue-200 bg-blue-50/60 px-4 py-3.5">
    <Lock aria-hidden className="size-4 shrink-0 text-blue-600" />
    <p className="min-w-0 flex-1 text-sm text-slate-700">{text}</p>
    <button
      type="button"
      onClick={onAction}
      className="cursor-pointer text-sm font-semibold text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
    >
      {action}
    </button>
  </div>
);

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
    <Banner
      text={
        <>
          <span className="font-semibold text-slate-900">
            {held.length === 1
              ? "1 plan isn't locked yet."
              : `${held.length} plans aren't locked yet.`}
          </span>{" "}
          {advice}
        </>
      }
      action="Review & lock"
      onAction={onReview}
    />
  );
};

/** What the page's Add plan and Start a poll buttons do. */
interface Actions {
  disabled: boolean;
  onPlan: () => void;
  onPoll: () => void;
}

const NoPlans = ({ disabled, onPlan, onPoll }: Actions) => (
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
      <Button disabled={disabled} onClick={onPlan}>
        Add plan
      </Button>
      <Button variant="outline" disabled={disabled} onClick={onPoll}>
        Start a poll
      </Button>
    </div>
  </div>
);

const PollsPanel = ({
  trip,
  disabled,
  onPoll,
}: { trip: Trip } & Omit<Actions, "onPlan">) => {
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
                <PollCard trip={trip} poll={poll} canDelete={!disabled} />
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
          <Button
            variant="outline"
            className="mt-4"
            disabled={disabled}
            onClick={onPoll}
          >
            Start a poll
          </Button>
        </div>
      )}
    </section>
  );
};

/** Why the poll has no clear winner, or null when it has one. */
function noClearWinner(leaders: PollOption[]) {
  if (!leaders.length) return "Nobody has voted yet, so you pick the winner.";
  if (leaders.length > 1) return "It's a tie, so you pick the winner.";
  return null;
}

const PollCard = ({
  trip,
  poll,
  canDelete,
}: {
  trip: Trip;
  poll: Poll;
  canDelete: boolean;
}) => {
  const { closePoll, remindPollVoters, deletePoll } = useTrips();
  const { pending, error, run } = useAction();
  const [reminded, setReminded] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [adding, setAdding] = useState(false);
  const isOpen = poll.status === "open";
  const canAdd =
    isOpen &&
    canDelete &&
    !poll.votingEnded &&
    poll.options.length < MAX_OPTIONS;
  const topVotes = Math.max(...poll.options.map((o) => o.votes));
  const leaders = topVotes
    ? poll.options.filter((o) => o.votes === topVotes)
    : [];
  const tied = noClearWinner(leaders);
  // Nobody voted: any option can win. A tie: one of the leaders.
  const pickable = leaders.length ? leaders : poll.options;
  const winner = poll.options.find((o) => o.id === poll.winnerId);

  const meta = isOpen
    ? [
        poll.date && formatWeekdayDate(poll.date),
        `by ${poll.createdBy}`,
        poll.votingEnded
          ? "voting ended"
          : poll.closesOn && `closes ${formatShortDate(poll.closesOn)}`,
        `${poll.voted} of ${poll.voters} voted`,
      ]
    : [
        `by ${poll.createdBy}`,
        poll.closedOn && `closed ${formatShortDate(poll.closedOn)}`,
      ];

  const close = (optionId?: string) =>
    run(
      () => closePoll(trip.id, poll.id, optionId),
      "We couldn't close the poll. Try again.",
    );

  const remind = async () => {
    let count = 0;
    const done = await run(async () => {
      try {
        count = await remindPollVoters(trip.id, poll.id);
      } catch (failure) {
        // Reminded within the hour: say so rather than fail.
        if (!(failure instanceof ApiError && failure.status === 409)) {
          throw failure;
        }
        count = -1;
      }
    }, "We couldn't send the reminder. Try again.");
    if (!done) return;
    setReminded(
      count < 0
        ? "Reminded in the last hour"
        : count
          ? `Reminded ${plural(count, "person", "people")}`
          : "Everyone has voted",
    );
  };

  return (
    <article className="rounded-xl border border-slate-200 p-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold text-slate-900">{poll.question}</h3>
        <div className="flex shrink-0 items-center gap-1">
          <Badge tone={isOpen ? "info" : "neutral"}>
            {isOpen ? "Open" : "Closed"}
          </Badge>
          {canDelete && (
            <DropdownMenu>
              <DropdownMenuTrigger className="-mr-2 flex size-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500">
                <EllipsisVertical className="size-4" />
                <span className="sr-only">Actions for {poll.question}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  className="text-red-600 data-highlighted:bg-red-50"
                  onSelect={() => setDeleting(true)}
                >
                  Delete poll
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this poll?"
        description={
          isOpen
            ? "Voting stops, the votes are lost, and its place on the itinerary is removed."
            : poll.winnerAdded
              ? "The votes are lost. The plan it added stays on the itinerary."
              : "The votes are lost."
        }
        confirmLabel="Delete poll"
        cancelLabel="Keep it"
        onConfirm={() => deletePoll(trip.id, poll.id)}
        errorMessage="We couldn't delete the poll. Try again."
      />
      <p className="mt-1 text-xs text-slate-500">
        {meta.filter(Boolean).join(" · ")}
      </p>
      <ul className="mt-3 flex flex-col gap-3">
        {poll.options.map((option) => {
          const leading = leaders.includes(option);
          const canPick = picking && pickable.includes(option);
          return (
            <li key={option.id} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span
                  className={cn("text-slate-900", leading && "font-semibold")}
                >
                  {option.label}
                </span>
                {canPick ? (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => void close(option.id)}
                    className="shrink-0 cursor-pointer rounded text-sm font-semibold text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Pick
                    <span className="sr-only"> {option.label}</span>
                  </button>
                ) : (
                  <span className="shrink-0 tabular-nums text-slate-500">
                    {plural(option.votes, "vote")}
                  </span>
                )}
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
      {isOpen && (
        <div className="mt-4 flex flex-col gap-2">
          {error && (
            <p role="alert" className="text-xs text-red-600">
              {error}
            </p>
          )}
          {picking && tied && <p className="text-xs text-slate-500">{tied}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {picking ? (
              <Button variant="outline" onClick={() => setPicking(false)}>
                Cancel
              </Button>
            ) : (
              <>
                {!poll.votingEnded && (
                  <Button
                    variant="outline"
                    disabled={!!reminded || pending}
                    onClick={() => void remind()}
                  >
                    {reminded ?? "Remind"}
                  </Button>
                )}
                {canAdd && (
                  <Button
                    variant="outline"
                    disabled={pending}
                    onClick={() => setAdding(true)}
                  >
                    Add an option
                  </Button>
                )}
                <Button
                  disabled={pending}
                  onClick={() => (tied ? setPicking(true) : void close())}
                >
                  {tied ? "Pick the winner" : "Close & add winner"}
                </Button>
              </>
            )}
          </div>
        </div>
      )}
      <PollOptionDialog
        trip={trip}
        poll={poll}
        open={adding}
        onOpenChange={setAdding}
      />
      {!isOpen && (
        <p className="mt-3 text-xs text-green-700">
          {poll.winnerAdded
            ? `${winner ? `${winner.label} won and was` : "The winner was"} added to the itinerary`
            : winner && `${winner.label} won`}
        </p>
      )}
    </article>
  );
};

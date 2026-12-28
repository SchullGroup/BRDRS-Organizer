import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { EllipsisVertical } from "lucide-react";
import { Empty, Notice } from "@/kit/kit";
import { toast } from "@/kit/toast";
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
import { SectionCard } from "@/components/ui/SectionCard";
import {
  dayLabel,
  daysUntil,
  firstName,
  formatMoney,
  formatWeekdayDate,
  plural,
  timeLabel,
} from "@/components/format";
import { tripDays } from "@/lib/itinerary";
import { MAX_OPTIONS } from "@/lib/schemas/itinerary";
import {
  bookingStats,
  isLockable,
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
import { isLate } from "./late";
import { useTripOutlet } from "./trip-outlet";

const STATUS_BADGE: Record<PlanStatus, { label: string; tone: BadgeTone }> = {
  locked: { label: "Locked", tone: "success" },
  held: { label: "Held", tone: "warning" },
  "in-poll": { label: "Being voted on", tone: "info" },
  "needs-approval": { label: "Needs a yes", tone: "danger" },
};

function priceLabel(trip: Trip, plan: Plan) {
  const { min, max } = planPrice(trip, plan);
  if (!max) return "Free";
  if (min === max) return `${formatMoney(min, trip.currency)} each`;
  return `${formatMoney(min, trip.currency)} to ${formatMoney(max, trip.currency)} each`;
}

function bookingLabel(trip: Trip, plan: Plan) {
  if (plan.status === "in-poll") {
    const poll = trip.polls.find((p) => p.id === plan.pollId);
    return poll?.closesOn
      ? `Voting closes ${formatWeekdayDate(poll.closesOn)}`
      : "The group is deciding";
  }
  if (plan.status === "needs-approval") {
    return `Over the ${formatMoney(trip.approvalThreshold ?? 0, trip.currency)} limit for bookings`;
  }
  // Booked through your solo itinerary, before it was imported.
  if (plan.bookedSpots && plan.status !== "locked") {
    return `You’ve booked ${plural(plan.bookedSpots, "place")} so far`;
  }
  if (plan.bookedElsewhere) {
    return plan.bookingRef
      ? `Booked elsewhere, ref ${plan.bookingRef}`
      : "Booked elsewhere";
  }
  return plan.bookingRef ? `Booking ref ${plan.bookingRef}` : "";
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
  const [params, setParams] = useSearchParams();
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
  const [adding, setAdding] = useState<"plan" | "poll" | null>(() =>
    params.get("new") === "poll" ? "poll" : null,
  );
  const [row, setRow] = useState<RowAction | null>(null);
  const [rowOpen, setRowOpen] = useState(false);
  const { removePlan } = useTrips();
  const bookings = bookingStats(trip);
  // Plans and polls are for trips still to come or under way.
  const phase = tripPhase(trip);
  const closed = phase === "past" || phase === "cancelled";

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

  const showPolls = !closed || trip.polls.length > 0;
  const start = (what: "plan" | "poll") => setAdding(what);

  return (
    <div className="k-page">
      <PageHeader
        title="Itinerary & polls"
        description="The plan everyone sees. Lock a booking once you know who’s in and who’s paid."
        actions={
          closed ? undefined : (
            <>
              <Button onClick={() => start("plan")}>Add a plan</Button>
              <Button variant="outline" onClick={() => start("poll")}>
                Start a poll
              </Button>
            </>
          )
        }
      />

      {closed && (
        <Notice
          title={
            phase === "past" ? "This trip is over" : "This trip was cancelled"
          }
        >
          The plan stays here to look back at. Nothing on it can change now.
        </Notice>
      )}

      {trip.itineraryImport && (
        <ImportBanner
          key={trip.itineraryImport.plans}
          trip={trip}
          imported={trip.itineraryImport}
        />
      )}

      <div
        className={cn(
          "grid items-start gap-5",
          showPolls && "xl:grid-cols-[minmax(0,1fr)_25rem]",
        )}
      >
        <div className="flex min-w-0 flex-col gap-5">
          {!query && days.length > 0 && (
            <DayStrip
              days={days}
              plans={trip.plans}
              value={day}
              onChange={setDay}
            />
          )}

          <SectionCard
            flush
            title={
              query
                ? `${plural(shown.length, "plan")} matching “${params.get("q")}”`
                : day
                  ? dayLabel(trip, day)
                  : "Plans"
            }
            action={
              bookings.total > 0 && (
                <span className="text-[15px] text-(--soft)">
                  {bookings.locked} of {bookings.total} locked in all
                </span>
              )
            }
          >
            {trip.plans.length === 0 ? (
              <Empty
                mood="travel"
                title="No plans yet"
                actions={
                  !closed && (
                    <>
                      <Button onClick={() => start("plan")}>Add a plan</Button>
                      <Button variant="outline" onClick={() => start("poll")}>
                        Start a poll
                      </Button>
                    </>
                  )
                }
              >
                Add something from BRDRS, something you booked elsewhere, or let
                the group vote on it.
              </Empty>
            ) : shown.length === 0 ? (
              <Empty
                title={query ? "No plans match" : "A free day, so far"}
                actions={
                  !query &&
                  !closed && (
                    <Button variant="outline" onClick={() => start("plan")}>
                      Add a plan
                    </Button>
                  )
                }
              >
                {query
                  ? "Try a different word, or clear the search."
                  : "Nothing is planned for this day yet."}
              </Empty>
            ) : (
              <ul className="o-list border-t border-(--line)">
                {shown.map((plan) => (
                  <PlanRow
                    key={plan.id}
                    trip={trip}
                    plan={plan}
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
                ))}
              </ul>
            )}
          </SectionCard>

          {!query && !closed && heldToday.length > 0 && (
            <HeldBanner
              trip={trip}
              held={heldToday}
              onReview={() => setLocking(heldToday.map((p) => p.id))}
            />
          )}
          {soloBooked.length > 0 && trip.soloBookings.forPeople > 0 && (
            <Notice
              title={`${soloBooked.length === 1 ? "1 booking was" : `${soloBooked.length} bookings were`} made for ${plural(trip.soloBookings.forPeople, "person", "people")} only`}
              actions={
                <Button
                  size="sm"
                  onClick={() => setLocking(soloBooked.map((p) => p.id))}
                >
                  Book everyone in
                </Button>
              }
            >
              Locking {soloBooked.length === 1 ? "it" : "them"} books places for
              everyone else who’s going.
            </Notice>
          )}
        </div>

        {showPolls && (
          <PollsPanel
            trip={trip}
            disabled={closed}
            onPoll={() => start("poll")}
          />
        )}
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
          description="It comes off the plan for everyone."
          confirmLabel="Remove it"
          cancelLabel="Keep it"
          onConfirm={async () => {
            await removePlan(trip.id, row.plan.id);
            toast("Plan removed");
          }}
          errorMessage="We couldn’t remove the plan. Try again."
        />
      )}
      <PollDialog
        trip={trip}
        open={adding === "poll"}
        onOpenChange={(open) => {
          setAdding(open ? "poll" : null);
          // The chat links here with ?new=poll; don't open it again.
          if (!open && params.has("new"))
            setParams(
              (current) => {
                current.delete("new");
                return current;
              },
              { replace: true },
            );
        }}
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

/** The trip's days, each with how much of it is planned. */
const DayStrip = ({
  days,
  plans,
  value,
  onChange,
}: {
  days: string[];
  plans: Plan[];
  value: string;
  onChange: (day: string) => void;
}) => (
  <div role="group" aria-label="Day" className="o-days">
    {days.map((date) => {
      const [weekday, number, month] = formatWeekdayDate(date).split(" ");
      const on = plans.filter((p) => p.date === date);
      const open = on.filter((p) => p.status !== "locked").length;
      return (
        <button
          key={date}
          type="button"
          aria-pressed={date === value}
          onClick={() => onChange(date)}
        >
          <span>{weekday}</span>
          <b>{number}</b>
          <span className="sr-only">{month}, </span>
          <small>
            {on.length === 0
              ? "Free"
              : open
                ? `${open} to sort`
                : plural(on.length, "plan")}
          </small>
        </button>
      );
    })}
  </div>
);

const PlanRow = ({
  trip,
  plan,
  showDate,
  onAction,
}: {
  trip: Trip;
  plan: Plan;
  showDate: boolean;
  /** Unset when the trip is over and its plans can't change. */
  onAction?: (action: RowAction) => void;
}) => {
  const going = tripStats(trip).going;
  const badge =
    plan.status === "held" && plan.needsSpots > 0
      ? ({ label: "Needs places", tone: "warning" } as const)
      : STATUS_BADGE[plan.status];
  const booking = bookingLabel(trip, plan);
  const menu = onAction && canChange(plan);

  return (
    <li className="relative grid gap-x-5 gap-y-1 px-5 py-5 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto] sm:px-6">
      <p className="font-semibold tabular-nums sm:pt-0.5">
        {plan.time ? timeLabel(plan.time) : "All day"}
        {showDate && (
          <small className="block text-[14px] font-normal text-(--soft)">
            {formatWeekdayDate(plan.date)}
          </small>
        )}
      </p>
      <div className={cn("min-w-0", menu && "max-sm:pr-0")}>
        <h3 className="text-[17.5px] leading-snug font-bold tracking-[-0.02em]">
          {planName(trip, plan)}
        </h3>
        <p className="mt-0.5 text-[15px] text-(--soft)">
          {[plan.category, plan.supplier].filter(Boolean).join(", ")}
        </p>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[15px]">
          <span className="font-semibold tabular-nums">
            {priceLabel(trip, plan)}
          </span>
          {/* Only some people: say who. */}
          {plan.going < going && (
            <span
              className="text-(--soft)"
              title={plan.attendees.map((a) => a.name).join(", ")}
            >
              {plan.attendees.length
                ? attendeeNames(plan)
                : `${plan.going} of ${going} going`}
            </span>
          )}
          {plan.eachPays && (
            <span className="text-(--soft)">Everyone pays their own</span>
          )}
        </p>
        {booking && <p className="mt-1 text-[14px] text-(--soft)">{booking}</p>}
        {plan.status === "needs-approval" && trip.myRole === "organizer" && (
          <ApproveButton trip={trip} plan={plan} />
        )}
      </div>
      <div className="flex items-start gap-1.5 max-sm:mt-2">
        <span className="sm:text-right">
          <Badge tone={badge.tone}>{badge.label}</Badge>
          {plan.autoLock && plan.status !== "locked" && (
            <small className="mt-1.5 block text-[14px] text-(--soft)">
              Locks by itself
            </small>
          )}
        </span>
        {onAction && (
          <span className="-mt-2 -mr-2 w-10.5 max-sm:absolute max-sm:top-5 max-sm:right-4 max-sm:mr-0">
            {menu && <PlanMenu plan={plan} onAction={onAction} />}
          </span>
        )}
      </div>
    </li>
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
    <DropdownMenuTrigger className="o-icon">
      <EllipsisVertical aria-hidden />
      <span className="sr-only">Actions for {plan.title}</span>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuItem onSelect={() => onAction({ action: "edit", plan })}>
        Change the plan
      </DropdownMenuItem>
      <DropdownMenuItem
        className="bad"
        onSelect={() => onAction({ action: "remove", plan })}
      >
        Remove the plan
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

/** The organizer signs off a plan a co-organizer added over the limit. */
const ApproveButton = ({ trip, plan }: { trip: Trip; plan: Plan }) => {
  const { approvePlan } = useTrips();
  const { pending, error, run } = useAction();
  return (
    <div className="mt-3">
      <Button
        size="sm"
        isLoading={pending}
        aria-label={`Approve ${plan.title}`}
        onClick={async () => {
          const done = await run(
            () => approvePlan(trip.id, plan.id),
            "We couldn’t approve it. Try again.",
          );
          if (done) toast(`${plan.title} approved`);
        }}
      >
        Approve it
      </Button>
      {error && (
        <p role="alert" className="o-err mt-2">
          {error}
        </p>
      )}
    </div>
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
  const undo = async () => {
    const done = await run(
      () => undoImport(trip.id),
      "We couldn’t undo the import. Try again.",
    );
    if (done) toast("Import undone");
  };

  return confirming ? (
    <Notice
      tone="warn"
      title={`Take ${plural(imported.plans, "imported plan")} off the trip?`}
      actions={
        <>
          <Button size="sm" isLoading={pending} onClick={() => void undo()}>
            Undo the import
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setConfirming(false)}
          >
            Keep them
          </Button>
        </>
      }
    >
      Any polls on them go too. Your solo itinerary stays as it is.
      {error && (
        <span role="alert" className="o-err mt-1 block">
          {error}
        </span>
      )}
    </Notice>
  ) : (
    <Notice
      tone="good"
      title={`${plural(imported.plans, "plan")} brought over${from}`}
      actions={
        <>
          {canUndo && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirming(true)}
            >
              Undo
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setHidden(true)}>
            Hide this
          </Button>
        </>
      }
    >
      Your solo itinerary hasn’t changed.
    </Notice>
  );
};

/** Plans that day still waiting to be booked for good. */
const HeldBanner = ({
  trip,
  held,
  onReview,
}: {
  trip: Trip;
  held: Plan[];
  onReview: () => void;
}) => {
  const overdue = trip.members.filter(
    (m) => m.rsvp !== "declined" && isLate(trip, m),
  );
  const rsvpOpen = !!trip.rsvpDeadline && daysUntil(trip.rsvpDeadline) >= 0;
  const waitingOn = [
    overdue.length === 1
      ? `${firstName(overdue[0].name)} pays`
      : overdue.length > 1
        ? "everyone’s paid"
        : null,
    rsvpOpen ? "RSVPs close" : null,
  ].filter(Boolean);
  const advice = waitingOn.length
    ? `Lock ${held.length === 1 ? "it" : "them"} once ${waitingOn.join(" and ")}.`
    : held.length === 1
      ? "It’s ready to lock."
      : "They’re ready to lock.";

  return (
    <Notice
      title={
        held.length === 1
          ? "1 plan this day isn’t locked yet"
          : `${held.length} plans this day aren’t locked yet`
      }
      actions={
        <Button size="sm" onClick={onReview}>
          Check and lock
        </Button>
      }
    >
      {advice}
    </Notice>
  );
};

const PollsPanel = ({
  trip,
  disabled,
  onPoll,
}: {
  trip: Trip;
  /** The trip is over or cancelled. */
  disabled: boolean;
  onPoll: () => void;
}) =>
  trip.polls.length ? (
    <section aria-labelledby="polls-title" className="grid grid-cols-1 gap-4">
      <h2 id="polls-title" className="k-h2">
        Polls
      </h2>
      {[...trip.polls]
        .sort(
          (a, b) => Number(b.status === "open") - Number(a.status === "open"),
        )
        .map((poll) => (
          <PollCard
            key={poll.id}
            trip={trip}
            poll={poll}
            canDelete={!disabled}
          />
        ))}
    </section>
  ) : (
    <SectionCard title="Can’t agree on something?">
      <p className="text-(--soft)">
        Start a poll and let the group vote on a restaurant, an activity or the
        dates.
      </p>
      <Button variant="outline" className="mt-5" onClick={onPoll}>
        Start a poll
      </Button>
    </SectionCard>
  );

/** Why the poll has no clear winner, or null when it has one. */
function noClearWinner(leaders: PollOption[]) {
  if (!leaders.length) return "Nobody has voted yet, so you pick the winner.";
  if (leaders.length > 1) return "It’s a tie, so you pick the winner.";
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

  const votesIn = `${poll.voted} of ${poll.voters} voted`;
  const meta = isOpen
    ? [
        poll.date && `For ${formatWeekdayDate(poll.date)}`,
        votesIn,
        poll.votingEnded
          ? "voting has ended"
          : poll.closesOn && `closes ${formatWeekdayDate(poll.closesOn)}`,
      ]
    : [
        `${poll.createdBy}’s poll`,
        poll.closedOn && `closed ${formatWeekdayDate(poll.closedOn)}`,
      ];

  const close = async (optionId?: string) => {
    const done = await run(
      () => closePoll(trip.id, poll.id, optionId),
      "We couldn’t close the poll. Try again.",
    );
    if (done)
      toast(poll.addsPlan ? "Poll closed, winner added" : "Poll closed");
  };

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
    }, "We couldn’t send the reminder. Try again.");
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
    <article className="k-card">
      <div className="flex items-start gap-3">
        <h3 className="min-w-0 flex-1 text-[19px] leading-tight font-bold tracking-[-0.025em] text-balance">
          {poll.question}
        </h3>
        {!isOpen && <Badge>Closed</Badge>}
        {canDelete && (
          <DropdownMenu>
            <DropdownMenuTrigger className="o-icon -mt-2 -mr-2.5">
              <EllipsisVertical aria-hidden />
              <span className="sr-only">Actions for {poll.question}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                className="bad"
                onSelect={() => setDeleting(true)}
              >
                Delete the poll
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this poll?"
        description={
          isOpen
            ? "Voting stops, the votes are lost, and its place on the plan goes."
            : poll.winnerAdded
              ? "The votes are lost. The plan it added stays."
              : "The votes are lost."
        }
        confirmLabel="Delete poll"
        cancelLabel="Keep it"
        onConfirm={async () => {
          await deletePoll(trip.id, poll.id);
          toast("Poll deleted");
        }}
        errorMessage="We couldn’t delete the poll. Try again."
      />
      <p className="mt-1.5 text-[15px] text-(--soft)">
        {meta.filter(Boolean).join(", ")}
      </p>
      <ul className="mt-5 flex flex-col gap-2">
        {poll.options.map((option) => {
          const leading = isOpen
            ? leaders.includes(option)
            : option.id === poll.winnerId;
          const canPick = picking && pickable.includes(option);
          return (
            <li
              key={option.id}
              className="o-vote"
              data-top={leading || undefined}
            >
              <i
                aria-hidden
                style={{
                  width: `${poll.voted ? (option.votes / poll.voted) * 100 : 0}%`,
                }}
              />
              <span className="min-w-0 flex-1">{option.label}</span>
              {canPick ? (
                <Button
                  size="sm"
                  className="-my-1.5"
                  disabled={pending}
                  onClick={() => void close(option.id)}
                >
                  Pick
                  <span className="sr-only"> {option.label}</span>
                </Button>
              ) : (
                <span className="shrink-0 tabular-nums">{option.votes}</span>
              )}
              <span className="sr-only">
                {option.votes === 1 ? "vote" : "votes"}
              </span>
            </li>
          );
        })}
      </ul>
      {isOpen && (
        <div className="mt-5 flex flex-col gap-3">
          {error && (
            <p role="alert" className="o-err">
              {error}
            </p>
          )}
          {picking && tied && <p className="o-hint">{tied}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {picking ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPicking(false)}
              >
                Not yet
              </Button>
            ) : (
              <>
                <Button
                  size="sm"
                  disabled={pending}
                  onClick={() => (tied ? setPicking(true) : void close())}
                >
                  {tied
                    ? "Pick the winner"
                    : poll.addsPlan
                      ? "Close and add the winner"
                      : "Close the poll"}
                </Button>
                {!poll.votingEnded && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!!reminded || pending}
                    onClick={() => void remind()}
                  >
                    {reminded ?? "Nudge voters"}
                  </Button>
                )}
                {canAdd && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() => setAdding(true)}
                  >
                    Add an option
                  </Button>
                )}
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
      {!isOpen && winner && (
        <p className="mt-4 text-[15px]">
          {poll.winnerAdded
            ? `${winner.label} won, and it’s on the plan.`
            : `${winner.label} won.`}
        </p>
      )}
    </article>
  );
};

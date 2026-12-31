import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Banknote,
  BedDouble,
  CalendarCheck,
  ChartNoAxesColumn,
  Check,
  FileText,
  MessageCircleWarning,
  PartyPopper,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Btn, Empty, Notice, RowLink, Timeline } from "@/kit/kit";
import { LIVE } from "@/config/env";
import {
  countdown,
  daysUntil,
  formatDateRange,
  formatDayLabel,
  formatMoney,
  formatShortDate,
  formatWeekdayDate,
  plain,
  plural,
} from "@/components/format";
import { Avatar } from "@/components/ui/Avatar";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { textLinkClass } from "@/components/ui/link-styles";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatGroup, type Stat } from "@/components/ui/StatGroup";
import { tripPath } from "@/config/navigation";
import { useCopy } from "@/hooks/useCopy";
import {
  activityText,
  bookingStats,
  installmentStates,
  isActiveTrip,
  tripActionItems,
  tripPhase,
  tripStats,
  type InstallmentState,
  type TripPhase,
} from "@/lib/trip-stats";
import { canDelete } from "@/lib/trip-status";
import { cn } from "@/lib/utils";
import { TripPhoto } from "@/pages/trips/TripPhoto";
import type { ActionItem, Trip } from "@/types/trip";
import { inviteUrl } from "./invite";
import { LockBookingsDialog } from "./LockBookingsDialog";
import { useTripOutlet } from "./trip-outlet";
import { DeleteTripButton } from "./TripEndActions";

function timing(trip: Trip, phase: TripPhase) {
  if (phase === "draft") return "Only you can see it until you publish it.";
  if (phase === "cancelled") return "This trip was cancelled.";
  if (phase === "past")
    return trip.settledAt
      ? "Over and settled."
      : "It’s over. Time to close it out.";
  if (phase === "ongoing" || !trip.startDate) return "It’s happening now.";
  const { big, small } = countdown(daysUntil(trip.startDate));
  return `${big} ${small}.`;
}

export const TripOverviewPage = () => {
  const trip = useTripOutlet();
  const [lockOpen, setLockOpen] = useState(false);
  const phase = tripPhase(trip);
  const bookings = bookingStats(trip);

  return (
    <div className="k-page">
      <header className="o-hero">
        <TripPhoto trip={trip} />
        <div className="words">
          <h1>{trip.name}</h1>
          <p>
            {[
              trip.destination,
              trip.startDate && formatDateRange(trip.startDate, trip.endDate),
            ]
              .filter(Boolean)
              .join(", ") || "No destination or dates yet"}
            . {timing(trip, phase)}
          </p>
        </div>
        <Actions
          trip={trip}
          phase={phase}
          canLock={bookings.held.length > 0}
          onLock={() => setLockOpen(true)}
        />
      </header>
      <LockBookingsDialog
        trip={trip}
        open={lockOpen}
        onOpenChange={setLockOpen}
        plans={bookings.held}
      />

      <StatGroup stats={numbers(trip, bookings)} />

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {phase === "cancelled" ? (
          <Notice title="This trip was cancelled">
            Everything on it stays here to look back at, but nothing can be
            changed.
          </Notice>
        ) : (
          <ToDo trip={trip} />
        )}
        <div className="grid grid-cols-1 gap-5">
          <WhosComing trip={trip} />
          {!(LIVE && (phase === "cancelled" || trip.settledAt)) && (
            <PaymentDates trip={trip} />
          )}
          <Lately trip={trip} />
        </div>
      </div>
    </div>
  );
};

/** What makes sense to do with the trip as it stands, the main thing first. */
const Actions = ({
  trip,
  phase,
  canLock,
  onLock,
}: {
  trip: Trip;
  phase: TripPhase;
  canLock: boolean;
  onLock: () => void;
}) => {
  const { copied, copy } = useCopy();
  const navigate = useNavigate();
  const copyLink = (
    <Button variant="outline" onClick={() => copy(inviteUrl(trip))}>
      {copied ? "Link copied" : "Copy invite link"}
    </Button>
  );
  return (
    <div className="k-acts">
      {phase === "draft" ? (
        <>
          <Button onClick={() => navigate(tripPath(trip.id, "edit"))}>
            Finish and publish
          </Button>
          {copyLink}
        </>
      ) : phase === "past" ? (
        <>
          <Btn to={tripPath(trip.id, "finished")}>
            {trip.settledAt ? "See the final accounts" : "Close it out"}
          </Btn>
          <Btn kind="soft" to={tripPath(trip.id, "copy")}>
            Copy this trip
          </Btn>
        </>
      ) : phase !== "cancelled" ? (
        <>
          {canLock && <Button onClick={onLock}>Lock bookings</Button>}
          {copyLink}
        </>
      ) : null}
      {canDelete(trip) && <DeleteTripButton trip={trip} variant="outline" />}
      <span role="status" className="sr-only">
        {copied ? "Invite link copied" : ""}
      </span>
    </div>
  );
};

function numbers(
  trip: Trip,
  bookings: ReturnType<typeof bookingStats>,
): Stat[] {
  const stats = tripStats(trip);
  const pending = bookings.total - bookings.locked;
  return [
    {
      label: "Going",
      value: `${stats.going} of ${stats.total}`,
      hint: stats.maybe ? `${stats.maybe} maybe` : undefined,
    },
    {
      label: "Paid in",
      value: formatMoney(stats.collected, trip.currency),
      hint: stats.target
        ? `${stats.collectedPercent}% of ${formatMoney(stats.target, trip.currency)}`
        : "No budget set",
    },
    {
      label: "Bookings locked",
      value: `${bookings.locked} of ${bookings.total}`,
      hint: pending > 0 ? `${pending} still open` : undefined,
      hintTone: "warning",
    },
    {
      label: "Late",
      value: formatMoney(stats.overdueAmount, trip.currency),
      hint: stats.overdueMembers
        ? `From ${plural(stats.overdueMembers, "person", "people")}`
        : "Nobody is late",
      hintTone: stats.overdueMembers ? "danger" : "muted",
    },
  ];
}

const ICONS: Record<string, LucideIcon> = {
  wallet: Wallet,
  rsvps: Users,
  payments: Banknote,
  documents: FileText,
  rooms: BedDouble,
  plans: CalendarCheck,
  requests: UserPlus,
  disputes: MessageCircleWarning,
};

/** `readiness-payments`, `poll-…`, `doc-reported-…` or `settle`. */
const iconFor = (item: ActionItem) =>
  item.id.startsWith("poll-")
    ? ChartNoAxesColumn
    : item.id === "settle"
      ? PartyPopper
      : (ICONS[item.id.replace("readiness-", "")] ?? FileText);

const TONES: Record<ActionItem["tone"], string> = {
  danger: "bg-(--bad-bg) text-(--bad)",
  warning: "bg-(--warn-bg) text-(--warn)",
  info: "bg-(--tint) text-(--ink)",
};

/** Everything waiting for the organiser, then what's already sorted. */
const ToDo = ({ trip }: { trip: Trip }) => {
  const items = tripActionItems(trip);
  const done = (trip.readiness?.items ?? []).filter((i) => i.state === "done");

  return (
    <SectionCard
      flush
      title={
        items.length
          ? `${plural(items.length, "thing")} to sort out`
          : "Nothing to sort out"
      }
    >
      {items.length ? (
        <ul>
          {items.map((item) => {
            const Icon = iconFor(item);
            const poll = trip.polls.find((p) => item.id === `poll-${p.id}`);
            return (
              <li key={item.id}>
                <RowLink
                  to={tripPath(
                    trip.id,
                    item.id === "settle" ? "finished" : item.to,
                  )}
                  icon={
                    <span
                      className={cn(
                        "grid size-11 shrink-0 place-items-center rounded-full",
                        TONES[item.tone],
                      )}
                    >
                      <Icon aria-hidden className="size-5" />
                    </span>
                  }
                  title={
                    item.id === "settle"
                      ? "The trip is over. Close it out"
                      : poll?.closesOn
                        ? `Voting closes ${formatWeekdayDate(poll.closesOn)}`
                        : item.title
                  }
                  note={plain(item.detail)}
                />
              </li>
            );
          })}
        </ul>
      ) : trip.readiness ? (
        <Empty mood="happy" title="You’re on top of it">
          {done.length
            ? "Everything on the list is sorted. We’ll tell you when something needs you."
            : "Things to do show up here once people start joining and paying."}
        </Empty>
      ) : (
        <p className="px-6 pb-6 text-(--soft)">
          We couldn’t load the checks. They’ll show when the trip next
          refreshes.
        </p>
      )}
      {done.length > 0 && (
        <ul className="flex flex-wrap gap-x-6 gap-y-2 border-t border-(--line) px-6 py-5 text-[15px] text-(--soft)">
          {done.map((item) => (
            <li key={item.id} className="flex items-center gap-2">
              <Check
                aria-label="Sorted"
                strokeWidth={2.8}
                className="size-4 text-(--good)"
              />
              {item.label}
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
};

/** Faces first: a trip is its people. */
const WhosComing = ({ trip }: { trip: Trip }) => {
  const going = trip.members.filter((m) => m.rsvp === "going");
  const { maybe, pending } = tripStats(trip);
  const shown = going.slice(0, going.length > 8 ? 7 : 8);
  return (
    <SectionCard
      title={tripPhase(trip) === "past" ? "Who went" : "Who’s coming"}
      action={
        <Link to={tripPath(trip.id, "members")} className={textLinkClass}>
          See everyone
        </Link>
      }
    >
      <div className="flex flex-wrap pl-2">
        {shown.map((m) => (
          <span
            key={m.id}
            title={m.name}
            className="-ml-2 rounded-full ring-3 ring-(--surface)"
          >
            <Avatar name={m.name} className="size-11.5" />
          </span>
        ))}
        {going.length > shown.length && (
          <span className="k-avatar -ml-2 size-11.5 bg-(--raise) text-[14px] text-(--text) ring-3 ring-(--surface)">
            +{going.length - shown.length}
          </span>
        )}
      </div>
      <p className="mt-4 text-[15px] text-(--soft)">
        {[
          `${going.length} ${tripPhase(trip) === "past" ? "went" : "going"}`,
          maybe && `${maybe} maybe`,
          pending && `${pending} still to answer`,
        ]
          .filter(Boolean)
          .join(", ")}
      </p>
    </SectionCard>
  );
};

const DUE_BADGE: Record<InstallmentState, { label: string; tone: BadgeTone }> =
  {
    collected: { label: "All in", tone: "success" },
    overdue: { label: "Some late", tone: "danger" },
    next: { label: "Next", tone: "info" },
    scheduled: { label: "Later", tone: "neutral" },
  };

const PaymentDates = ({ trip }: { trip: Trip }) => (
  <SectionCard
    title="Payment dates"
    action={
      isActiveTrip(trip) && (
        <Link to={tripPath(trip.id, "wallet")} className={textLinkClass}>
          Change
        </Link>
      )
    }
  >
    {trip.paymentSchedule.length ? (
      <>
        <ul className="o-list -my-1">
          {installmentStates(trip).map(({ installment, state }) => (
            <li
              key={installment.id}
              className="flex items-center justify-between gap-4 py-3"
            >
              <span className="min-w-0">
                <b className="block font-semibold tabular-nums">
                  {formatMoney(installment.amount, trip.currency)}
                </b>
                <small className="block text-[14px] text-(--soft)">
                  {installment.label}, by {formatShortDate(installment.dueDate)}
                </small>
              </span>
              <Badge tone={DUE_BADGE[state].tone}>
                {DUE_BADGE[state].label}
              </Badge>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[14px] text-(--soft)">
          {trip.wallet?.mode === "custom"
            ? "For the standard share. Anyone paying more or less pays in proportion."
            : "Each person pays this."}
        </p>
      </>
    ) : (
      <p className="text-[15px] text-(--soft)">
        No payment dates yet. Set how much and when in the group wallet.
      </p>
    )}
  </SectionCard>
);

const Lately = ({ trip }: { trip: Trip }) => (
  <SectionCard title="Lately">
    {trip.activity.length ? (
      <div className="-mb-5">
        <Timeline
          items={trip.activity.slice(0, 6).map((item) => ({
            title: activityText(item, trip.currency),
            note: <time dateTime={item.at}>{formatDayLabel(item.at)}</time>,
          }))}
        />
      </div>
    ) : (
      <p className="text-[15px] text-(--soft)">Nothing has happened yet.</p>
    )}
  </SectionCard>
);

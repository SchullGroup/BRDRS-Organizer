import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, X } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatGroup, type Stat } from "@/components/ui/StatGroup";
import { tripPath } from "@/config/navigation";
import { useCopy } from "@/hooks/useCopy";
import {
  daysUntil,
  formatAge,
  formatDateRange,
  formatMoney,
  formatMoneyShort,
  formatShortDate,
  plural,
} from "@/lib/format";
import {
  bookingStats,
  installmentStates,
  tripActionItems,
  tripPhase,
  tripStats,
  type InstallmentState,
} from "@/lib/trip-stats";
import { canDelete } from "@/lib/trip-status";
import { cn } from "@/lib/utils";
import type {
  ActionItem,
  Readiness as TripReadiness,
  ReadinessItem,
  Trip,
} from "@/types/trip";
import { inviteUrl } from "./invite";
import { LockBookingsDialog } from "./LockBookingsDialog";
import { useTripOutlet } from "./trip-outlet";
import { DeleteTripButton } from "./TripEndActions";

function timing(trip: Trip) {
  const phase = tripPhase(trip);
  if (phase === "draft") return "Draft";
  if (phase === "cancelled") return "Cancelled";
  if (phase === "past") return "Trip ended";
  if (phase === "ongoing") return "Happening now";
  const days = trip.startDate ? daysUntil(trip.startDate) : null;
  return days === null ? null : `${plural(days, "day")} to go`;
}

export const TripOverviewPage = () => {
  const trip = useTripOutlet();
  const stats = tripStats(trip);
  const { copied, copy } = useCopy();
  const [lockOpen, setLockOpen] = useState(false);
  const navigate = useNavigate();

  const description = [
    trip.destination,
    formatDateRange(trip.startDate, trip.endDate),
    timing(trip),
    trip.myRole === "organizer"
      ? "You're the organizer"
      : "You're a co-organizer",
  ]
    .filter(Boolean)
    .join(" · ");

  const bookings = bookingStats(trip);
  const pendingBookings = bookings.total - bookings.locked;
  const overview: Stat[] = [
    {
      label: "Going",
      value: `${stats.going} of ${stats.total}`,
      hint: stats.maybe ? `${stats.maybe} maybe` : undefined,
    },
    {
      label: "Collected",
      value: formatMoney(stats.collected, trip.currency),
      hint: stats.target
        ? `${stats.collectedPercent}% of ${formatMoneyShort(stats.target, trip.currency)}`
        : "No budget set",
    },
    {
      label: "Bookings locked",
      value: `${bookings.locked} of ${bookings.total}`,
      hint: pendingBookings > 0 ? `${pendingBookings} pending` : undefined,
      hintTone: "warning",
    },
    {
      label: "Overdue",
      value: formatMoney(stats.overdueAmount, trip.currency),
      hint: stats.overdueMembers
        ? plural(stats.overdueMembers, "member")
        : "Nobody",
      hintTone: stats.overdueMembers ? "danger" : "muted",
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={trip.name}
        description={description}
        actions={
          <>
            {canDelete(trip) && (
              <DeleteTripButton trip={trip} variant="outline" />
            )}
            {trip.status !== "cancelled" && (
              <Button variant="outline" onClick={() => copy(inviteUrl(trip))}>
                {copied ? "Link copied" : "Copy invite link"}
              </Button>
            )}
            {trip.status === "draft" ? (
              <Button onClick={() => navigate(tripPath(trip.id, "edit"))}>
                Finish and publish
              </Button>
            ) : trip.status === "cancelled" ? null : (
              <Button
                disabled={!bookings.held.length}
                title={
                  bookings.held.length ? undefined : "No held bookings to lock"
                }
                onClick={() => setLockOpen(true)}
              >
                Lock bookings
              </Button>
            )}
          </>
        }
      />
      <LockBookingsDialog
        trip={trip}
        open={lockOpen}
        onOpenChange={setLockOpen}
        plans={bookings.held}
      />
      <span role="status" className="sr-only">
        {copied ? "Invite link copied" : ""}
      </span>

      <StatGroup stats={overview} />

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          <Readiness trip={trip} readiness={trip.readiness} />
          <PaymentSchedule trip={trip} />
        </div>
        <div className="flex flex-col gap-5">
          <NeedsAction trip={trip} items={tripActionItems(trip)} />
          <RecentActivity trip={trip} />
        </div>
      </div>
    </div>
  );
};

const READINESS_ICON: Record<ReadinessItem["state"], ReactNode> = {
  done: (
    <span className="flex size-7 items-center justify-center rounded-full bg-green-50 text-green-600">
      <Check className="size-3.5" strokeWidth={2.5} />
      <span className="sr-only">Done</span>
    </span>
  ),
  attention: (
    <span className="flex size-7 items-center justify-center rounded-full bg-amber-50 text-xs font-bold text-amber-600">
      !<span className="sr-only">Needs attention</span>
    </span>
  ),
  blocked: (
    <span className="flex size-7 items-center justify-center rounded-full bg-red-50 text-red-500">
      <X className="size-3.5" strokeWidth={2.5} />
      <span className="sr-only">Not ready</span>
    </span>
  ),
};

/** The backend's checks of each area of the trip. */
const Readiness = ({
  trip,
  readiness,
}: {
  trip: Trip;
  readiness: TripReadiness | null;
}) => {
  const items = readiness?.items ?? [];
  const done = items.filter((item) => item.state === "done").length;
  return (
    <SectionCard
      title="Trip readiness"
      action={
        items.length > 0 && (
          <Badge tone={readiness?.ready ? "success" : "warning"}>
            {done} of {items.length} ready
          </Badge>
        )
      }
    >
      {items.length ? (
        <ul className="divide-y divide-slate-100">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-3 py-3">
              {READINESS_ICON[item.state]}
              <div className="min-w-0 flex-1">
                <p className="text-[15px] text-slate-900">{item.label}</p>
                <p className="text-xs text-slate-500">{item.detail}</p>
              </div>
              {item.state !== "done" && item.to !== null && (
                <Link
                  to={tripPath(trip.id, item.to)}
                  className="shrink-0 self-center text-sm font-semibold text-blue-600 hover:underline"
                >
                  Open<span className="sr-only">: {item.label}</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">
          {readiness
            ? "Checks appear here once people start joining and paying."
            : "We couldn't load the checks. They'll show when the trip next refreshes."}
        </p>
      )}
    </SectionCard>
  );
};

const INSTALLMENT_BADGE: Record<
  InstallmentState,
  { label: string; tone: BadgeTone }
> = {
  collected: { label: "Collected", tone: "success" },
  overdue: { label: "Overdue", tone: "danger" },
  next: { label: "Next", tone: "info" },
  scheduled: { label: "Scheduled", tone: "neutral" },
};

const PaymentSchedule = ({ trip }: { trip: Trip }) => (
  <SectionCard
    title="Payment schedule"
    action={
      <Link
        to={tripPath(trip.id, "wallet")}
        className="text-sm font-medium text-blue-600 hover:underline"
      >
        Edit
      </Link>
    }
  >
    {trip.paymentSchedule.length ? (
      <>
        <ul className="flex flex-col">
          {installmentStates(trip).map(({ installment, state }) => {
            const badge = INSTALLMENT_BADGE[state];
            return (
              <li
                key={installment.id}
                className="grid grid-cols-[auto_4rem_1fr_auto] items-center gap-x-3 gap-y-1 py-2.5 sm:grid-cols-[auto_4rem_1fr_auto_9rem]"
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-3.5 rounded-full",
                    state === "collected" && "bg-green-500",
                    state === "overdue" && "bg-red-500",
                    state === "next" && "border-2 border-blue-500",
                    state === "scheduled" && "border-2 border-slate-300",
                  )}
                />
                <span className="text-sm text-slate-500">
                  {formatShortDate(installment.dueDate)}
                </span>
                <span className="text-[15px] text-slate-900">
                  {installment.label}
                </span>
                <span className="text-right text-[15px] font-semibold tabular-nums text-slate-900">
                  {formatMoney(installment.amount, trip.currency)}
                </span>
                <span className="col-start-3 sm:col-start-auto sm:text-right">
                  <Badge tone={badge.tone}>{badge.label}</Badge>
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-slate-500">
          {trip.wallet?.mode === "custom"
            ? "For the standard share · scales to each person's own"
            : "Per person"}
        </p>
      </>
    ) : (
      <p className="text-sm text-slate-500">
        No payments scheduled yet. Set amounts and due dates in the group
        wallet.
      </p>
    )}
  </SectionCard>
);

const DOT_TONE: Record<ActionItem["tone"], string> = {
  warning: "bg-orange-500",
  danger: "bg-red-500",
  info: "bg-blue-500",
};

const NeedsAction = ({ trip, items }: { trip: Trip; items: ActionItem[] }) => (
  <SectionCard
    title="Needs your action"
    action={
      items.length > 0 && <Badge tone="danger">{items.length} open</Badge>
    }
  >
    {items.length ? (
      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex items-center gap-3 rounded-lg border border-slate-200 px-3.5 py-3"
          >
            <span
              aria-hidden
              className={cn(
                "size-2 shrink-0 rounded-full",
                DOT_TONE[item.tone],
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] text-slate-900">{item.title}</p>
              <p className="truncate text-xs text-slate-500">{item.detail}</p>
            </div>
            <Link
              to={tripPath(trip.id, item.to)}
              className="shrink-0 text-sm font-semibold text-blue-600 hover:underline"
            >
              Open<span className="sr-only">: {item.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    ) : (
      <p className="text-sm text-slate-500">You're all caught up.</p>
    )}
  </SectionCard>
);

const RecentActivity = ({ trip }: { trip: Trip }) => (
  <SectionCard title="Recent activity">
    {trip.activity.length ? (
      <ul className="flex flex-col gap-2.5">
        {trip.activity.slice(0, 6).map((item) => (
          <li key={item.id} className="flex items-baseline gap-3 text-sm">
            <span
              aria-hidden
              className="size-1.5 shrink-0 -translate-y-0.5 rounded-full bg-slate-400"
            />
            <p className="min-w-0 flex-1 text-slate-700">{item.text}</p>
            <time dateTime={item.at} className="shrink-0 text-slate-400">
              {formatAge(item.at)}
            </time>
          </li>
        ))}
      </ul>
    ) : (
      <p className="text-sm text-slate-500">Nothing yet.</p>
    )}
  </SectionCard>
);

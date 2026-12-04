import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  CircleCheck,
  CloudOff,
  PartyPopper,
  ReceiptText,
} from "lucide-react";
import { RadioOption } from "@/components/form/RadioOption";
import { PageHeader } from "@/components/PageHeader";
import { PageLoading, PageMessage } from "@/components/PageMessage";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { SectionCard } from "@/components/ui/SectionCard";
import { outlineLinkClass, textLinkClass } from "@/components/ui/link-styles";
import { tripPath } from "@/config/navigation";
import { useAction } from "@/hooks/useAction";
import {
  firstName,
  formatMoney,
  formatWeekdayDate,
  plural,
  shortName,
  toISODate,
} from "@/lib/format";
import { openPaybacks } from "@/lib/ledger";
import { canClose, canSettle, isClosed, openDebts } from "@/lib/settlement";
import { isLockable } from "@/lib/trip-stats";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/services/api/client";
import { useTrips } from "@/stores/trips-context";
import type { Debt, Settlement, Trip } from "@/types/trip";
import { useTripOutlet } from "../trip-outlet";
import { CloseTripDialog } from "./CloseTripDialog";
import { StatementDialog } from "./StatementDialog";

export const SettlementPage = () => {
  const trip = useTripOutlet();
  return canSettle(trip) ? (
    <SettlementLoader key={trip.id} trip={trip} />
  ) : (
    <SettlementLocked trip={trip} />
  );
};

/** Figures loaded on an earlier visit show right away and update in place. */
const SettlementLoader = ({ trip }: { trip: Trip }) => {
  const { loadSettlement } = useTrips();
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const tripId = trip.id;

  useEffect(() => {
    let current = true;
    loadSettlement(tripId).then(
      () => current && setError(null),
      (failure: unknown) => current && setError(failure),
    );
    return () => {
      current = false;
    };
  }, [tripId, loadSettlement, attempt]);

  if (trip.settlement) {
    // The backend's day can end a little after it does here.
    return trip.settlement.ready ? (
      <SettlementView trip={trip} settlement={trip.settlement} />
    ) : (
      <SettlementLocked trip={trip} />
    );
  }
  if (error) {
    return (
      <PageMessage
        icon={CloudOff}
        title="We couldn't load the settlement"
        text={errorMessage(error, "Something went wrong on our side.")}
        action={
          <Button
            variant="outline"
            onClick={() => {
              setError(null);
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
        }
      />
    );
  }
  return <PageLoading label="Loading the settlement…" />;
};

/** The day the trip was closed, from its ISO timestamp. */
const closedDay = (trip: Trip) =>
  formatWeekdayDate(toISODate(new Date(trip.settledAt!)));

interface SettlementProps {
  trip: Trip;
  settlement: Settlement;
}

const SettlementView = ({ trip, settlement }: SettlementProps) => {
  const [statementOpen, setStatementOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const closed = isClosed(trip);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Final settlement"
        description={
          closed
            ? `Closed ${closedDay(trip)}`
            : `Trip ended ${formatWeekdayDate(trip.endDate!)} · close it out and tell everyone it's settled`
        }
        actions={
          <>
            <Button variant="outline" onClick={() => setStatementOpen(true)}>
              {closed ? "View statement" : "Preview statement"}
            </Button>
            {!closed && (
              <Button
                disabled={!canClose(trip) || trip.walletFrozen}
                title={
                  trip.walletFrozen
                    ? "The group wallet is frozen"
                    : canClose(trip)
                      ? undefined
                      : "Only the organizer can close the trip"
                }
                onClick={() => setCloseOpen(true)}
              >
                Close trip & send
              </Button>
            )}
          </>
        }
      />

      {trip.walletFrozen && !closed && (
        <p className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
          The group wallet is frozen while BRDRS support reviews it. You can
          close the trip once they're done.
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21.25rem]">
        <div className="flex min-w-0 flex-col gap-5">
          {closed ? (
            <ClosedNotice trip={trip} />
          ) : (
            <BeforeYouClose trip={trip} settlement={settlement} />
          )}
          <WhoOwesWhom trip={trip} settlement={settlement} />
        </div>
        <div className="flex flex-col gap-5">
          <LeftoverCard trip={trip} settlement={settlement} />
          <TripTotals trip={trip} settlement={settlement} />
        </div>
      </div>

      <StatementDialog
        trip={trip}
        settlement={settlement}
        open={statementOpen}
        onOpenChange={setStatementOpen}
      />
      <CloseTripDialog
        trip={trip}
        settlement={settlement}
        open={closeOpen && !closed}
        onOpenChange={setCloseOpen}
      />
    </div>
  );
};

/* ---------- Before you close ---------- */

interface Check {
  id: string;
  done: boolean;
  title: string;
  detail: string;
  action?: ReactNode;
}

function bookingsCheck({ trip, settlement }: SettlementProps): Check {
  const held = trip.plans.filter(isLockable).length;
  if (held) {
    return {
      id: "bookings",
      done: false,
      title: `${plural(held, "booking")} still on hold`,
      detail: "Lock them or take them off the itinerary before you close",
      action: (
        <Link to={tripPath(trip.id, "itinerary")} className={textLinkClass}>
          Review
        </Link>
      ),
    };
  }
  const { count, spent } = settlement.bookings;
  return {
    id: "bookings",
    done: true,
    title: count ? "All bookings paid" : "No bookings to pay",
    detail: count
      ? `${plural(count, "booking")} · ${formatMoney(spent, trip.currency)} from the wallet`
      : "Nothing was booked from the wallet",
  };
}

function splitsCheck(trip: Trip, nudge: ReactNode): Check {
  const paybacks = openPaybacks(trip);
  const first = paybacks[0];
  if (!first) {
    return {
      id: "splits",
      done: true,
      title: "All splits paid back",
      detail: "Nobody owes anyone for a split",
    };
  }
  const name = (id: string | undefined) =>
    firstName(trip.members.find((m) => m.id === id)?.name ?? "someone");
  const line = [
    `${name(first.fromId)} owes ${name(first.toId)} ${formatMoney(first.amount, trip.currency)}`,
    first.split.title,
    paybacks.length > 1 ? `and ${paybacks.length - 1} more` : null,
  ];
  return {
    id: "splits",
    done: false,
    title: `${plural(new Set(paybacks.map((p) => p.split.id)).size, "split")} still open`,
    detail: line.filter(Boolean).join(" · "),
    action: (
      <div className="flex items-center gap-3">
        <Link
          to={`${tripPath(trip.id, "splits")}?split=${first.split.id}`}
          className={textLinkClass}
        >
          Review
        </Link>
        {nudge}
      </div>
    ),
  };
}

function receiptsCheck({ settlement }: SettlementProps): Check {
  const { attached, total } = settlement.receipts;
  const missing = total - attached;
  return missing
    ? {
        id: "receipts",
        done: false,
        title: `${plural(missing, "wallet payment")} without a receipt`,
        detail: `${attached} of ${total} have one`,
      }
    : {
        id: "receipts",
        done: true,
        title: "Receipts collected",
        detail: total
          ? `${plural(total, "wallet payment")}, all with a receipt`
          : "No wallet payments to cover",
      };
}

const BeforeYouClose = ({ trip, settlement }: SettlementProps) => {
  const { nudge } = useTrips();
  const { pending, error, run } = useAction();
  const [nudged, setNudged] = useState(false);
  const owing = new Set(openPaybacks(trip).map((p) => p.fromId));
  const people = trip.members.filter((m) => owing.has(m.id) && !m.isYou);

  const nudgeAll = async () => {
    const done = await run(
      () => nudge(trip, people),
      "We couldn't nudge everyone. Try again.",
    );
    if (done) setNudged(true);
  };

  const checks = [
    bookingsCheck({ trip, settlement }),
    splitsCheck(
      trip,
      people.length > 0 && trip.ledger.allowNudges && (
        <Button
          variant="outline"
          size="sm"
          disabled={nudged}
          isLoading={pending}
          onClick={() => void nudgeAll()}
        >
          {nudged ? "Nudged" : people.length > 1 ? "Nudge all" : "Nudge"}
        </Button>
      ),
    ),
    receiptsCheck({ trip, settlement }),
  ];
  const open = checks.filter((c) => !c.done).length;
  return (
    <SectionCard
      title="Before you close"
      action={
        <Badge tone={open ? "warning" : "success"}>
          {open ? plural(open, "open item") : "Ready to close"}
        </Badge>
      }
    >
      <FormAlert message={error} />
      <ul className="divide-y divide-slate-200">
        {checks.map((check) => (
          <li
            key={check.id}
            className="flex items-center gap-3 py-3 first:pt-1 last:pb-1"
          >
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full",
                check.done
                  ? "bg-green-50 text-green-600"
                  : "bg-amber-50 text-amber-600",
              )}
            >
              {check.done ? (
                <Check aria-hidden className="size-4" />
              ) : (
                <span aria-hidden className="text-sm font-bold">
                  !
                </span>
              )}
              <span className="sr-only">
                {check.done ? "Done:" : "Needs attention:"}
              </span>
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] text-slate-900">{check.title}</p>
              <p className="text-xs text-slate-500">{check.detail}</p>
            </div>
            {check.action && <div className="shrink-0">{check.action}</div>}
          </li>
        ))}
      </ul>
    </SectionCard>
  );
};

const ClosedNotice = ({ trip }: { trip: Trip }) => {
  const open = openPaybacks(trip).length;
  return (
    <section className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50/60 p-4 sm:p-5">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-green-100 text-green-700">
        <PartyPopper aria-hidden className="size-4.5" />
      </span>
      <div className="min-w-0">
        <h2 className="font-semibold text-slate-900">
          Trip closed on {closedDay(trip)}
        </h2>
        <p className="mt-0.5 text-sm text-slate-600">
          Everyone with a BRDRS account was told it's settled.
          {open
            ? ` ${plural(open, "split payback")} ${open === 1 ? "is" : "are"} still open.`
            : " All splits are paid back."}
        </p>
      </div>
    </section>
  );
};

/* ---------- Who owes whom ---------- */

interface Row {
  key: string;
  from: string;
  to: string;
  amount: string;
  forText: string;
  status: { label: string; tone: BadgeTone };
}

const DEBT_REASON: Record<Debt["reason"], string> = {
  splits: "Splits between them",
  share: "Rest of their wallet share",
};

function owesRows({ trip, settlement }: SettlementProps): Row[] {
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const rows = openDebts(settlement).map((debt, i): Row => ({
    key: `debt-${debt.fromId}-${debt.toId ?? "wallet"}-${i}`,
    from: shortName(debt.from),
    to: shortName(debt.to),
    amount: money(debt.amount),
    forText: DEBT_REASON[debt.reason],
    status: { label: "Open", tone: "warning" },
  }));
  const { amount, recipients, choice } = settlement.leftover;
  if (choice === "keep") {
    rows.push({
      key: "leftover",
      from: "Wallet",
      to: "Next trip",
      amount: money(amount),
      forText: "Kept for the next trip",
      status: { label: "Kept", tone: "success" },
    });
  } else if (choice === "refund" && trip.walletRefunded > 0) {
    rows.push({
      key: "leftover",
      from: "Wallet",
      to: "Everyone who paid in",
      amount: money(trip.walletRefunded),
      forText: "Leftover refund",
      status: { label: "Refunded", tone: "success" },
    });
  } else if (!choice && amount > 0 && recipients > 0) {
    rows.push({
      key: "leftover",
      from: "Wallet",
      to: "Everyone who paid in",
      amount: money(amount),
      forText: `Leftover refund to ${plural(recipients, "person", "people")}, in proportion to what each paid in`,
      status: { label: "Refund", tone: "info" },
    });
  }
  return rows;
}

const headCell =
  "whitespace-nowrap px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500";

const WhoOwesWhom = ({ trip, settlement }: SettlementProps) => {
  const rows = owesRows({ trip, settlement });
  const { attached } = settlement.receipts;
  return (
    <section
      aria-labelledby="owes-title"
      className="overflow-hidden rounded-xl border border-slate-200"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3.5">
        <h2 id="owes-title" className="font-semibold text-slate-900">
          Who owes whom
        </h2>
        <p className="text-sm text-slate-500">
          Splits between the same two people are netted
        </p>
      </div>
      {rows.length ? (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-160 border-t border-slate-200">
            <thead className="bg-slate-50">
              <tr className="border-b border-slate-200">
                <th scope="col" className={headCell}>
                  Payment
                </th>
                <th scope="col" className={headCell}>
                  Amount
                </th>
                <th scope="col" className={headCell}>
                  For
                </th>
                <th scope="col" className={headCell}>
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((row) => (
                <tr key={row.key}>
                  <td className="whitespace-nowrap px-4 py-3.5 text-[15px] text-slate-900">
                    {row.from}
                    <ArrowRight
                      aria-hidden
                      className="mx-2 inline size-3.5 text-slate-400"
                    />
                    <span className="sr-only"> pays </span>
                    {row.to}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-[15px] font-semibold tabular-nums text-slate-900">
                    {row.amount}
                  </td>
                  <td className="px-4 py-3.5 text-sm text-slate-700">
                    {row.forText}
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge tone={row.status.tone}>{row.status.label}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="border-t border-slate-200 px-4 py-10 text-center text-sm text-slate-500">
          Everyone's square. No payments needed.
        </p>
      )}
      {attached > 0 && (
        <p className="flex items-center gap-2.5 border-t border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          <ReceiptText aria-hidden className="size-4 shrink-0 text-slate-400" />
          {plural(attached, "receipt")} on file for wallet payments
        </p>
      )}
    </section>
  );
};

/* ---------- Leftover and totals ---------- */

const LeftoverCard = ({ trip, settlement }: SettlementProps) => {
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const { amount, recipients, choice, refundPreview } = settlement.leftover;

  if (choice === "keep") {
    return (
      <SectionCard title={`Kept in wallet · ${money(amount)}`}>
        <p className="text-sm text-slate-500">
          The leftover was kept for the next trip.
        </p>
      </SectionCard>
    );
  }

  if (choice === "refund") {
    return (
      <SectionCard title={`Leftover refunded · ${money(trip.walletRefunded)}`}>
        <p className="text-sm text-slate-500">
          {trip.walletRefunded > 0
            ? "Sent to the BRDRS Wallets of people who paid in, in proportion to what each paid."
            : "There was nothing to refund."}
        </p>
        <RefundList trip={trip} refunds={settlement.refunds} />
        {/* A few cents can be left over from dividing it up. */}
        {amount >= 1 && (
          <p className="mt-3 rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
            {money(amount)} is still in the wallet because it couldn't be
            refunded. Contact BRDRS support to get it to the right people.
          </p>
        )}
      </SectionCard>
    );
  }

  if (amount <= 0 || recipients === 0) {
    return (
      <SectionCard title={`Leftover in wallet · ${money(Math.max(0, amount))}`}>
        <p className="text-sm text-slate-500">There's nothing to refund.</p>
      </SectionCard>
    );
  }

  return (
    <SectionCard title={`Leftover in wallet · ${money(amount)}`}>
      <fieldset className="flex flex-col gap-3.5">
        <legend className="sr-only">What happens to the leftover</legend>
        <RadioOption
          name="leftover"
          value="refund"
          checked
          onChange={() => {}}
          label="Refund in proportion to what each paid in"
          description={`To the BRDRS ${recipients === 1 ? "Wallet" : "Wallets"} of ${plural(recipients, "person", "people")} who paid in`}
        />
        {/* The backend can close this way, but nothing can use the money
            afterwards, so it would be stuck. */}
        <RadioOption
          name="leftover"
          value="keep"
          checked={false}
          disabled
          onChange={() => {}}
          label="Keep for the next trip"
          description="Coming soon: stays in a squad wallet you can reuse"
        />
      </fieldset>
      <RefundList trip={trip} refunds={refundPreview} />
    </SectionCard>
  );
};

/** Who gets what back, largest first. */
const RefundList = ({
  trip,
  refunds,
}: {
  trip: Trip;
  refunds: Settlement["refunds"];
}) => {
  const shown = refunds
    .filter((refund) => refund.amount > 0)
    .toSorted((a, b) => b.amount - a.amount);
  if (!shown.length) return null;
  return (
    <ul className="mt-4 flex flex-col gap-2 border-t border-slate-200 pt-3.5 text-sm">
      {shown.map((refund, i) => (
        <li
          key={refund.memberId ?? `refund-${i}`}
          className="flex justify-between gap-3"
        >
          <span className="truncate text-slate-600">
            {refund.name ? shortName(refund.name) : "Someone who left"}
          </span>
          <span className="tabular-nums text-slate-900">
            {formatMoney(refund.amount, trip.currency)}
          </span>
        </li>
      ))}
    </ul>
  );
};

const TripTotals = ({ trip, settlement }: SettlementProps) => {
  const { spent, perPerson, abroad } = settlement.totals;
  const rows = [
    { label: "Spent from wallet", value: formatMoney(spent, trip.currency) },
    {
      label: "Average per person",
      value: formatMoney(perPerson, trip.currency),
    },
    {
      label: "Paid in from abroad",
      value: abroad.length ? abroad.join(", ") : "None",
    },
    {
      label: "Splits paid back by",
      value: trip.ledger.instantSettle ? "BRDRS Wallet" : "Marked by hand",
    },
  ];
  return (
    <SectionCard title="Trip totals">
      <dl className="flex flex-col gap-2.5 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-3">
            <dt className="text-slate-500">{row.label}</dt>
            <dd className="text-right tabular-nums text-slate-900">
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      {trip.trustedContacts && !isClosed(trip) && (
        <p className="mt-4 text-xs text-slate-500">
          Closing ends trusted-contact safety for this trip.
        </p>
      )}
    </SectionCard>
  );
};

/* ---------- Before the trip ends ---------- */

const CLOSE_STEPS = [
  {
    title: "Final balances are worked out",
    text: "Every contribution, booking and split",
  },
  {
    title: "Leftover money is refunded",
    text: "To the BRDRS Wallets of people who paid in, in proportion to what each paid",
  },
  {
    title: "Everyone is told it's settled",
    text: "With a notification in the BRDRS app",
  },
  {
    title: "Trip safety contacts end",
    text: "Members stop being each other's trusted contacts",
  },
];

const SettlementLocked = ({ trip }: { trip: Trip }) => (
  <div className="flex flex-col gap-6">
    <PageHeader
      title="Final settlement"
      description="Close the trip and see who owes whom"
      actions={
        <Button disabled title="Opens once the trip has ended">
          Close trip & send
        </Button>
      }
    />
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_23.75rem]">
      <section className="flex flex-col items-center rounded-xl border border-slate-200 px-6 py-16 text-center sm:py-28">
        <span className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <CircleCheck className="size-5" />
        </span>
        <h2 className="mt-4 font-semibold text-slate-900">
          Settlement opens after the trip
        </h2>
        <p className="mt-2 max-w-sm text-sm text-pretty text-slate-500">
          {trip.endDate
            ? `When the trip ends on ${formatWeekdayDate(trip.endDate)} you can close it out here. Until then, keep an eye on balances in Splits & ledger.`
            : "Once the trip has dates and has ended, you can close it out here. Until then, keep an eye on balances in Splits & ledger."}
        </p>
        <Link
          to={tripPath(trip.id, "splits")}
          className={cn(outlineLinkClass, "mt-5")}
        >
          View ledger
        </Link>
      </section>

      <SectionCard title="What happens when you close">
        <ol className="divide-y divide-slate-200">
          {CLOSE_STEPS.map((step) => (
            <li
              key={step.title}
              className="flex gap-3 py-3 first:pt-1 last:pb-1"
            >
              <span
                aria-hidden
                className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-slate-100"
              >
                <span className="size-1.5 rounded-full bg-slate-400" />
              </span>
              <div className="min-w-0">
                <p className="text-[15px] text-slate-900">{step.title}</p>
                <p className="text-xs text-slate-500">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </SectionCard>
    </div>
  </div>
);

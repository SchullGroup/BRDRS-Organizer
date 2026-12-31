import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { LIVE } from "@/config/env";
import { PageHeader } from "@/components/PageHeader";
import { PageLoading, PageMessage } from "@/components/PageMessage";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { SectionCard } from "@/components/ui/SectionCard";
import {
  outlineLinkClass,
  primaryLinkClass,
} from "@/components/ui/link-styles";
import { tripPath } from "@/config/navigation";
import { useAction } from "@/hooks/useAction";
import {
  firstName,
  formatMoney,
  formatWeekdayDate,
  plural,
  shortName,
  toISODate,
} from "@/components/format";
import { openPaybacks } from "@/lib/ledger";
import { canClose, canSettle, isClosed, openDebts } from "@/lib/settlement";
import { isLockable, seesMoney } from "@/lib/trip-stats";
import { MoneyOff } from "@/features/groups/Gate";
import { Empty, Lines, Notice, Timeline } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/services/api/client";
import { useTrips } from "@/stores/trips-context";
import type { Debt, Settlement, Trip } from "@/types/trip";
import { useTripOutlet } from "../trip-outlet";
import { CloseTripDialog } from "./CloseTripDialog";
import { StatementDialog } from "./StatementDialog";

export const SettlementPage = () => {
  const trip = useTripOutlet();
  if (!seesMoney(trip))
    return (
      <div className="k-page">
        <PageHeader
          title="Settle up"
          description="Close the trip and give back anything that’s left."
        />
        <MoneyOff
          boss={trip.members.find((m) => m.role === "organizer")?.name}
          to={tripPath(trip.id, "messages")}
        />
      </div>
    );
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
        mood="oops"
        title="We couldn’t work out the final accounts"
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
  return <PageLoading label="Adding it all up" />;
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
    <div className="k-page">
      <PageHeader
        title="Settle up"
        description={
          closed
            ? `You closed this trip on ${closedDay(trip)}.`
            : `The trip ended on ${formatWeekdayDate(trip.endDate!)}. Check these, then close it.`
        }
        actions={
          <>
            {!closed && canClose(trip) && !trip.walletFrozen && (
              <Button onClick={() => setCloseOpen(true)}>Close the trip</Button>
            )}
            <Button variant="outline" onClick={() => setStatementOpen(true)}>
              See the statement
            </Button>
          </>
        }
      />

      {!closed && trip.walletFrozen ? (
        <Notice tone="warn" title="The group wallet is frozen">
          BRDRS support is looking at it. You can close the trip once they’re
          done.
        </Notice>
      ) : (
        !closed &&
        !canClose(trip) && (
          <Notice title="Only the organiser can close the trip">
            You can check everything here and get it ready for them.
          </Notice>
        )
      )}

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="grid min-w-0 gap-5">
          {closed ? (
            <ClosedNotice trip={trip} />
          ) : (
            <BeforeYouClose trip={trip} settlement={settlement} />
          )}
          <WhoOwesWhom trip={trip} settlement={settlement} />
        </div>
        <div className="grid grid-cols-1 gap-5">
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

const smallLink = cn(outlineLinkClass, "sm");
const smallPrimary = cn(primaryLinkClass, "sm");

interface Item {
  id: string;
  done: boolean;
  title: string;
  detail: string;
  action?: ReactNode;
}

function bookingsCheck({ trip, settlement }: SettlementProps): Item {
  const held = trip.plans.filter(isLockable).length;
  if (held) {
    return {
      id: "bookings",
      done: false,
      title: `${plural(held, "booking")} still on hold`,
      detail: "Pay for them or take them off the itinerary",
      action: (
        <Link to={tripPath(trip.id, "itinerary")} className={smallLink}>
          See them
        </Link>
      ),
    };
  }
  const { count, spent } = settlement.bookings;
  return {
    id: "bookings",
    done: true,
    title: count ? "Every booking is paid for" : "No bookings to pay for",
    detail: count
      ? `${plural(count, "booking")}, ${formatMoney(spent, trip.currency)} from the wallet`
      : "Nothing was booked from the wallet",
  };
}

function splitsCheck(trip: Trip, nudge: ReactNode): Item {
  const paybacks = openPaybacks(trip);
  const first = paybacks[0];
  if (!first) {
    return {
      id: "splits",
      done: true,
      title: "Every split is paid back",
      detail: "Nobody owes anybody",
    };
  }
  const name = (id: string | undefined) =>
    firstName(trip.members.find((m) => m.id === id)?.name ?? "someone");
  const more = paybacks.length - 1;
  return {
    id: "splits",
    done: false,
    title: `${plural(new Set(paybacks.map((p) => p.split.id)).size, "split")} not paid back yet`,
    detail: `${name(first.fromId)} owes ${name(first.toId)} ${formatMoney(first.amount, trip.currency)} for ${first.split.title}${more ? `, and ${more} more like it` : ""}`,
    action: (
      <div className="flex items-center gap-2">
        {nudge}
        <Link
          to={`${tripPath(trip.id, "splits")}?split=${first.split.id}`}
          className={smallLink}
        >
          See it
        </Link>
      </div>
    ),
  };
}

function receiptsCheck({ settlement }: SettlementProps): Item {
  const { attached, total } = settlement.receipts;
  const missing = total - attached;
  return missing
    ? {
        id: "receipts",
        done: false,
        title: `${plural(missing, "wallet payment")} without a receipt`,
        detail:
          LIVE && attached < 2
            ? attached
              ? "The other one has a receipt"
              : "You can still close the trip without them"
            : `The other ${attached} have one`,
      }
    : {
        id: "receipts",
        done: true,
        title: "Every receipt is in",
        detail: total
          ? `${plural(total, "wallet payment")}, all with one`
          : "Nothing was paid from the wallet",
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
      "We couldn’t nudge everyone. Try again.",
    );
    if (!done) return;
    setNudged(true);
    toast(people.length > 1 ? "We’ve nudged them all" : "Nudge sent");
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
          {nudged ? "Nudged" : people.length > 1 ? "Nudge them" : "Nudge"}
        </Button>
      ),
    ),
    receiptsCheck({ trip, settlement }),
  ];
  const open = checks.filter((c) => !c.done).length;
  return (
    <SectionCard
      flush
      title="Before you close"
      action={
        <Badge tone={open ? "warning" : "success"}>
          {open ? `${open} to sort out` : "Ready to close"}
        </Badge>
      }
    >
      {error && (
        <div className="px-6 pb-4">
          <FormAlert message={error} />
        </div>
      )}
      <ul className="o-list border-t border-(--line)">
        {checks.map((check) => (
          <li
            key={check.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-3 px-6 py-4.5"
          >
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-full",
                check.done
                  ? "bg-(--good-bg) text-(--good)"
                  : "bg-(--warn-bg) text-(--warn)",
              )}
            >
              {check.done ? (
                <Check aria-hidden className="size-4.5" strokeWidth={2.5} />
              ) : (
                <span aria-hidden className="size-2 rounded-full bg-current" />
              )}
              <span className="sr-only">
                {check.done ? "Done:" : "Needs sorting out:"}
              </span>
            </span>
            <div className="min-w-0 flex-1 basis-48">
              <p className="font-semibold">{check.title}</p>
              <p className="text-[15px] text-(--soft)">{check.detail}</p>
            </div>
            {check.action && (
              <div className="shrink-0 max-sm:pl-13">{check.action}</div>
            )}
          </li>
        ))}
      </ul>
    </SectionCard>
  );
};

const ClosedNotice = ({ trip }: { trip: Trip }) => {
  const open = openPaybacks(trip).length;
  return (
    <Notice
      tone="good"
      title="This trip is closed"
      actions={
        <>
          <Link to={`/trips/${trip.id}/finished`} className={smallPrimary}>
            See how it went
          </Link>
          <Link to={`/trips/${trip.id}/copy`} className={smallLink}>
            Copy this trip
          </Link>
        </>
      }
    >
      Everyone with a BRDRS account has been told it’s settled.
      {open
        ? ` ${plural(open, "split")} still ${open === 1 ? "needs" : "need"} paying back, and people can still do that.`
        : " All the splits are paid back."}
    </Notice>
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
  share: "The rest of their share",
};

function owesRows({ trip, settlement }: SettlementProps): Row[] {
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const rows = openDebts(settlement).map((debt, i): Row => ({
    key: `debt-${debt.fromId}-${debt.toId ?? "wallet"}-${i}`,
    from: shortName(debt.from),
    to: debt.toId ? shortName(debt.to) : "Group wallet",
    amount: money(debt.amount),
    forText: DEBT_REASON[debt.reason],
    status: { label: "Not paid yet", tone: "warning" },
  }));
  const { amount, recipients, choice } = settlement.leftover;
  if (choice === "keep") {
    rows.push({
      key: "leftover",
      from: "Group wallet",
      to: "Your next trip",
      amount: money(amount),
      forText: "Kept for the next trip",
      status: { label: "Kept", tone: "success" },
    });
  } else if (choice === "refund" && trip.walletRefunded > 0) {
    rows.push({
      key: "leftover",
      from: "Group wallet",
      to: "Everyone who paid in",
      amount: money(trip.walletRefunded),
      forText: "What was left over",
      status: { label: "Refunded", tone: "success" },
    });
  } else if (!choice && amount > 0 && recipients > 0) {
    rows.push({
      key: "leftover",
      from: "Group wallet",
      to: plural(recipients, "person", "people"),
      amount: money(amount),
      forText: "What was left over",
      status: { label: "When you close", tone: "info" },
    });
  }
  return rows;
}

const WhoOwesWhom = ({ trip, settlement }: SettlementProps) => {
  const rows = owesRows({ trip, settlement });
  return (
    <SectionCard
      flush
      title="Who owes who"
      note="When two people owe each other, we take one off the other."
    >
      {rows.length ? (
        <div className="k-scroll border-t border-(--line)">
          <table className="k-table stack">
            <thead>
              <tr>
                <th scope="col">Who pays who</th>
                <th scope="col">For</th>
                <th scope="col">Status</th>
                <th scope="col" className="end">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <td>
                    <b>{row.from}</b> <span className="text-(--soft)">to</span>{" "}
                    <b>{row.to}</b>
                  </td>
                  <td data-label="For" className="text-(--soft)">
                    {row.forText}
                  </td>
                  <td data-label="Status">
                    <Badge tone={row.status.tone}>{row.status.label}</Badge>
                  </td>
                  <td data-label="Amount" className="end whitespace-nowrap">
                    <b>{row.amount}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="border-t border-(--line) px-6 py-5 text-(--soft)">
          Nobody owes anybody. You’re all square.
        </p>
      )}
    </SectionCard>
  );
};

/* ---------- Leftover and totals ---------- */

const LeftoverCard = ({ trip, settlement }: SettlementProps) => {
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const { amount, recipients, choice, refundPreview } = settlement.leftover;

  if (choice === "keep") {
    return (
      <SectionCard title="Kept in the wallet">
        <BigMoney>{money(amount)}</BigMoney>
        <p className="mt-3 text-(--soft)">Saved for your next trip.</p>
      </SectionCard>
    );
  }

  if (choice === "refund") {
    return (
      <SectionCard title="Given back">
        <BigMoney>{money(trip.walletRefunded)}</BigMoney>
        <p className="mt-3 text-(--soft)">
          {trip.walletRefunded > 0
            ? "Back in the BRDRS Wallets of everyone who paid in, in line with what each of them paid."
            : "There was nothing left to give back."}
        </p>
        <RefundList trip={trip} refunds={settlement.refunds} />
        {/* A few cents can be left over from dividing it up. */}
        {amount >= 1 && (
          <div className="mt-5">
            <Notice
              tone="warn"
              title={`${money(amount)} is still in the wallet`}
            >
              We couldn’t refund it. Contact BRDRS support to get it to the
              right people.
            </Notice>
          </div>
        )}
      </SectionCard>
    );
  }

  if (amount <= 0 || recipients === 0) {
    return (
      <SectionCard title="Left in the wallet">
        <BigMoney>{money(Math.max(0, amount))}</BigMoney>
        <p className="mt-3 text-(--soft)">There’s nothing to give back.</p>
      </SectionCard>
    );
  }

  // The backend can also keep it for the next trip, but nothing can use the
  // money afterwards, so that isn't offered.
  return (
    <SectionCard title="Left in the wallet">
      <BigMoney>{money(amount)}</BigMoney>
      <p className="mt-3 text-pretty text-(--soft)">
        When you close the trip, this goes back to the BRDRS{" "}
        {recipients === 1 ? "Wallet" : "Wallets"} of the{" "}
        {plural(recipients, "person", "people")} who paid in, in line with what
        each of them paid.
      </p>
      <RefundList trip={trip} refunds={refundPreview} />
    </SectionCard>
  );
};

const BigMoney = ({ children }: { children: ReactNode }) => (
  <p className="font-display text-[44px] leading-none font-extrabold tracking-[-0.05em] tabular-nums">
    {children}
  </p>
);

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
    <div className="mt-5">
      <Lines
        rows={shown.map((refund) => ({
          label: refund.name ? shortName(refund.name) : "Someone who left",
          value: formatMoney(refund.amount, trip.currency),
        }))}
      />
    </div>
  );
};

const TripTotals = ({ trip, settlement }: SettlementProps) => {
  const { spent, perPerson, abroad } = settlement.totals;
  return (
    <SectionCard title="In total">
      <Lines
        rows={[
          {
            label: "Spent from the wallet",
            value: formatMoney(spent, trip.currency),
          },
          {
            label: "That’s about this much each",
            value: formatMoney(perPerson, trip.currency),
          },
          ...(abroad.length
            ? [{ label: "Paid in from abroad", value: abroad.join(", ") }]
            : []),
        ]}
      />
      {trip.trustedContacts && !isClosed(trip) && (
        <p className="o-hint mt-4">
          Closing the trip also ends trusted contacts for everyone on it.
        </p>
      )}
    </SectionCard>
  );
};

/* ---------- Before the trip ends ---------- */

const CLOSE_STEPS = [
  {
    title: "We work out the final balances",
    note: "Every contribution, booking and split",
  },
  {
    title: "What’s left goes back to people",
    note: "To their BRDRS Wallets, in line with what each of them paid in",
  },
  {
    title: "Everyone is told it’s settled",
    note: "With a notification in the BRDRS app",
  },
  {
    title: "Trusted contacts end",
    note: "People on the trip stop being each other’s",
  },
];

const SettlementLocked = ({ trip }: { trip: Trip }) => (
  <div className="k-page">
    <PageHeader
      title="Settle up"
      description="Close the trip and give back anything that’s left."
    />
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_25rem]">
      <section className="k-card">
        <Empty
          mood="asleep"
          title={
            trip.endDate
              ? `This opens on ${formatWeekdayDate(trip.endDate)}`
              : "This opens after the trip"
          }
          actions={
            <Link to={tripPath(trip.id, "splits")} className={outlineLinkClass}>
              See who owes what so far
            </Link>
          }
        >
          {trip.endDate
            ? "Once everyone’s home you can check the final figures and close the trip."
            : "The trip needs dates first. Once it’s over you can check the final figures and close it."}
        </Empty>
      </section>

      <SectionCard title="What happens when you close it">
        <Timeline items={CLOSE_STEPS} />
      </SectionCard>
    </div>
  </div>
);

import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  CircleCheck,
  PartyPopper,
  ReceiptText,
} from "lucide-react";
import { RadioOption } from "@/components/form/RadioOption";
import { PageHeader } from "@/components/PageHeader";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SectionCard } from "@/components/ui/SectionCard";
import { outlineLinkClass, textLinkClass } from "@/components/ui/link-styles";
import { tripPath } from "@/config/navigation";
import {
  firstName,
  formatNaira,
  formatWeekdayDate,
  plural,
  shortName,
  toISODate,
} from "@/lib/format";
import {
  canSettle,
  evenLeftover,
  isClosed,
  leftoverAmount,
  leftoverShares,
  openPaybacks,
  receiptStats,
  settlementPositions,
  settlementTotals,
  simplifyDebts,
} from "@/lib/settlement";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";
import { useTripOutlet } from "../trip-outlet";
import { CloseTripDialog } from "./CloseTripDialog";
import { StatementDialog } from "./StatementDialog";

export const SettlementPage = () => {
  const trip = useTripOutlet();
  return canSettle(trip) ? (
    <Settlement trip={trip} />
  ) : (
    <SettlementLocked trip={trip} />
  );
};

/** The day the trip was closed, from its ISO timestamp. */
const closedDay = (trip: Trip) =>
  formatWeekdayDate(toISODate(new Date(trip.settlement.closedAt!)));

const Settlement = ({ trip }: { trip: Trip }) => {
  const [statementOpen, setStatementOpen] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const closed = isClosed(trip);
  const going = trip.members.filter((m) => m.rsvp === "going").length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Final settlement"
        description={
          closed
            ? `Closed ${closedDay(trip)} · statements sent to ${plural(going, "person", "people")}`
            : `Trip ended ${formatWeekdayDate(trip.endDate!)} · close it out and send everyone their statement`
        }
        actions={
          <>
            <Button variant="outline" onClick={() => setStatementOpen(true)}>
              {closed ? "View statement" : "Preview statement"}
            </Button>
            {!closed && (
              <Button onClick={() => setCloseOpen(true)}>
                Close trip & send
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21.25rem]">
        <div className="flex min-w-0 flex-col gap-5">
          {closed ? (
            <ClosedNotice trip={trip} />
          ) : (
            <BeforeYouClose trip={trip} />
          )}
          <WhoOwesWhom trip={trip} />
        </div>
        <div className="flex flex-col gap-5">
          <LeftoverCard trip={trip} />
          <TripTotals trip={trip} />
        </div>
      </div>

      <StatementDialog
        trip={trip}
        open={statementOpen}
        onOpenChange={setStatementOpen}
      />
      <CloseTripDialog
        trip={trip}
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

function useChecks(trip: Trip): Check[] {
  const { nudgePayback } = useTrips();
  const held = trip.plans.filter((p) => p.status === "held").length;
  const locked = trip.plans.filter((p) => p.status === "locked").length;
  const { spent } = settlementTotals(trip);
  const paybacks = openPaybacks(trip);
  const splitsOpen = new Set(paybacks.map((p) => p.split.id)).size;
  const unnudged = paybacks.filter((p) => !p.nudged);
  const receipts = receiptStats(trip);
  const firstOf = (id: string) =>
    firstName(trip.members.find((m) => m.id === id)?.name ?? "Someone");

  const first = paybacks[0];
  const firstLine =
    first &&
    [
      `${firstOf(first.fromId)} owes ${firstOf(first.toId)} ${formatNaira(first.amount)}`,
      first.split.title,
      first.nudged ? "nudged" : null,
    ]
      .filter(Boolean)
      .join(" · ");

  return [
    held
      ? {
          id: "bookings",
          done: false,
          title: `${plural(held, "booking")} still on hold`,
          detail: "Lock them or take them off the itinerary before you close",
          action: (
            <Link to={tripPath(trip.id, "itinerary")} className={textLinkClass}>
              Review
            </Link>
          ),
        }
      : {
          id: "bookings",
          done: true,
          title: "All bookings paid",
          detail: `${plural(locked, "booking")} · ${formatNaira(spent)} from the wallet and splits`,
        },
    splitsOpen
      ? {
          id: "splits",
          done: false,
          title: `${plural(splitsOpen, "split")} still open`,
          detail:
            paybacks.length > 1
              ? `${firstLine} · and ${paybacks.length - 1} more`
              : firstLine,
          action: unnudged.length ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                unnudged.forEach((p) =>
                  nudgePayback(trip.id, p.split.id, p.fromId),
                )
              }
            >
              {unnudged.length > 1 ? "Nudge all" : "Nudge"}
            </Button>
          ) : undefined,
        }
      : {
          id: "splits",
          done: true,
          title: "All splits paid back",
          detail: "Nobody owes anyone for a split",
        },
    receipts.missing.length
      ? {
          id: "receipts",
          done: false,
          title: `${plural(receipts.missing.length, "charge")} missing a receipt`,
          detail: receipts.missing.slice(0, 3).join(", "),
          action: (
            <Link to={tripPath(trip.id, "splits")} className={textLinkClass}>
              View
            </Link>
          ),
        }
      : {
          id: "receipts",
          done: true,
          title: "Receipts collected",
          detail: receipts.total
            ? `${receipts.withReceipt} of ${plural(receipts.total, "charge")} have a receipt`
            : "No charges to cover",
        },
  ];
}

const BeforeYouClose = ({ trip }: { trip: Trip }) => {
  const checks = useChecks(trip);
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
          Everyone got their statement.
          {open
            ? ` ${plural(open, "split payback")} ${open === 1 ? "is still open and keeps" : "are still open and keep"} nudging until paid.`
            : " Every balance is settled."}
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

function owesRows(trip: Trip): Row[] {
  const closed = isClosed(trip);
  const name = (id: string) =>
    shortName(trip.members.find((m) => m.id === id)?.name ?? "Someone");
  const instant = trip.ledger.instantSettle;

  const balances = simplifyDebts(settlementPositions(trip)).map(
    (t, i): Row => ({
      key: `balance-${i}`,
      from: name(t.fromId),
      to: name(t.toId),
      amount: formatNaira(t.amount),
      forText: "Balance of their share",
      status: closed
        ? instant
          ? { label: "Settled instantly", tone: "success" }
          : { label: "Requested", tone: "warning" }
        : instant
          ? { label: "Charged at close", tone: "neutral" }
          : { label: "Requested at close", tone: "neutral" },
    }),
  );

  const paybacks = openPaybacks(trip).map((p): Row => ({
    key: `payback-${p.split.id}-${p.fromId}`,
    from: name(p.fromId),
    to: name(p.toId),
    amount: formatNaira(p.amount),
    forText: p.split.title,
    status: { label: "Open", tone: "warning" },
  }));

  const rows = [...balances, ...paybacks];
  const leftover = leftoverAmount(trip);
  if (leftover > 0) {
    const keep = trip.settlement.leftover === "keep";
    const each = evenLeftover(trip);
    const people = leftoverShares(trip).length;
    rows.push({
      key: "leftover",
      from: "Wallet",
      to: keep ? "Squad wallet" : "Each member",
      amount:
        keep || each === null
          ? formatNaira(leftover)
          : `${formatNaira(each)} × ${people}`,
      forText: keep
        ? "Kept for the next trip"
        : each === null
          ? "Leftover refund, by share"
          : "Leftover refund",
      status: closed
        ? { label: keep ? "Kept" : "Refunded", tone: "success" }
        : { label: keep ? "Keep" : "Refund", tone: "info" },
    });
  }
  return rows;
}

const headCell =
  "whitespace-nowrap px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500";

const WhoOwesWhom = ({ trip }: { trip: Trip }) => {
  const rows = owesRows(trip);
  const receipts = receiptStats(trip);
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
          Simplified to the fewest payments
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
      {receipts.withReceipt > 0 && (
        <p className="flex items-center gap-2.5 border-t border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          <ReceiptText aria-hidden className="size-4 shrink-0 text-slate-400" />
          {plural(receipts.withReceipt, "receipt")} attached to the statement ·
          every charge, who paid and how it was split
        </p>
      )}
    </section>
  );
};

/* ---------- Leftover and totals ---------- */

const LeftoverCard = ({ trip }: { trip: Trip }) => {
  const { setLeftoverChoice } = useTrips();
  const leftover = leftoverAmount(trip);
  const closed = isClosed(trip);
  const each = evenLeftover(trip);
  const choice = trip.settlement.leftover;

  if (leftover <= 0) {
    return (
      <SectionCard title="Leftover in wallet · ₦0">
        <p className="text-sm text-slate-500">
          Every naira went on bookings, so there's nothing to refund.
        </p>
      </SectionCard>
    );
  }

  return (
    <SectionCard title={`Leftover in wallet · ${formatNaira(leftover)}`}>
      <fieldset className="flex flex-col gap-3.5">
        <legend className="sr-only">What happens to the leftover</legend>
        <RadioOption
          name="leftover"
          value="refund"
          checked={choice === "refund"}
          disabled={closed && choice !== "refund"}
          onChange={() => setLeftoverChoice(trip.id, "refund")}
          label={
            each === null
              ? "Refund by share"
              : `Refund evenly · ${formatNaira(each)} each`
          }
          description={
            closed && choice === "refund"
              ? "Refunded to each BRDRS Wallet"
              : "Lands instantly in each BRDRS Wallet"
          }
        />
        <RadioOption
          name="leftover"
          value="keep"
          checked={choice === "keep"}
          disabled={closed && choice !== "keep"}
          onChange={() => setLeftoverChoice(trip.id, "keep")}
          label="Keep for the next trip"
          description="Stays in a squad wallet you can reuse"
        />
      </fieldset>
    </SectionCard>
  );
};

const TripTotals = ({ trip }: { trip: Trip }) => {
  const totals = settlementTotals(trip);
  const rows = [
    { label: "Group spent", value: formatNaira(totals.spent) },
    { label: "Average per person", value: formatNaira(totals.perPerson) },
    {
      label: "Paid in from abroad",
      value: totals.abroad.length ? totals.abroad.join(", ") : "None",
    },
    {
      label: "Settled through",
      value: trip.ledger.instantSettle
        ? "BRDRS Wallet & Card"
        : "Bank transfer",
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
    text: "Every contribution, booking and split, per person",
  },
  {
    title: "Leftover money is refunded",
    text: "Instantly to BRDRS Wallets, or kept for the next trip",
  },
  {
    title: "Everyone gets a statement",
    text: "Who owes whom, with receipts attached",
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
      description="Close the trip and send everyone a who-owes-whom statement"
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

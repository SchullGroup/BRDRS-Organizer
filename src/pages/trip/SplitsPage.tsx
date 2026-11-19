import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronDown, ReceiptText, SearchX } from "lucide-react";
import { Field } from "@/components/form/Field";
import { ToggleRow } from "@/components/form/ToggleRow";
import { PageHeader } from "@/components/PageHeader";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { SectionCard } from "@/components/ui/SectionCard";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { tripPath } from "@/config/navigation";
import { downloadCsv } from "@/lib/csv";
import {
  firstName,
  formatNaira,
  formatShortDate,
  formatWeekdayDate,
  plural,
} from "@/lib/format";
import { memberLedger, splitProgress } from "@/lib/ledger";
import {
  lastDueDate,
  memberNextDue,
  memberOverdue,
  tripStats,
} from "@/lib/trip-stats";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { Member, Split, SplitMethod, Trip } from "@/types/trip";
import { NewSplitDialog } from "./NewSplitDialog";
import { useTripOutlet } from "./trip-outlet";

const METHODS: readonly { value: SplitMethod; label: string }[] = [
  { value: "even", label: "Even" },
  { value: "custom", label: "Custom" },
  { value: "by-room", label: "By room" },
];

const PAY_BACK = [
  { hours: 24, label: "24 hours" },
  { hours: 48, label: "48 hours" },
  { hours: 72, label: "3 days" },
  { hours: 168, label: "1 week" },
];

const MINUS = "−";

const signedNaira = (amount: number) =>
  amount > 0
    ? `+${formatNaira(amount)}`
    : amount < 0
      ? `${MINUS}${formatNaira(-amount)}`
      : formatNaira(0);

const hasJoined = (member: Member) =>
  !(member.rsvp === "pending" && !member.lastActiveAt);

function currencyLabel(member: Member) {
  if (!hasJoined(member)) return "—";
  return member.payCurrency && member.payCurrency !== "NGN"
    ? `${member.payCurrency} → NGN`
    : "NGN";
}

/** The "Next due" cell: a main line and an optional second one. */
function nextDue(trip: Trip, member: Member, splitOwed: number) {
  if (member.rsvp !== "going") {
    if (!hasJoined(member)) return { text: "Not joined" };
    if (member.rsvp === "declined") return { text: "Not going" };
    return { text: `RSVP ${member.rsvp}` };
  }
  const extra = splitOwed ? `+ ${formatNaira(splitOwed)} in splits` : undefined;
  if (memberOverdue(trip, member) > 0) {
    const since = lastDueDate(trip);
    return {
      text: since ? `Overdue since ${formatShortDate(since)}` : "Overdue",
      danger: true,
      extra,
    };
  }
  const next = memberNextDue(trip, member);
  if (next) {
    return {
      text: `${formatNaira(next.amount)} · ${formatShortDate(next.dueDate)}`,
      extra,
    };
  }
  if (splitOwed) return { text: `${formatNaira(splitOwed)} in splits` };
  return { text: "Paid up" };
}

function payerLabel(trip: Trip, split: Split) {
  const payer = trip.members.find((m) => m.id === split.paidBy);
  const name = payer ? (payer.isYou ? "you" : firstName(payer.name)) : null;
  if (split.fromWallet) {
    return name ? `Paid by ${name} · from wallet` : "Paid from wallet";
  }
  return `Paid by ${name ?? "someone"} · ${formatWeekdayDate(split.date)}`;
}

function methodLabel(split: Split) {
  if (split.method === "custom") return "Custom";
  if (split.method === "by-room") return "By room";
  return `Even · ${split.shares.length}`;
}

/** Balances and splits as a CSV file. */
function exportLedger(trip: Trip) {
  downloadCsv(`${trip.id}-ledger.csv`, [
    ["Balances"],
    [
      "Member",
      "Currency",
      "Paid in (NGN)",
      "Their share (NGN)",
      "Balance (NGN)",
    ],
    ...trip.members.map((m) => {
      const ledger = memberLedger(trip, m);
      return [
        m.name,
        m.payCurrency ?? "NGN",
        ledger.paidIn,
        ledger.share,
        ledger.balance,
      ];
    }),
    [],
    ["Splits"],
    ["Date", "What", "Amount (NGN)", "Paid by", "Method", "Paid back"],
    ...trip.splits.map((s) => {
      const progress = splitProgress(s);
      return [
        s.date,
        s.title,
        s.amount,
        s.fromWallet
          ? "Group wallet"
          : (trip.members.find((m) => m.id === s.paidBy)?.name ?? ""),
        methodLabel(s),
        `${progress.settled} of ${progress.total}`,
      ];
    }),
  ]);
}

export const SplitsPage = () => {
  const trip = useTripOutlet();
  const [params, setParams] = useSearchParams();
  const rawQuery = (params.get("q") ?? "").trim();
  const query = rawQuery.toLowerCase();
  const newOpen = params.get("new") === "1";
  const empty = !trip.splits.length && tripStats(trip).collected === 0;
  const canSplit = trip.members.some((m) => m.rsvp === "going");

  const setNewOpen = (open: boolean) =>
    setParams(
      (current) => {
        if (open) current.set("new", "1");
        else current.delete("new");
        return current;
      },
      { replace: true },
    );

  const members = query
    ? trip.members.filter((m) => m.name.toLowerCase().includes(query))
    : trip.members;
  const splits = [...trip.splits]
    .filter(
      (s) =>
        !query ||
        s.title.toLowerCase().includes(query) ||
        trip.members
          .find((m) => m.id === s.paidBy)
          ?.name.toLowerCase()
          .includes(query),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Splits & ledger"
        description="Who paid, who owes, and the default rules for splitting charges"
        actions={
          <>
            <Button
              variant="outline"
              disabled={empty}
              onClick={() => exportLedger(trip)}
            >
              Export ledger
            </Button>
            <Button
              disabled={!canSplit}
              title={canSplit ? undefined : "No one's going yet"}
              onClick={() => setNewOpen(true)}
            >
              New split
            </Button>
          </>
        }
      />

      <LedgerSettingsBar trip={trip} />

      {empty ? (
        <NoSplits canSplit={canSplit} onNew={() => setNewOpen(true)} />
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <BalancesTable trip={trip} members={members} query={rawQuery} />
          <RecentSplits trip={trip} splits={splits} />
        </div>
      )}

      <NewSplitDialog
        trip={trip}
        open={newOpen && canSplit}
        onOpenChange={setNewOpen}
      />
    </div>
  );
};

const LedgerSettingsBar = ({ trip }: { trip: Trip }) => {
  const { updateLedger } = useTrips();
  const { ledger } = trip;
  return (
    <section
      aria-label="Split settings"
      className="grid items-center gap-x-6 gap-y-4 rounded-xl border border-slate-200 p-4 md:grid-cols-2 xl:grid-cols-[auto_minmax(0,14rem)_minmax(0,1fr)_minmax(0,1fr)]"
    >
      <Field group label="Default split for new charges">
        {() => (
          <SegmentedTabs
            label="Default split for new charges"
            options={METHODS}
            value={ledger.defaultMethod}
            onChange={(defaultMethod) =>
              updateLedger(trip.id, { defaultMethod })
            }
          />
        )}
      </Field>
      <Field label="Pay back within">
        {(control) => (
          <div className="relative">
            <select
              {...control}
              value={ledger.payBackHours}
              onChange={(e) =>
                updateLedger(trip.id, { payBackHours: Number(e.target.value) })
              }
              className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-sm text-slate-800 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {PAY_BACK.map((option) => (
                <option key={option.hours} value={option.hours}>
                  {option.label}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden
              className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-slate-500"
            />
          </div>
        )}
      </Field>
      <ToggleRow
        label="Nudge people who owe"
        description="Automatic, every 3 days"
        checked={ledger.autoNudge}
        onChange={(autoNudge) => updateLedger(trip.id, { autoNudge })}
      />
      <ToggleRow
        label="Instant settle"
        description="Paid back via BRDRS Wallet or Card"
        checked={ledger.instantSettle}
        onChange={(instantSettle) => updateLedger(trip.id, { instantSettle })}
      />
    </section>
  );
};

const headCell =
  "whitespace-nowrap px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500";

const BalancesTable = ({
  trip,
  members,
  query,
}: {
  trip: Trip;
  members: Member[];
  query: string;
}) => {
  const { sendPaymentReminders } = useTrips();
  const [nudged, setNudged] = useState<string[]>([]);

  const nudge = (member: Member, owed: number) => {
    sendPaymentReminders(trip.id, {
      memberIds: [member.id],
      channels: ["push"],
      cadence: "once",
      message: `Hi ${firstName(member.name)}, you owe ${formatNaira(owed)} for ${trip.name}. Tap Pay now to settle up.`,
    });
    setNudged((ids) => [...ids, member.id]);
  };

  return (
    <section
      aria-labelledby="balances-title"
      className="overflow-hidden rounded-xl border border-slate-200"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
        <h2 id="balances-title" className="font-semibold text-slate-900">
          Balances
        </h2>
        <p className="text-sm text-slate-500">
          {query
            ? `${plural(members.length, "member")} matching “${query}”`
            : "Everyone on the trip"}
        </p>
      </div>
      {members.length === 0 ? (
        <div className="flex flex-col items-center gap-2 border-t border-slate-200 py-14 text-center">
          <SearchX className="size-5 text-slate-400" />
          <p className="text-sm font-medium text-slate-900">No members match</p>
          <p className="text-sm text-slate-500">Try a different name.</p>
        </div>
      ) : (
        <div className="relative overflow-x-auto">
          {/* Relative, so the sr-only header label scrolls with the table
              instead of widening the page. */}
          <table className="w-full min-w-190 border-t border-slate-200">
            <thead className="bg-slate-50">
              <tr className="border-b border-slate-200">
                <th scope="col" className={headCell}>
                  Member
                </th>
                <th scope="col" className={headCell}>
                  Paid in
                </th>
                <th scope="col" className={headCell}>
                  Their share
                </th>
                <th scope="col" className={headCell}>
                  Balance
                </th>
                <th scope="col" className={headCell}>
                  Next due
                </th>
                <th scope="col" className="w-24">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {members.map((member) => {
                const ledger = memberLedger(trip, member);
                const due = nextDue(trip, member, ledger.splitOwed);
                const owes = ledger.balance < 0;
                const canNudge =
                  owes && !member.isYou && member.rsvp === "going";
                const isNudged = nudged.includes(member.id);
                return (
                  <tr key={member.id}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar
                          name={member.name}
                          single
                          className={member.isYou ? "bg-blue-500" : undefined}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[15px] text-slate-900">
                            {member.isYou
                              ? `${member.name} (you)`
                              : member.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {currencyLabel(member)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[15px] tabular-nums text-slate-900">
                      {formatNaira(ledger.paidIn)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[15px] tabular-nums text-slate-900">
                      {formatNaira(ledger.share)}
                    </td>
                    <td
                      className={cn(
                        "whitespace-nowrap px-4 py-3 text-[15px] font-semibold tabular-nums",
                        ledger.balance > 0
                          ? "text-green-700"
                          : owes
                            ? "text-red-600"
                            : "text-slate-400",
                      )}
                    >
                      {signedNaira(ledger.balance)}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <p
                        className={
                          due.danger ? "text-red-600" : "text-slate-700"
                        }
                      >
                        {due.text}
                      </p>
                      {due.extra && (
                        <p className="text-xs text-slate-500">{due.extra}</p>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-right">
                      {canNudge && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isNudged}
                          onClick={() => nudge(member, -ledger.balance)}
                          aria-label={
                            isNudged
                              ? `${member.name} nudged`
                              : `Nudge ${member.name}`
                          }
                        >
                          {isNudged ? "Nudged" : "Nudge"}
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

const VISIBLE_SPLITS = 3;

const RecentSplits = ({ trip, splits }: { trip: Trip; splits: Split[] }) => {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? splits : splits.slice(0, VISIBLE_SPLITS);
  return (
    <SectionCard
      title="Recent splits"
      action={
        splits.length > VISIBLE_SPLITS && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="cursor-pointer text-sm font-medium text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            {showAll ? "Show less" : "View all"}
          </button>
        )
      }
    >
      {shown.length ? (
        <ul className="flex flex-col gap-3">
          {shown.map((split) => {
            const progress = splitProgress(split);
            return (
              <li
                key={split.id}
                className="rounded-xl border border-slate-200 p-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-[15px] font-semibold text-slate-900">
                    {split.title}
                  </h3>
                  <span className="shrink-0 text-[15px] font-semibold tabular-nums text-slate-900">
                    {formatNaira(split.amount)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {payerLabel(trip, split)}
                </p>
                <div className="mt-2.5 flex items-center justify-between gap-3">
                  <Badge>{methodLabel(split)}</Badge>
                  <Badge tone={progress.done ? "success" : "warning"}>
                    {progress.done
                      ? "Settled"
                      : `${progress.settled} of ${progress.total} paid back`}
                  </Badge>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="py-3 text-center text-sm text-slate-500">
          {trip.splits.length ? "No splits match" : "No splits yet"}
        </p>
      )}
      {trip.roomSplit && trip.rooms.length > 0 && (
        <Link
          to={tripPath(trip.id, "rooms")}
          className="mt-3 block rounded-xl bg-slate-50 p-3.5 transition-colors hover:bg-slate-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <span className="block text-sm font-semibold text-slate-900">
            Room costs split by occupants
          </span>
          <span className="mt-0.5 block text-xs text-slate-500">
            {[trip.stay?.name, plural(trip.rooms.length, "room")]
              .filter(Boolean)
              .join(" · ")}{" "}
            · each person pays their room's share
          </span>
        </Link>
      )}
    </SectionCard>
  );
};

const NoSplits = ({
  canSplit,
  onNew,
}: {
  canSplit: boolean;
  onNew: () => void;
}) => (
  <section className="flex flex-col items-center rounded-xl border border-slate-200 px-6 py-20 text-center sm:py-28">
    <span className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
      <ReceiptText className="size-5" />
    </span>
    <h2 className="mt-4 font-semibold text-slate-900">
      No payments or splits yet
    </h2>
    <p className="mt-2 max-w-sm text-sm text-pretty text-slate-500">
      Contributions and split charges show up here as people pay. Create a split
      for a dinner, tickets or a ride.
    </p>
    <Button className="mt-5" disabled={!canSplit} onClick={onNew}>
      New split
    </Button>
    {!canSplit && (
      <p className="mt-2 text-xs text-slate-500">
        Splits open up once people say they're going.
      </p>
    )}
  </section>
);

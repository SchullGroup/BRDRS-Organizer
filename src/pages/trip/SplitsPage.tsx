import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronDown, ChevronRight, ReceiptText, SearchX } from "lucide-react";
import { Field } from "@/components/form/Field";
import { ToggleRow } from "@/components/form/ToggleRow";
import { PageHeader } from "@/components/PageHeader";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { SectionCard } from "@/components/ui/SectionCard";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { tripPath } from "@/config/navigation";
import { useAction } from "@/hooks/useAction";
import { downloadCsvText, toCsv } from "@/lib/csv";
import {
  firstName,
  formatMoney,
  formatShortDate,
  formatSignedMoney,
  plural,
} from "@/lib/format";
import {
  memberBalance,
  payerLabel,
  splitDay,
  splitMethodLabel,
  splitProgress,
} from "@/lib/ledger";
import { isClosed } from "@/lib/settlement";
import { tripStats } from "@/lib/trip-stats";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type {
  LedgerSettings,
  Member,
  MemberBalance,
  Split,
  SplitMethod,
  Trip,
} from "@/types/trip";
import { NewSplitDialog } from "./NewSplitDialog";
import { SplitDialog } from "./SplitDialog";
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

/** The choices above, plus the trip's own when it was set somewhere else. */
const payBackOptions = (hours: number) =>
  PAY_BACK.some((option) => option.hours === hours)
    ? PAY_BACK
    : [...PAY_BACK, { hours, label: plural(hours, "hour") }].sort(
        (a, b) => a.hours - b.hours,
      );

const hasJoined = (member: Member) =>
  !(member.rsvp === "pending" && !member.lastActiveAt);

function currencyLabel(trip: Trip, member: Member) {
  if (!hasJoined(member)) return "—";
  return member.payCurrency && member.payCurrency !== trip.currency
    ? `${member.payCurrency} → ${trip.currency}`
    : trip.currency;
}

/** The "Next due" cell: a main line and an optional second one. */
function nextDueCell(
  trip: Trip,
  member: Member,
  { nextDue, splitOwed }: MemberBalance,
) {
  const money = (amount: number) => formatMoney(amount, trip.currency);
  if (member.rsvp !== "going") {
    if (!hasJoined(member)) return { text: "Not joined" };
    if (member.rsvp === "declined") return { text: "Not going" };
    return { text: `RSVP ${member.rsvp}` };
  }
  if (nextDue.status === "paid-up") {
    return { text: splitOwed ? `${money(splitOwed)} in splits` : "Paid up" };
  }
  const extra = splitOwed ? `+ ${money(splitOwed)} in splits` : undefined;
  if (nextDue.status === "overdue") {
    return {
      text: nextDue.date
        ? `Overdue since ${formatShortDate(nextDue.date)}`
        : "Overdue",
      danger: true,
      extra: [money(nextDue.amount), extra].filter(Boolean).join(" "),
    };
  }
  return {
    text: [
      money(nextDue.amount),
      nextDue.date ? formatShortDate(nextDue.date) : "no due date",
    ].join(" · "),
    extra,
  };
}

/** Balances, splits and wallet payments as one CSV file. */
function ledgerCsv(trip: Trip, walletCsv: string) {
  const unit = (label: string) => `${label} (${trip.currency})`;
  const rows = toCsv([
    ["Balances"],
    [
      "Member",
      "Pays in",
      unit("Paid in"),
      unit("Their share"),
      unit("Owes for splits"),
      unit("Owed for splits"),
      unit("Balance"),
    ],
    ...trip.members.map((m) => {
      const ledger = memberBalance(trip, m);
      return [
        m.name,
        m.payCurrency ?? trip.currency,
        ledger.paidIn,
        ledger.share,
        ledger.splitOwed,
        ledger.owedToThem,
        ledger.balance,
      ];
    }),
    [],
    ["Splits"],
    ["Date", "What", unit("Amount"), "Paid by", "Method", "Paid back"],
    ...trip.splits.map((s) => {
      const progress = splitProgress(s);
      return [
        splitDay(s),
        s.title,
        s.amount,
        s.fromWallet
          ? "Group wallet"
          : (trip.members.find((m) => m.id === s.paidBy)?.name ?? ""),
        splitMethodLabel(s),
        `${progress.settled} of ${progress.total}`,
      ];
    }),
    [],
    ["Wallet payments"],
  ]);
  return `${rows}\n${walletCsv}`;
}

const fileName = (trip: Trip) =>
  `${trip.name.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "trip"}-ledger.csv`;

export const SplitsPage = () => {
  const trip = useTripOutlet();
  const [params, setParams] = useSearchParams();
  const rawQuery = (params.get("q") ?? "").trim();
  const query = rawQuery.toLowerCase();
  const newOpen = params.get("new") === "1";
  const empty = !trip.splits.length && tripStats(trip).collected === 0;
  const someoneGoing = trip.members.some((m) => m.rsvp === "going");
  const over = isClosed(trip) || trip.status === "cancelled";
  const canSplit = someoneGoing && !over;
  const { getWalletCsv } = useTrips();
  const { pending: exporting, error: exportError, run } = useAction();

  const exportLedger = () =>
    run(
      async () =>
        downloadCsvText(
          fileName(trip),
          ledgerCsv(trip, await getWalletCsv(trip.id)),
        ),
      "We couldn't export the ledger. Try again.",
    );

  const openSplit = trip.splits.find((s) => s.id === params.get("split"));

  const setParam = (key: "new" | "split", value: string | null) =>
    setParams(
      (current) => {
        if (value) current.set(key, value);
        else current.delete(key);
        return current;
      },
      { replace: true },
    );
  const setNewOpen = (open: boolean) => setParam("new", open ? "1" : null);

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
              isLoading={exporting}
              onClick={() => void exportLedger()}
            >
              Export ledger
            </Button>
            <Button
              disabled={!canSplit}
              title={
                over
                  ? "This trip is closed"
                  : someoneGoing
                    ? undefined
                    : "No one's going yet"
              }
              onClick={() => setNewOpen(true)}
            >
              New split
            </Button>
          </>
        }
      />

      <FormAlert message={exportError} />

      <LedgerSettingsBar trip={trip} />

      {empty ? (
        <NoSplits
          canSplit={canSplit}
          over={over}
          onNew={() => setNewOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <BalancesTable trip={trip} members={members} query={rawQuery} />
          <RecentSplits
            trip={trip}
            splits={splits}
            onOpen={(split) => setParam("split", split.id)}
          />
        </div>
      )}

      <NewSplitDialog
        trip={trip}
        open={newOpen && canSplit}
        onOpenChange={setNewOpen}
      />
      <SplitDialog
        trip={trip}
        split={openSplit}
        onClose={() => setParam("split", null)}
      />
    </div>
  );
};

const LedgerSettingsBar = ({ trip }: { trip: Trip }) => {
  const { updateLedger } = useTrips();
  const { error, run } = useAction();
  const { ledger } = trip;
  const update = (patch: Partial<LedgerSettings>) =>
    void run(
      () => updateLedger(trip, patch),
      "We couldn't save that setting. Try again.",
    );
  return (
    <section
      aria-label="Split settings"
      className="grid items-center gap-x-6 gap-y-4 rounded-xl border border-slate-200 p-4 md:grid-cols-2 xl:grid-cols-[auto_minmax(0,14rem)_minmax(0,1fr)_minmax(0,1fr)]"
    >
      {error && (
        <div className="col-span-full">
          <FormAlert message={error} />
        </div>
      )}
      <Field group label="Default split for new charges">
        {() => (
          <SegmentedTabs
            label="Default split for new charges"
            options={METHODS}
            value={ledger.defaultMethod}
            onChange={(defaultMethod) => update({ defaultMethod })}
          />
        )}
      </Field>
      <Field label="Pay back within">
        {(control) => (
          <div className="relative">
            <select
              {...control}
              value={ledger.payBackHours}
              onChange={(e) => update({ payBackHours: Number(e.target.value) })}
              className="h-10 w-full cursor-pointer appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-9 text-sm text-slate-800 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {payBackOptions(ledger.payBackHours).map((option) => (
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
        description="Organizers can send nudges from here"
        checked={ledger.allowNudges}
        onChange={(allowNudges) => update({ allowNudges })}
      />
      <ToggleRow
        label="Instant settle"
        description="Paid back from BRDRS Wallet. When off, it's marked as paid by hand."
        checked={ledger.instantSettle}
        onChange={(instantSettle) => update({ instantSettle })}
      />
    </section>
  );
};

const headCell =
  "whitespace-nowrap px-3 py-3 text-left text-xs first:pl-4 font-medium uppercase tracking-wide text-slate-500";

const BalancesTable = ({
  trip,
  members,
  query,
}: {
  trip: Trip;
  members: Member[];
  query: string;
}) => {
  const { nudge } = useTrips();
  const [nudged, setNudged] = useState<string[]>([]);
  const { pending, error, run } = useAction();
  const money = (amount: number) => formatMoney(amount, trip.currency);

  const sendNudge = async (member: Member) => {
    const sent = await run(
      () => nudge(trip, [member]),
      `We couldn't nudge ${firstName(member.name)}. Try again.`,
    );
    if (sent) setNudged((ids) => [...ids, member.id]);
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
      {error && (
        <div className="px-4 pb-3.5">
          <FormAlert message={error} />
        </div>
      )}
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
          <table className="w-full min-w-180 border-t border-slate-200">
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
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {members.map((member) => {
                const ledger = memberBalance(trip, member);
                const due = nextDueCell(trip, member, ledger);
                const owes = ledger.balance < 0;
                const canNudge =
                  owes &&
                  !member.isYou &&
                  member.rsvp === "going" &&
                  trip.ledger.allowNudges;
                const isNudged = nudged.includes(member.id);
                return (
                  <tr key={member.id}>
                    <td className="py-3 pl-4 pr-3">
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
                            {currencyLabel(trip, member)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[15px] tabular-nums text-slate-900">
                      {money(ledger.paidIn)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-[15px] tabular-nums text-slate-900">
                      {money(ledger.share)}
                    </td>
                    <td
                      className={cn(
                        "whitespace-nowrap px-3 py-3 text-[15px] font-semibold tabular-nums",
                        ledger.balance > 0
                          ? "text-green-700"
                          : owes
                            ? "text-red-600"
                            : "text-slate-400",
                      )}
                    >
                      {formatSignedMoney(ledger.balance, trip.currency)}
                      {ledger.owedToThem > 0 && (
                        <p className="text-xs font-normal text-slate-500">
                          Is owed {money(ledger.owedToThem)}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-sm">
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
                          disabled={isNudged || pending}
                          onClick={() => void sendNudge(member)}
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

const RecentSplits = ({
  trip,
  splits,
  onOpen,
}: {
  trip: Trip;
  splits: Split[];
  onOpen: (split: Split) => void;
}) => {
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
                className="relative rounded-xl border border-slate-200 p-3.5 transition-colors hover:border-slate-300"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="min-w-0 text-[15px] font-semibold text-slate-900">
                    {/* Covers the whole card, so anywhere on it opens it. */}
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => onOpen(split)}
                      className="cursor-pointer text-left wrap-break-word after:absolute after:inset-0 after:rounded-xl focus-visible:outline-hidden focus-visible:after:ring-2 focus-visible:after:ring-blue-500"
                    >
                      {split.title}
                    </button>
                  </h3>
                  <span className="shrink-0 text-[15px] font-semibold tabular-nums text-slate-900">
                    {formatMoney(split.amount, trip.currency)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {payerLabel(trip, split)}
                  {!split.receipt && " · No receipt"}
                </p>
                <div className="mt-2.5 flex items-center justify-between gap-3">
                  <Badge>{splitMethodLabel(split)}</Badge>
                  <span className="flex items-center gap-1.5">
                    <Badge tone={progress.done ? "success" : "warning"}>
                      {progress.done
                        ? "Settled"
                        : `${progress.settled} of ${progress.total} paid back`}
                    </Badge>
                    <ChevronRight
                      aria-hidden
                      className="size-4 text-slate-400"
                    />
                  </span>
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
            {plural(trip.rooms.length, "room")} · not in the balances yet
          </span>
        </Link>
      )}
    </SectionCard>
  );
};

const NoSplits = ({
  canSplit,
  over,
  onNew,
}: {
  canSplit: boolean;
  over: boolean;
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
        {over
          ? "This trip is closed, so it can't take new splits."
          : "Splits open up once people say they're going."}
      </p>
    )}
  </section>
);

import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Empty, RowLink } from "@/kit/kit";
import { toast } from "@/kit/toast";
import { Field } from "@/components/form/Field";
import { Select } from "@/components/form/Select";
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
import { downloadCsvText } from "@/lib/csv";
import {
  firstName,
  formatTimeAgo,
  formatMoney,
  formatShortDate,
  formatSignedMoney,
  payerLabel,
  plural,
  splitMethodLabel,
} from "@/components/format";
import { canNudge, memberBalance, splitProgress } from "@/lib/ledger";
import { isClosed } from "@/lib/settlement";
import { seesMoney, tripStats } from "@/lib/trip-stats";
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
import { DisputesCard } from "./DisputesCard";
import { NewSplitDialog } from "./NewSplitDialog";
import { SplitDialog } from "./SplitDialog";
import { useTripOutlet } from "./trip-outlet";

const METHODS: readonly { value: SplitMethod; label: string }[] = [
  { value: "even", label: "Evenly" },
  { value: "custom", label: "By amount" },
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

/** The "Next to pay" cell: a main line and an optional second one. */
function nextDueCell(
  trip: Trip,
  member: Member,
  { nextDue, splitOwed }: MemberBalance,
) {
  const money = (amount: number) => formatMoney(amount, trip.currency);
  if (member.rsvp !== "going") {
    if (!hasJoined(member)) return { text: "Hasn’t joined" };
    if (member.rsvp === "declined") return { text: "Not coming" };
    return {
      text: member.rsvp === "maybe" ? "Might come" : "Hasn’t answered",
    };
  }
  if (nextDue.status === "paid-up") {
    return { text: splitOwed ? `${money(splitOwed)} for splits` : "All paid" };
  }
  const extra = splitOwed ? `and ${money(splitOwed)} for splits` : undefined;
  if (nextDue.status === "overdue") {
    return {
      text: `${money(nextDue.amount)} late`,
      danger: true,
      extra: [nextDue.date && `since ${formatShortDate(nextDue.date)}`, extra]
        .filter(Boolean)
        .join(", "),
    };
  }
  return {
    text: money(nextDue.amount),
    extra: [
      nextDue.date ? `by ${formatShortDate(nextDue.date)}` : "no date set",
      extra,
    ]
      .filter(Boolean)
      .join(", "),
  };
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
        // Wallet payments, everyone's part of each split and balances.
        downloadCsvText(fileName(trip), await getWalletCsv(trip.id)),
      "We couldn’t export the ledger. Try again.",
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

  const members = trip.members.filter(
    (m) => !m.standing && m.name.toLowerCase().includes(query),
  );
  const all = seesMoney(trip);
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
    <div className="k-page">
      <PageHeader
        title="Splits & ledger"
        description="Who paid for what, and who owes who."
        actions={
          <>
            {canSplit && (
              <Button onClick={() => setNewOpen(true)}>Split a cost</Button>
            )}
            {all && (
              <Button
                variant="outline"
                disabled={empty}
                isLoading={exporting}
                onClick={async () => {
                  if (await exportLedger()) toast("Ledger downloaded");
                }}
              >
                Download the ledger
              </Button>
            )}
          </>
        }
      />

      <FormAlert message={exportError} />

      {empty ? (
        <section className="k-card">
          <Empty
            mood="waiting"
            title="Nothing to share out yet"
            actions={
              canSplit && (
                <Button onClick={() => setNewOpen(true)}>Split a cost</Button>
              )
            }
          >
            {over
              ? "This trip is closed, so it can’t take new splits."
              : canSplit
                ? "Paid for dinner, tickets or a taxi? Add it here and we’ll work out who owes you what."
                : "You can split costs once people say they’re going."}
          </Empty>
        </section>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
          <BalancesTable trip={trip} members={members} query={rawQuery} />
          <RecentSplits
            trip={trip}
            splits={splits}
            onOpen={(split) => setParam("split", split.id)}
          />
        </div>
      )}

      <DisputesCard trip={trip} />
      {!over && <LedgerSettingsCard trip={trip} />}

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

/** What a new split starts with, and how people pay each other back. */
const LedgerSettingsCard = ({ trip }: { trip: Trip }) => {
  const { updateLedger } = useTrips();
  const { error, run } = useAction();
  const { ledger } = trip;
  const update = async (patch: Partial<LedgerSettings>) => {
    const done = await run(
      () => updateLedger(trip, patch),
      "We couldn’t save that setting. Try again.",
    );
    if (done) toast("Saved");
  };
  return (
    <SectionCard title="How splits work on this trip">
      <FormAlert message={error} />
      <div className="grid gap-x-12 gap-y-7 md:grid-cols-2">
        <Field
          group
          label="Split new costs"
          hint={
            ledger.defaultMethod === "by-room"
              ? !trip.rooms.length
                ? "Add your rooms first, or there’s nothing to split by."
                : trip.rooms.some((r) => !(r.pricePerNight > 0))
                  ? "Give every room a price first, or splitting by room won’t work."
                  : undefined
              : undefined
          }
        >
          {() => (
            <SegmentedTabs
              label="Split new costs"
              options={METHODS}
              value={ledger.defaultMethod}
              onChange={(defaultMethod) => void update({ defaultMethod })}
            />
          )}
        </Field>
        <Field label="Pay each other back within">
          {(control) => (
            <Select
              {...control}
              value={ledger.payBackHours}
              onChange={(e) =>
                void update({ payBackHours: Number(e.target.value) })
              }
            >
              {payBackOptions(ledger.payBackHours).map((option) => (
                <option key={option.hours} value={option.hours}>
                  {option.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <ToggleRow
          label="Let organisers nudge people"
          description="Adds a nudge button next to anyone who owes"
          checked={ledger.allowNudges}
          onChange={(allowNudges) => void update({ allowNudges })}
        />
        <ToggleRow
          label="Pay back in the app"
          description="From their BRDRS Wallet. When it’s off, you tick it off by hand."
          checked={ledger.instantSettle}
          onChange={(instantSettle) => void update({ instantSettle })}
        />
      </div>
    </SectionCard>
  );
};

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
  /** Nudged on this visit; the backend says when anyone was last. */
  const [nudged, setNudged] = useState<string[]>([]);
  const { pending, error, run } = useAction();
  const money = (amount: number) => formatMoney(amount, trip.currency);

  const sendNudge = async (member: Member) => {
    const sent = await run(
      () => nudge(trip, [member]),
      `We couldn’t nudge ${firstName(member.name)}. Try again.`,
    );
    if (!sent) return;
    setNudged((ids) => [...ids, member.id]);
    toast(`${firstName(member.name)} has been nudged`);
  };

  return (
    <SectionCard
      flush
      title={seesMoney(trip) ? "Balances" : "Your balance"}
      note={
        !seesMoney(trip)
          ? "Everyone else’s is only for whoever looks after the money."
          : query
            ? `${plural(members.length, "person", "people")} matching “${query}”`
            : undefined
      }
    >
      {error && (
        <div className="px-6 pb-4">
          <FormAlert message={error} />
        </div>
      )}
      {members.length === 0 ? (
        <Empty title="Nobody by that name">Try a different name.</Empty>
      ) : (
        <div className="k-scroll relative border-t border-(--line)">
          {/* Relative, so the sr-only header label scrolls with the table
              instead of widening the page. */}
          <table className="k-table stack">
            <thead>
              <tr>
                <th scope="col">Person</th>
                <th scope="col" className="end">
                  Paid in
                </th>
                <th scope="col" className="end">
                  Balance
                </th>
                <th scope="col">Next to pay</th>
                <th scope="col">
                  <span className="sr-only">Nudge</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => {
                const ledger = memberBalance(trip, member);
                const due = nextDueCell(trip, member, ledger);
                // Their share or splits: the backend's message says which.
                const nudgeable =
                  !member.isYou &&
                  trip.ledger.allowNudges &&
                  canNudge(trip, member);
                const isNudged = nudged.includes(member.id);
                return (
                  <tr key={member.id}>
                    <td>
                      <div className="flex items-center gap-3.5">
                        <Avatar name={member.name} />
                        <div className="min-w-0">
                          <b className="block min-[721px]:whitespace-nowrap">
                            {member.name}
                            {member.isYou && " (you)"}
                          </b>
                          {hasJoined(member) &&
                            member.payCurrency &&
                            member.payCurrency !== trip.currency && (
                              <small>Pays in {member.payCurrency}</small>
                            )}
                        </div>
                      </div>
                    </td>
                    <td data-label="Paid in" className="end whitespace-nowrap">
                      <span>
                        <b>{money(ledger.paidIn)}</b>
                        <small>of {money(ledger.share)}</small>
                      </span>
                    </td>
                    <td data-label="Balance" className="end whitespace-nowrap">
                      <span>
                        <b
                          className={
                            ledger.balance > 0
                              ? "text-(--good)"
                              : ledger.balance < 0
                                ? "text-(--bad)"
                                : "text-(--faint)"
                          }
                        >
                          {formatSignedMoney(ledger.balance, trip.currency)}
                        </b>
                        {ledger.owedToThem > 0 && (
                          <small>is owed {money(ledger.owedToThem)}</small>
                        )}
                      </span>
                    </td>
                    <td data-label="Next to pay">
                      <span>
                        <span
                          className={cn(
                            due.danger && "font-semibold text-(--bad)",
                          )}
                        >
                          {due.text}
                        </span>
                        {due.extra && <small>{due.extra}</small>}
                      </span>
                    </td>
                    <td className="end">
                      {nudgeable && (
                        <span>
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
                          {ledger.lastNudgedAt && !isNudged && (
                            <small className="mt-1.5 whitespace-nowrap">
                              Last{" "}
                              {formatTimeAgo(ledger.lastNudgedAt).toLowerCase()}
                            </small>
                          )}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
};

const VISIBLE_SPLITS = 5;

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
    <SectionCard flush title="Shared costs">
      {shown.length ? (
        <ul className="o-list border-t border-(--line)">
          {shown.map((split) => {
            const progress = splitProgress(split);
            return (
              <li key={split.id}>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => onOpen(split)}
                  className="block w-full cursor-pointer px-6 py-4.5 text-left transition-colors hover:bg-(--raise) focus-visible:outline-3 focus-visible:-outline-offset-4 focus-visible:outline-(--ink)"
                >
                  <span className="flex items-baseline justify-between gap-4">
                    <b className="min-w-0 font-semibold wrap-break-word">
                      {split.title}
                    </b>
                    <b className="shrink-0 font-semibold tabular-nums">
                      {formatMoney(split.amount, trip.currency)}
                    </b>
                  </span>
                  <span className="mt-0.5 block text-[15px] text-(--soft)">
                    {payerLabel(trip, split)}. {splitMethodLabel(split)}
                  </span>
                  <span className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <Badge tone={progress.done ? "success" : "warning"}>
                      {progress.done
                        ? "All paid back"
                        : `${progress.settled} of ${progress.total} paid back`}
                    </Badge>
                    {!split.receipt && (
                      <span className="text-[14px] text-(--faint)">
                        No receipt
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="border-t border-(--line) px-6 py-5 text-(--soft)">
          {trip.splits.length ? "No splits match." : "Nothing split yet."}
        </p>
      )}
      {splits.length > VISIBLE_SPLITS && (
        <div className="border-t border-(--line) px-6 py-4">
          <Button
            variant="outline"
            size="sm"
            aria-expanded={showAll}
            onClick={() => setShowAll((v) => !v)}
          >
            {showAll ? "Show fewer" : `Show all ${splits.length}`}
          </Button>
        </div>
      )}
      {trip.roomSplit && trip.rooms.length > 0 && (
        <RowLink
          to={tripPath(trip.id, "rooms")}
          title="People pay for their own room"
          note={`${plural(trip.rooms.length, "room")}. That’s on top of these.`}
        />
      )}
    </SectionCard>
  );
};

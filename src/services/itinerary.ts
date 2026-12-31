/**
 * A trip's itinerary plans, polls and locking, from BRDRS-BACKEND's
 * /group-trips/:id/itinerary and /group-trips/:id/polls routes.
 */
import { LIVE } from "@/config/env";
import { formatWeekdayDate, plural } from "@/components/format";
import { sameAmount, toISODate } from "@/lib/format";
import type { PlanInput, PollInput } from "@/lib/schemas/itinerary";
import { api } from "@/services/api/client";
import { endOfDay, toDay, tripUrl } from "@/services/trips";
import type {
  BrdrsOffering,
  Currency,
  LockMode,
  OfferingRef,
  Plan,
  PlanCategory,
  PlanStatus,
  Poll,
  PollKind,
  TripItineraryPart,
} from "@/types/trip";

/* ---------- Backend shapes ---------- */

type BackendCategory =
  | "FLIGHT"
  | "STAY"
  | "EXPERIENCE"
  | "FOOD"
  | "NIGHTLIFE"
  | "TRANSPORT"
  | "ESIM"
  | "SHOPPING"
  | "OTHER";

type BackendPlanStatus =
  "HELD" | "IN_POLL" | "NEEDS_APPROVAL" | "LOCKED" | "CANCELLED";

type BackendPaymentMode = "GROUP_WALLET" | "EACH_PERSON";

interface BackendPlan {
  id: string;
  day: number;
  date: string | null;
  time: string | null;
  title: string;
  category: BackendCategory;
  status: BackendPlanStatus;
  unitPrice: number | null;
  perPerson: boolean;
  /** The plan's total for everyone going to it. */
  amount: number;
  paymentMode: BackendPaymentMode;
  bookingRef: string | null;
  /** Who it's booked with, for a BRDRS offering. */
  sourceLabel: string | null;
  offeringId: string | null;
  pollId: string | null;
  holdExpiresAt: string | null;
  autoLock: boolean;
  going: number;
  /** Who's going to it. */
  attendees: { id: string; name: string }[];
  /** Locked as booked and paid outside BRDRS. */
  bookedElsewhere: boolean;
  bookedSpots: number;
  needsSpots: number;
}

interface BackendItinerary {
  days: { day: number; date: string }[];
  items: BackendPlan[];
  soloBookings: { count: number; forPeople: number };
  import: { fromTitle: string | null; plans: number; canUndo: boolean } | null;
}

interface BackendImportSource {
  id: string;
  title: string;
  destination: string;
  startDate: string | null;
  endDate: string | null;
  days: number | null;
  statusLabel: "Draft" | "Upcoming" | "Ongoing" | "Past";
  plans: number;
  booked: number;
  allUsed: boolean;
}

interface BackendImportPreview {
  source: {
    title: string;
    destination: string;
    own: boolean;
    ownerFirstName: string | null;
  };
  trip: {
    startDate: string | null;
    endDate: string | null;
    currency: Currency;
  };
  needsDates: boolean;
  days: {
    day: number;
    plans: {
      id: string;
      time: string | null;
      title: string;
      category: BackendCategory;
      perPerson: number;
      booking: {
        state: "BOOKED" | "NOT_BOOKED";
        label: string;
        note: string | null;
      };
    }[];
  }[];
  notImported: { privateNotes: number };
}

interface BackendPoll {
  id: string;
  title: string;
  type: "PLACES" | "DATES" | "OTHER";
  day: number;
  status: "OPEN" | "CLOSED";
  closesAt: string | null;
  /** Open, but its voting time has passed. */
  expired: boolean;
  autoAddWinner: boolean;
  createdBy: string;
  closedAt: string | null;
  voted: number;
  outOf: number;
  winningOptionId: string | null;
  options: {
    id: string;
    label: string;
    priceFrom: number | null;
    votes: number;
  }[];
}

interface BackendOffering {
  offeringId: string;
  vendorName: string;
  branchId: string;
  title: string;
  category: "FOOD" | "STAY" | "EXPERIENCE";
  summary: string | null;
  imageUrl: string | null;
  location: string;
  unitPrice: number;
  /** "PER_PERSON", "PER_NIGHT", "PER_PORTION" */
  priceUnit: string;
  perPerson: boolean;
  total: number;
  freeCancellationUntil: string | null;
  overApprovalLimit: boolean;
}

interface BackendLockPreview {
  bookings: {
    id: string;
    going: number;
    unitPrice: number | null;
    perPerson: boolean;
    amount: number;
    paymentMode: BackendPaymentMode;
    youApprove: boolean;
    blockedReason: string | null;
  }[];
  wallet: { available: number };
  checks: {
    key: "WALLET" | "RSVPS" | "PAYMENTS";
    status: "OK" | "WARN" | "FAIL";
    title: string;
    detail: string;
  }[];
  unpaid: unknown[];
  rsvps: { open: boolean; deadline: string | null; pending: unknown[] };
  modes: { key: "NOW" | "WHEN_ALL_PAID"; description: string }[];
}

interface BackendLockResult {
  locked: { itemId: string }[];
  failed: { itemId: string; title: string; reason: string }[];
  scheduled: string[];
  charged: number;
}

/* ---------- App shapes ---------- */

/** What to look for on BRDRS. */
export interface BrdrsSearch {
  query: string;
  /** The trip day it's for, from 1, for when free cancellation ends. */
  day?: number;
  time?: string;
  /** How many people the totals are for. */
  going?: number;
  /** Only near the trip's destination and cities. */
  nearTrip: boolean;
}

/** What locking a booking would cost, from the backend's own quote. */
export interface LockQuote {
  planId: string;
  going: number;
  /** Per person, or null when the price isn't per person. */
  pricePerPerson: number | null;
  amount: number;
  /** Charged to the wallet; otherwise split between the people going. */
  fromWallet: boolean;
  /** Over the approval limit, and you're the organizer who approves it. */
  youApprove: boolean;
  /** Why you can't lock it yourself, or null when you can. */
  blockedReason: string | null;
}

export interface LockCheck {
  id: "wallet" | "rsvps" | "payments";
  state: "done" | "attention" | "blocked";
  label: string;
  detail: string;
}

export interface LockPreview {
  quotes: LockQuote[];
  /** In the group wallet now, for bookings. */
  available: number;
  /** RSVPs and payments. The wallet check depends on what's picked. */
  checks: LockCheck[];
  modes: Record<LockMode, string>;
}

export interface LockResult {
  locked: number;
  scheduled: number;
  failed: { title: string; reason: string }[];
}

/** A solo itinerary of yours that can become a group trip. */
export interface ImportSource {
  id: string;
  title: string;
  destination: string;
  startDate: string | null;
  endDate: string | null;
  days: number | null;
  status: BackendImportSource["statusLabel"];
  plans: number;
  booked: number;
  /** It's over, so its plans have all happened. */
  allUsed: boolean;
}

/** Which itinerary to import: one of yours, or someone's share link. */
export type ImportFrom = { itineraryId: string } | { shareLink: string };

export interface ImportPlan {
  id: string;
  time: string | null;
  title: string;
  category: PlanCategory;
  /** What one person paid; 0 from someone else's link, which hides prices. */
  pricePerPerson: number;
  booked: boolean;
  /** "Booked · 1 room", "Not booked" */
  bookingLabel: string;
  bookingNote: string | null;
}

export interface ImportPreview {
  title: string;
  destination: string;
  /** Someone else's: prices and bookings don't come over. */
  sharedBy: string | null;
  startDate: string | null;
  endDate: string | null;
  currency: Currency;
  /** Oldest day first; some may have no plans. */
  days: { day: number; plans: ImportPlan[] }[];
  /** Notes only you see, which stay behind. */
  privateNotes: number;
}

export interface ImportInput {
  from: ImportFrom;
  name: string;
  startDate: string;
  endDate: string;
  planIds: string[];
  /** Plans the group votes on instead, starting with this one. */
  pollPlanIds: string[];
  budgetPerPerson: number | null;
}

export interface ImportResult {
  tripId: string;
  imported: number;
  /** Plans on days past the trip's new end. */
  skipped: number;
}

/* ---------- Mapping ---------- */

const CATEGORIES: Record<BackendCategory, PlanCategory> = {
  FLIGHT: "Flight",
  STAY: "Stay",
  EXPERIENCE: "Experience",
  FOOD: "Food",
  NIGHTLIFE: "Nightlife",
  TRANSPORT: "Transport",
  ESIM: "eSIM",
  SHOPPING: "Shopping",
  OTHER: "Other",
};

const BACKEND_CATEGORIES = Object.fromEntries(
  Object.entries(CATEGORIES).map(([backend, app]) => [app, backend]),
) as Record<PlanCategory, BackendCategory>;

const STATUSES: Record<Exclude<BackendPlanStatus, "CANCELLED">, PlanStatus> = {
  HELD: "held",
  IN_POLL: "in-poll",
  NEEDS_APPROVAL: "needs-approval",
  LOCKED: "locked",
};

const POLL_KINDS: Record<BackendPoll["type"], PollKind> = {
  PLACES: "places",
  DATES: "dates",
  OTHER: "other",
};

const BACKEND_POLL_KINDS = Object.fromEntries(
  Object.entries(POLL_KINDS).map(([backend, app]) => [app, backend]),
) as Record<PollKind, BackendPoll["type"]>;

const LOCK_MODES: Record<LockMode, "NOW" | "WHEN_ALL_PAID"> = {
  now: "NOW",
  auto: "WHEN_ALL_PAID",
};

const CHECK_STATES: Record<
  BackendLockPreview["checks"][number]["status"],
  LockCheck["state"]
> = { OK: "done", WARN: "attention", FAIL: "blocked" };

/** Day numbers to dates, from the itinerary's list of days. */
const dayDates = (days: BackendItinerary["days"]) =>
  new Map(days.map((d) => [d.day, toDay(d.date)]));

function toPlan(
  plan: BackendPlan & { status: keyof typeof STATUSES },
  dates: Map<number, string>,
): Plan {
  // A fixed price, like a room, is shared between the people going.
  const each = plan.perPerson
    ? (plan.unitPrice ?? 0)
    : plan.going
      ? plan.amount / plan.going
      : plan.amount;
  return {
    id: plan.id,
    date: plan.date ? toDay(plan.date) : (dates.get(plan.day) ?? ""),
    time: plan.time,
    title: plan.title,
    category: CATEGORIES[plan.category],
    pricePerPerson: each,
    total: plan.amount,
    going: plan.going,
    attendees: plan.attendees ?? [],
    bookedElsewhere: plan.bookedElsewhere ?? false,
    bookingRef: plan.bookingRef ?? undefined,
    status: STATUSES[plan.status],
    pollId: plan.pollId ?? undefined,
    autoLock: plan.autoLock,
    heldUntil: plan.holdExpiresAt ?? undefined,
    bookedSpots: plan.bookedSpots,
    needsSpots: plan.needsSpots,
    supplier: plan.offeringId ? (plan.sourceLabel ?? "BRDRS") : undefined,
    eachPays: plan.paymentMode === "EACH_PERSON",
  };
}

/** "PER_NIGHT" → "per night" */
const unitLabel = (offering: BackendOffering) =>
  offering.perPerson
    ? "per person"
    : offering.priceUnit.startsWith("PER_")
      ? offering.priceUnit.toLowerCase().replace(/_/g, " ")
      : "in all";

const toOffering = (offering: BackendOffering): BrdrsOffering => ({
  key: `${offering.offeringId}:${offering.branchId}`,
  offeringId: offering.offeringId,
  branchId: offering.branchId,
  title: offering.title,
  supplier: offering.vendorName,
  category: CATEGORIES[offering.category],
  summary: offering.summary,
  imageUrl: offering.imageUrl,
  location: offering.location,
  price: offering.unitPrice,
  perPerson: offering.perPerson,
  unit: unitLabel(offering),
  total: offering.total,
  freeCancellationUntil: offering.freeCancellationUntil
    ? toISODate(new Date(offering.freeCancellationUntil))
    : null,
  overApprovalLimit: offering.overApprovalLimit,
});

/** A poll option, from BRDRS or typed in. */
const toOptionBody = (
  option: { label: string; pricePerPerson?: number; offering?: OfferingRef },
  category?: BackendCategory,
) =>
  option.offering
    ? {
        // BRDRS fills in the price and location from the offering.
        label: option.label,
        offeringId: option.offering.offeringId,
        branchId: option.offering.branchId,
        category,
      }
    : {
        label: option.label,
        priceFrom: option.pricePerPerson ?? null,
        category,
      };

/** One of your own itineraries, or a share link pasted as is. */
const fromBody = (from: ImportFrom) =>
  "itineraryId" in from
    ? { itineraryId: from.itineraryId }
    : { shareToken: from.shareLink.trim() };

function toImportPreview(preview: BackendImportPreview): ImportPreview {
  const { source, trip } = preview;
  return {
    title: source.title,
    destination: source.destination,
    sharedBy: source.own ? null : (source.ownerFirstName ?? "someone"),
    // Itinerary dates are plain dates, sent as midnight UTC.
    startDate: trip.startDate && toDay(trip.startDate),
    endDate: trip.endDate && toDay(trip.endDate),
    currency: trip.currency,
    days: preview.days.map((d) => ({
      day: d.day,
      plans: d.plans.map((p) => ({
        id: p.id,
        time: p.time,
        title: p.title,
        category: CATEGORIES[p.category],
        pricePerPerson: p.perPerson,
        booked: p.booking.state === "BOOKED",
        bookingLabel: p.booking.label,
        bookingNote: p.booking.note,
      })),
    })),
    privateNotes: preview.notImported.privateNotes,
  };
}

function toPoll(
  poll: BackendPoll,
  plans: Plan[],
  dates: Map<number, string>,
): Poll {
  const plan = plans.find((p) => p.pollId === poll.id);
  const kind = POLL_KINDS[poll.type];
  // Dates polls put nothing on the itinerary, so their day means nothing.
  const addsPlan = !!plan || kind !== "dates";
  return {
    id: poll.id,
    question: poll.title,
    kind,
    date: addsPlan ? dates.get(poll.day) : undefined,
    addsPlan,
    createdBy: poll.createdBy,
    status: poll.status === "OPEN" ? "open" : "closed",
    closesOn: poll.closesAt ? toDay(poll.closesAt) : undefined,
    closedOn: poll.closedAt ? toDay(poll.closedAt) : undefined,
    votingEnded: poll.expired,
    autoAddWinner: poll.autoAddWinner,
    options: poll.options.map((o) => ({
      id: o.id,
      label: o.label,
      votes: o.votes,
      pricePerPerson: o.priceFrom ?? undefined,
    })),
    voted: poll.voted,
    voters: poll.outOf,
    planId: plan?.id,
    winnerId: poll.winningOptionId ?? undefined,
    winnerAdded: poll.status === "CLOSED" && !!plan,
  };
}

const isLive = (
  plan: BackendPlan,
): plan is BackendPlan & { status: keyof typeof STATUSES } =>
  plan.status !== "CANCELLED";

/* ---------- Requests ---------- */

const pollUrl = (tripId: string, pollId: string, path = "") =>
  tripUrl(tripId, `/polls/${encodeURIComponent(pollId)}${path}`);

const planUrl = (tripId: string, planId: string, path = "") =>
  tripUrl(tripId, `/itinerary/items/${encodeURIComponent(planId)}${path}`);

export const itineraryService = {
  get: async (tripId: string): Promise<TripItineraryPart> => {
    const [itinerary, { polls }] = await Promise.all([
      api.get<BackendItinerary>(tripUrl(tripId, "/itinerary")),
      api.get<{ polls: BackendPoll[] }>(tripUrl(tripId, "/polls")),
    ]);
    const dates = dayDates(itinerary.days);
    // Lapsed holds stay on the backend as cancelled plans.
    const plans = itinerary.items.filter(isLive).map((p) => toPlan(p, dates));
    return {
      plans,
      polls: polls.map((p) => toPoll(p, plans, dates)),
      itineraryImport: itinerary.import,
      soloBookings: {
        plans: itinerary.soloBookings.count,
        forPeople: itinerary.soloBookings.forPeople,
      },
    };
  },

  /** The organizer signs off a plan a co-organizer added over the limit. */
  approvePlan: async (tripId: string, planId: string) => {
    await api.post(planUrl(tripId, planId, "/approve"));
  },

  /** Your solo itineraries that haven't become a group trip yet. */
  importSources: async (): Promise<ImportSource[]> =>
    (
      await api.get<{ itineraries: BackendImportSource[] }>(
        "/group-trips/import/sources",
      )
    ).itineraries.map(({ statusLabel, ...source }) => ({
      ...source,
      startDate: source.startDate && toDay(source.startDate),
      endDate: source.endDate && toDay(source.endDate),
      status: statusLabel,
    })),

  /** What would come over. Changes nothing. */
  importPreview: async (from: ImportFrom) =>
    toImportPreview(
      await api.post<BackendImportPreview>(
        "/group-trips/import/preview",
        fromBody(from),
      ),
    ),

  /** Makes a draft trip with copies of the plans; the itinerary stays as is. */
  importItinerary: async (input: ImportInput): Promise<ImportResult> => {
    const result = await api.post<{
      tripId: string;
      imported: number;
      skippedOutsideDates: unknown[];
    }>("/group-trips/import", {
      ...fromBody(input.from),
      name: input.name,
      // Plain dates, like the trip's own.
      startDate: input.startDate,
      endDate: input.endDate,
      itemIds: input.planIds,
      pollItemIds: input.pollPlanIds,
      budgetPerPerson: input.budgetPerPerson,
      isDraft: true,
    });
    return {
      tripId: result.tripId,
      imported: result.imported,
      skipped: result.skippedOutsideDates.length,
    };
  },

  /** Takes the imported plans and polls off the trip. The trip stays. */
  undoImport: async (tripId: string) => {
    await api.post(tripUrl(tripId, "/import/undo"));
  },

  /**
   * Food, stays and experiences sold on BRDRS, in the trip's currency, one
   * row per location.
   */
  searchBrdrs: async (
    tripId: string,
    search: BrdrsSearch,
    signal?: AbortSignal,
  ): Promise<BrdrsOffering[]> =>
    (
      await api.get<{ items: BackendOffering[] }>(
        tripUrl(tripId, "/itinerary/search"),
        {
          query: {
            q: search.query.trim(),
            day: search.day,
            time: search.time,
            going: search.going,
            nearTrip: search.nearTrip,
            limit: 30,
          },
          signal,
        },
      )
    ).items.map(toOffering),

  addPlan: async (tripId: string, input: PlanInput) => {
    await api.post(tripUrl(tripId, "/itinerary/items"), {
      day: input.day,
      time: input.time,
      title: input.title,
      category: BACKEND_CATEGORIES[input.category],
      // A BRDRS offering brings its own price, which always wins. Its hold
      // lapses after 48 hours; typed-in plans are never held.
      ...(input.offering
        ? {
            offeringId: input.offering.offeringId,
            branchId: input.offering.branchId,
            holdSpots: input.holdSpots,
          }
        : { unitPrice: input.pricePerPerson, perPerson: true }),
      attendeeMemberIds: input.memberIds,
      paymentMode: input.eachPays ? "EACH_PERSON" : "GROUP_WALLET",
      // Locked straight away: nothing is held, approved or charged.
      alreadyBooked: !input.offering && input.alreadyBooked ? true : undefined,
      bookingRef: input.bookingRef || undefined,
    });
  },

  /**
   * Sends only what changed. A new price makes it a price per person, as the
   * form asks for one. Who's going is set with setAttendance.
   */
  updatePlan: async (tripId: string, plan: Plan, input: PlanInput) => {
    const changes: Record<string, unknown> = {};
    if (input.title !== plan.title) changes.title = input.title;
    if (input.category !== plan.category) {
      changes.category = BACKEND_CATEGORIES[input.category];
    }
    if (input.date !== plan.date) changes.day = input.day;
    if (input.time !== plan.time) changes.time = input.time;
    if (!sameAmount(input.pricePerPerson, plan.pricePerPerson)) {
      changes.unitPrice = input.pricePerPerson;
      changes.perPerson = true;
    }
    if (input.eachPays !== plan.eachPays) {
      changes.paymentMode = input.eachPays ? "EACH_PERSON" : "GROUP_WALLET";
    }
    if (!Object.keys(changes).length) return;
    await api.patch(planUrl(tripId, plan.id), changes);
  },

  /**
   * Whether these members are going to a plan: all of it, or none of it.
   * They must be going on the trip. Locked plans can't change.
   */
  setAttendance: async (
    tripId: string,
    planId: string,
    memberIds: string[],
    going: boolean,
  ) => {
    await api.put(planUrl(tripId, planId, "/attendance"), {
      going,
      memberIds,
    });
  },

  /** Removing a plan in a poll deletes the poll too. Locked plans can't be. */
  removePlan: async (tripId: string, planId: string) => {
    await api.delete(planUrl(tripId, planId));
  },

  /**
   * An open poll takes its plan with it. A closed one leaves the plan it
   * added.
   */
  deletePoll: async (tripId: string, pollId: string) => {
    await api.delete(pollUrl(tripId, pollId));
  },

  /** A poll without a day puts nothing on the itinerary, like a dates poll. */
  startPoll: async (tripId: string, input: PollInput) => {
    const category = BACKEND_CATEGORIES[input.category];
    await api.post(tripUrl(tripId, "/polls"), {
      title: input.question,
      type: BACKEND_POLL_KINDS[input.kind],
      addToItinerary: input.day !== undefined,
      day: input.day,
      time: input.time ?? null,
      closesAt: endOfDay(input.closesOn),
      options: input.options.map((o) => toOptionBody(o, category)),
      autoAddWinner: input.autoAddWinner,
    });
  },

  /**
   * Adds a choice to an open poll. Its plan's title and price range follow.
   * Fails with a 409 when the poll already has it.
   */
  addPollOption: async (
    tripId: string,
    pollId: string,
    option: {
      label: string;
      pricePerPerson?: number;
      offering?: OfferingRef;
      category?: PlanCategory;
    },
  ) => {
    await api.post(
      pollUrl(tripId, pollId, "/options"),
      toOptionBody(
        option,
        option.category && BACKEND_CATEGORIES[option.category],
      ),
    );
  },

  /** Without an option, the one with the most votes wins. */
  closePoll: async (tripId: string, pollId: string, optionId?: string) => {
    await api.post(pollUrl(tripId, pollId, "/close"), { optionId });
  },

  /** Resolves to how many people were reminded. */
  remindVoters: async (tripId: string, pollId: string) =>
    (await api.post<{ reminded: number }>(pollUrl(tripId, pollId, "/remind")))
      .reminded,

  lockPreview: async (
    tripId: string,
    planIds: string[],
  ): Promise<LockPreview> => {
    const preview = await api.get<BackendLockPreview>(
      tripUrl(tripId, "/itinerary/lock-preview"),
      { query: { itemIds: planIds.join(",") } },
    );
    const mode = (key: "NOW" | "WHEN_ALL_PAID") =>
      preview.modes.find((m) => m.key === key)?.description ?? "";
    const { rsvps } = preview;
    return {
      quotes: preview.bookings.map((b) => ({
        planId: b.id,
        going: b.going,
        pricePerPerson: b.perPerson ? b.unitPrice : null,
        amount: b.amount,
        fromWallet: b.paymentMode === "GROUP_WALLET",
        youApprove: b.youApprove,
        blockedReason: b.blockedReason,
      })),
      available: preview.wallet.available,
      checks: preview.checks
        .filter((c) => c.key !== "WALLET")
        .map((c) => ({
          id: c.key === "RSVPS" ? "rsvps" : "payments",
          state: CHECK_STATES[c.status],
          // "Paid up" there only means nobody is late.
          label:
            LIVE && c.key === "PAYMENTS" && c.status === "OK"
              ? "Nobody is late with a payment"
              : c.title,
          detail:
            LIVE && c.key === "PAYMENTS" && c.status === "OK"
              ? "They may still have payments to come"
              : LIVE && c.key === "RSVPS" && rsvps.open
                ? `${plural(rsvps.pending.length, "person hasn’t", "people haven’t")} said yes or no.${rsvps.deadline ? ` RSVPs close on ${formatWeekdayDate(toDay(rsvps.deadline)!)}.` : ""}`
                : c.detail,
        })),
      modes: {
        now:
          LIVE && !preview.unpaid.length
            ? "Paid from the group wallet right away. We book places on BRDRS. Anything you typed in, you book yourself."
            : mode("NOW"),
        auto: LIVE
          ? "Once everyone going has paid in full. A place on BRDRS could fill up before then."
          : mode("WHEN_ALL_PAID"),
      },
    };
  },

  lock: async (
    tripId: string,
    planIds: string[],
    mode: LockMode,
  ): Promise<LockResult> => {
    const result = await api.post<BackendLockResult>(
      tripUrl(tripId, "/itinerary/lock"),
      { itemIds: planIds, mode: LOCK_MODES[mode] },
    );
    return {
      locked: result.locked.length,
      scheduled: result.scheduled.length,
      failed: result.failed.map(({ title, reason }) => ({ title, reason })),
    };
  },
};

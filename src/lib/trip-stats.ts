import type {
  ActionItem,
  Member,
  Plan,
  ReadinessItem,
  Trip,
  TripBasics,
} from "@/types/trip";
import { daysUntil, formatShortDate } from "./format";

export type TripPhase = "draft" | "upcoming" | "ongoing" | "past" | "cancelled";

type Dated = Pick<TripBasics, "status" | "startDate" | "endDate">;

export function tripPhase(trip: Dated): TripPhase {
  if (trip.status === "draft") return "draft";
  if (trip.status === "cancelled") return "cancelled";
  if (trip.status === "settled") return "past";
  if (trip.endDate && daysUntil(trip.endDate) < 0) return "past";
  if (trip.startDate && daysUntil(trip.startDate) <= 0) return "ongoing";
  return "upcoming";
}

/** Not over yet: drafts, upcoming and ongoing trips. */
export function isActiveTrip(trip: Dated) {
  const phase = tripPhase(trip);
  return phase !== "past" && phase !== "cancelled";
}

export type InstallmentState = "collected" | "overdue" | "next" | "scheduled";

/**
 * The dates one person pays on. Whoever was added after a payment's day pays it
 * with the next one, so nobody is late the day they're invited. With no date
 * left, it's due when the trip starts.
 *
 * TODO(copy): our assumption, for BRDRS to confirm.
 * TODO(backend): count who's late the same way.
 */
export function paymentDatesFor(
  trip: Pick<Trip, "paymentSchedule" | "startDate">,
  member: Pick<Member, "addedAt">,
): { dueDate: string; amount: number }[] {
  const { addedAt } = member;
  const all = [...trip.paymentSchedule].sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate),
  );
  const missed = addedAt ? all.filter((d) => d.dueDate <= addedAt) : [];
  if (!addedAt || !missed.length) return all;
  const amount = missed.reduce((sum, d) => sum + d.amount, 0);
  const [next, ...later] = all.slice(missed.length);
  return next
    ? [{ ...next, amount: next.amount + amount }, ...later]
    : [{ dueDate: trip.startDate ?? addedAt, amount }];
}

/** An installment is collected once everyone who owes has paid that far. */
export function installmentStates(trip: Trip) {
  const payers = trip.members.filter((m) => memberOwedShare(trip, m) > 0);
  const sorted = [...trip.paymentSchedule].sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate),
  );
  let soFar = 0;
  let nextFound = false;
  return sorted.map((installment) => {
    soFar += installment.amount;
    const collected =
      payers.length > 0 &&
      payers.every(
        (m) =>
          m.paid >= scaleToShare(trip, m, soFar) ||
          // It moved to a later date for them.
          (m.addedAt !== null && installment.dueDate <= m.addedAt),
      );
    let state: InstallmentState = "collected";
    if (!collected) {
      if (daysUntil(installment.dueDate) < 0) state = "overdue";
      else {
        state = nextFound ? "scheduled" : "next";
        nextFound = true;
      }
    }
    return { installment, state };
  });
}

/**
 * What a member pays in all: their agreed share and their part of their
 * room. Excused members pay nothing, room included.
 */
export function memberShare(trip: Trip, member: Member) {
  if (member.exempt) return 0;
  return (member.share ?? trip.budgetPerPerson) + member.roomShare;
}

/** What they're expected to pay: nothing once they've declined. */
export const memberOwedShare = (trip: Trip, member: Member) =>
  member.rsvp === "declined" ? 0 : memberShare(trip, member);

/**
 * Schedule amounts are for the standard share (budgetPerPerson); a custom
 * share, or one with a room on top, pays the same schedule scaled to it.
 */
export function scaleToShare(trip: Trip, member: Member, amount: number) {
  if (!trip.budgetPerPerson) return amount;
  const scaled =
    (amount * memberOwedShare(trip, member)) / trip.budgetPerPerson;
  return Math.round(scaled * 100) / 100;
}

/**
 * What a member should have paid by now, as the backend counts it: the
 * instalments whose day has ended, scaled to their share. Without a
 * schedule, nothing is due until the trip starts, then all of it is.
 */
function dueSoFar(trip: Trip, member: Member) {
  const share = memberOwedShare(trip, member);
  if (share <= 0) return 0;
  if (!trip.paymentSchedule.length) {
    return trip.startDate && daysUntil(trip.startDate) <= 0 ? share : 0;
  }
  const due = paymentDatesFor(trip, member)
    .filter((item) => daysUntil(item.dueDate) < 0)
    .reduce((sum, item) => sum + item.amount, 0);
  return Math.min(share, scaleToShare(trip, member, due));
}

/** What they should have paid by now and haven't. */
export const memberOverdue = (trip: Trip, member: Member) =>
  Math.max(0, Math.round((dueSoFar(trip, member) - member.paid) * 100) / 100);

/** Members the wallet expects money from: going and not excused. */
export const requiredMembers = (trip: Trip) =>
  trip.members.filter((m) => m.rsvp === "going" && !m.exempt);

export const canChangeMoney = (trip: Trip) =>
  trip.myRole === "organizer" || trip.coOrganizersEditMoney;

/**
 * Who's coming, from the members, and the money figures from the backend:
 * they leave out people who declined and excused members.
 */
export function tripStats(trip: Trip) {
  const count = (rsvp: Member["rsvp"]) =>
    trip.members.filter((m) => m.rsvp === rsvp).length;
  return {
    total: trip.members.length,
    going: count("going"),
    maybe: count("maybe"),
    pending: count("pending"),
    ...trip.figures,
  };
}

const ACTION_TONES: Record<ReadinessItem["state"], ActionItem["tone"]> = {
  blocked: "danger",
  attention: "warning",
  done: "info",
};

/**
 * What needs doing: closing out an ended trip, what the backend's readiness
 * says (failures first), reported documents, then open polls.
 */
export function tripActionItems(trip: Trip): ActionItem[] {
  const items: ActionItem[] = [];
  const ended = tripPhase(trip) === "past";

  if (ended && !trip.settledAt && trip.status !== "draft") {
    items.push({
      id: "settle",
      title: "Trip ended · close it out",
      detail: "Refund what’s left and tell everyone it’s settled",
      tone: "warning",
      to: "settlement",
    });
  }

  const reported = trip.documents.flatMap((doc): ActionItem[] => {
    if (!doc.reported) return [];
    return [
      {
        id: `doc-reported-${doc.id}`,
        title: "Document reported",
        detail: doc.name,
        tone: "danger",
        to: "docs",
      },
    ];
  });

  for (const action of trip.readiness?.actions ?? []) {
    // Once the trip is over, settlement evens out who paid in less.
    if (ended && action.id === "payments") continue;
    items.push({
      id: `readiness-${action.id}`,
      title: action.label,
      detail: action.detail,
      tone: ACTION_TONES[action.state],
      to: action.to ?? "",
    });
  }

  for (const poll of trip.polls) {
    if (poll.status !== "open") continue;
    items.push({
      id: `poll-${poll.id}`,
      title: poll.closesOn
        ? `Poll closes ${formatShortDate(poll.closesOn)}`
        : "Poll is open",
      detail: `${poll.question} · ${poll.voted} of ${poll.voters} voted`,
      tone: "info",
      to: "itinerary",
    });
  }

  return [...items, ...reported];
}

/**
 * What a member still has to pay of their share, room included. People who
 * declined owe nothing.
 */
export function memberOwes(trip: Trip, member: Member) {
  return Math.max(
    0,
    Math.round((memberOwedShare(trip, member) - member.paid) * 100) / 100,
  );
}

const pollFor = (trip: Trip, plan: Plan) =>
  plan.pollId ? trip.polls.find((p) => p.id === plan.pollId) : undefined;

/** A plan in a poll shows the range of its options' prices. */
export function planPrice(trip: Trip, plan: Plan) {
  const poll = plan.status === "in-poll" ? pollFor(trip, plan) : undefined;
  const prices = (poll?.options ?? [])
    .map((o) => o.pricePerPerson)
    .filter((p): p is number => p !== undefined);
  if (!prices.length)
    return { min: plan.pricePerPerson, max: plan.pricePerPerson };
  return { min: Math.min(...prices), max: Math.max(...prices) };
}

/** Plans waiting to be locked: held, or held until the organizer approves. */
export const isLockable = (plan: Plan) =>
  plan.status === "held" || plan.status === "needs-approval";

export function bookingStats(trip: Trip) {
  return {
    total: trip.plans.length,
    locked: trip.plans.filter((p) => p.status === "locked").length,
    held: trip.plans.filter(isLockable),
  };
}

/** Hasn't said yes or no: no answer yet, or a maybe. */
export const isUnanswered = (member: Member) =>
  member.rsvp === "pending" || member.rsvp === "maybe";

/** Who a reminder of this kind is for, besides you. */
export const reminderCandidates = (trip: Trip, kind: "payment" | "rsvp") =>
  trip.members.filter(
    (m) =>
      !m.isYou && (kind === "rsvp" ? isUnanswered(m) : memberOwes(trip, m) > 0),
  );

import type {
  ActionItem,
  Installment,
  Member,
  Plan,
  PlanStatus,
  ReadinessItem,
  Trip,
  TripBasics,
} from "@/types/trip";
import {
  daysUntil,
  formatMoney,
  formatShortDate,
  formatWeekdayDate,
  plural,
  shortName,
} from "./format";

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

/** An installment is collected once everyone going has paid that far. */
export function installmentStates(trip: Trip) {
  const payers = requiredMembers(trip).filter((m) => memberShare(trip, m) > 0);
  const sorted = [...trip.paymentSchedule].sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate),
  );
  let soFar = 0;
  let nextFound = false;
  return sorted.map((installment) => {
    soFar += installment.amount;
    const collected =
      payers.length > 0 &&
      payers.every((m) => m.paid >= scaleToShare(trip, m, soFar));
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
 * What each member should have paid by now, and the date it fell due. People
 * have until the end of the due date.
 */
function amountDueSoFar(schedule: Installment[]) {
  const due = schedule.filter((item) => daysUntil(item.dueDate) < 0);
  const latest = due
    .map((item) => item.dueDate)
    .sort()
    .at(-1);
  return {
    amount: due.reduce((sum, item) => sum + item.amount, 0),
    dueDate: latest ?? null,
  };
}

export function memberShare(trip: Trip, member: Member) {
  if (member.exempt) return 0;
  return member.share ?? trip.budgetPerPerson;
}

/**
 * Schedule amounts are for the standard share (budgetPerPerson); a custom
 * share pays the same schedule scaled to its size.
 */
function scaleToShare(trip: Trip, member: Member, amount: number) {
  if (!trip.budgetPerPerson) return amount;
  const scaled = (amount * memberShare(trip, member)) / trip.budgetPerPerson;
  return Math.round(scaled * 100) / 100;
}

export function memberOverdue(trip: Trip, member: Member) {
  if (member.rsvp !== "going" || member.exempt) return 0;
  const { amount } = amountDueSoFar(trip.paymentSchedule);
  return Math.max(0, scaleToShare(trip, member, amount) - member.paid);
}

/** Members the wallet expects money from: going and not excused. */
export const requiredMembers = (trip: Trip) =>
  trip.members.filter((m) => m.rsvp === "going" && !m.exempt);

export const canChangeMoney = (trip: Trip) =>
  trip.myRole === "organizer" || trip.coOrganizersEditMoney;

export function tripStats(trip: Trip) {
  const going = trip.members.filter((m) => m.rsvp === "going");
  const count = (rsvp: Member["rsvp"]) =>
    trip.members.filter((m) => m.rsvp === rsvp).length;
  // Everyone's share, whatever their RSVP: how the backend counts it too.
  const target = trip.members.reduce((sum, m) => sum + memberShare(trip, m), 0);
  const collected = trip.members.reduce((sum, m) => sum + m.paid, 0);
  const overdueMembers = trip.members.filter((m) => memberOverdue(trip, m) > 0);

  return {
    total: trip.members.length,
    going: going.length,
    maybe: count("maybe"),
    pending: count("pending"),
    collected,
    target,
    collectedPercent: target ? Math.round((collected / target) * 100) : 0,
    overdueMembers,
    overdueAmount: overdueMembers.reduce(
      (sum, m) => sum + memberOverdue(trip, m),
      0,
    ),
  };
}

/** Join requests and overdue payments first, then everything else. */
export function tripActionItems(trip: Trip): ActionItem[] {
  const items: ActionItem[] = [];
  const requests = trip.joinRequests;
  const ended = tripPhase(trip) === "past";

  if (ended && !trip.settledAt && trip.status !== "draft") {
    items.push({
      id: "settle",
      title: "Trip ended · close it out",
      detail: "Refund what's left and tell everyone it's settled",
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

  if (requests.length) {
    const names = requests.map((r) => shortName(r.name));
    const who =
      names.length <= 2
        ? names.join(" and ")
        : `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
    items.push({
      id: "join-requests",
      title: plural(requests.length, "join request"),
      detail: `${who} asked to join`,
      tone: "warning",
      to: "members",
    });
  }

  const { dueDate } = amountDueSoFar(trip.paymentSchedule);
  // Once the trip is over, settlement evens out who paid in less.
  for (const member of ended ? [] : trip.members) {
    const overdue = memberOverdue(trip, member);
    if (!overdue) continue;
    const parts = [formatMoney(overdue, trip.currency)];
    if (dueDate) parts.push(`due ${formatShortDate(dueDate)}`);
    items.push({
      id: `overdue-${member.id}`,
      title: `${shortName(member.name)} is overdue`,
      detail: parts.join(" · "),
      tone: "danger",
      to: "members?tab=not-paid",
    });
  }

  for (const poll of trip.polls) {
    if (poll.status !== "open") continue;
    items.push({
      id: `poll-${poll.id}`,
      title: poll.closesOn
        ? `Poll closes ${formatShortDate(poll.closesOn)}`
        : "Poll is open",
      detail: `${poll.question} · ${poll.voted} of ${tripStats(trip).going} voted`,
      tone: "info",
      to: "itinerary",
    });
  }

  return [...items, ...reported];
}

/** Checks before locking bookings; none until someone else is on the trip. */
export function tripReadiness(trip: Trip): ReadinessItem[] {
  if (trip.members.length <= 1) return [];
  const stats = tripStats(trip);
  const rsvps = [
    `${stats.going} going`,
    `${stats.maybe} maybe`,
    `${stats.pending} pending`,
  ].join(" · ");
  const deadline = trip.rsvpDeadline
    ? ` — ${daysUntil(trip.rsvpDeadline) < 0 ? "closed" : "closes"} ${formatWeekdayDate(trip.rsvpDeadline)}`
    : "";

  const payers = requiredMembers(trip).filter((m) => memberShare(trip, m) > 0);
  const paid = payers.filter((m) => memberOwes(trip, m) === 0).length;
  const overdue = stats.overdueMembers;
  let contributions = "Nobody going has to pay in yet";
  if (payers.length) {
    contributions = `${paid} of ${plural(payers.length, "going member")} fully paid`;
    if (overdue.length === 1) {
      contributions += ` · ${shortName(overdue[0].name)} is overdue`;
    } else if (overdue.length) {
      contributions += ` · ${overdue.length} are overdue`;
    }
  }

  return [
    {
      id: "rsvps",
      label: "RSVPs confirmed",
      detail: rsvps + deadline,
      state: stats.maybe || stats.pending ? "attention" : "done",
    },
    {
      id: "contributions",
      label: "Contributions paid",
      detail: contributions,
      state: overdue.length
        ? "blocked"
        : payers.length && paid === payers.length
          ? "done"
          : "attention",
    },
  ];
}

/** What a going member still has to pay of their share. */
export function memberOwes(trip: Trip, member: Member) {
  if (member.rsvp !== "going" || member.exempt) return 0;
  return Math.max(0, memberShare(trip, member) - member.paid);
}

export type PlanDisplayStatus = PlanStatus | "needs-approval";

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

export function planTitle(trip: Trip, plan: Plan) {
  const poll = plan.status === "in-poll" ? pollFor(trip, plan) : undefined;
  if (!poll) return plan.title;
  return `${plan.title} — ${poll.options.map((o) => o.label).join(" or ")}`;
}

export const planNeedsApproval = (trip: Trip, plan: Plan) =>
  plan.status === "held" &&
  !!trip.approvalThreshold &&
  plan.pricePerPerson > trip.approvalThreshold;

export const planDisplayStatus = (trip: Trip, plan: Plan): PlanDisplayStatus =>
  planNeedsApproval(trip, plan) ? "needs-approval" : plan.status;

/** What locking the plan charges the group wallet. */
export const planTotal = (plan: Plan) => plan.pricePerPerson * plan.going;

export function bookingStats(trip: Trip) {
  return {
    total: trip.plans.length,
    locked: trip.plans.filter((p) => p.status === "locked").length,
    held: trip.plans.filter((p) => p.status === "held"),
  };
}

/**
 * When "wait for everyone" would lock: the next payment due date, or the
 * RSVP deadline if no payment is still to come.
 */
export function autoLockDate(trip: Trip) {
  const next = installmentStates(trip).find((s) => s.state === "next");
  if (next) return next.installment.dueDate;
  if (trip.rsvpDeadline && daysUntil(trip.rsvpDeadline) >= 0) {
    return trip.rsvpDeadline;
  }
  return null;
}

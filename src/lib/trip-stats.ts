import type {
  ActionItem,
  Installment,
  Member,
  Plan,
  PlanStatus,
  Trip,
} from "@/types/trip";
import {
  daysUntil,
  formatNaira,
  formatShortDate,
  plural,
  shortName,
} from "./format";

export type TripPhase = "draft" | "upcoming" | "ongoing" | "past";

export function tripPhase(trip: Trip): TripPhase {
  if (trip.status === "draft") return "draft";
  if (trip.status === "settled") return "past";
  if (trip.endDate && daysUntil(trip.endDate) < 0) return "past";
  if (trip.startDate && daysUntil(trip.startDate) <= 0) return "ongoing";
  return "upcoming";
}

/** Not over yet: drafts, upcoming and ongoing trips. */
export const isActiveTrip = (trip: Trip) => tripPhase(trip) !== "past";

export type InstallmentState = "collected" | "next" | "scheduled";

/** Installments due on or before today count as collected. */
export function installmentStates(schedule: Installment[]) {
  const sorted = [...schedule].sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate),
  );
  let nextFound = false;
  return sorted.map((installment) => {
    let state: InstallmentState = "collected";
    if (daysUntil(installment.dueDate) > 0) {
      state = nextFound ? "scheduled" : "next";
      nextFound = true;
    }
    return { installment, state };
  });
}

/** What each member should have paid by today, and the date it fell due. */
function amountDueSoFar(schedule: Installment[]) {
  const due = schedule.filter((item) => daysUntil(item.dueDate) <= 0);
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
  if (trip.wallet?.mode === "custom" && member.share !== undefined) {
    return member.share;
  }
  return trip.budgetPerPerson;
}

/**
 * Schedule amounts are for the standard share (budgetPerPerson); a custom
 * share pays the same schedule scaled to its size.
 */
function scaleToShare(trip: Trip, member: Member, amount: number) {
  if (!trip.budgetPerPerson) return amount;
  return Math.round(
    (amount * memberShare(trip, member)) / trip.budgetPerPerson,
  );
}

/** When the last installment fell due, if one has. */
export const lastDueDate = (trip: Trip) =>
  amountDueSoFar(trip.paymentSchedule).dueDate;

export function memberOverdue(trip: Trip, member: Member) {
  if (member.rsvp !== "going" || member.exempt) return 0;
  const { amount } = amountDueSoFar(trip.paymentSchedule);
  return Math.max(0, scaleToShare(trip, member, amount) - member.paid);
}

/** The next upcoming installment this member still owes money toward. */
export function memberNextDue(trip: Trip, member: Member) {
  if (member.rsvp !== "going" || member.exempt) return null;
  const sorted = [...trip.paymentSchedule].sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate),
  );
  let cumulative = 0;
  for (const item of sorted) {
    cumulative += item.amount;
    const owed = scaleToShare(trip, member, cumulative) - member.paid;
    if (owed > 0 && daysUntil(item.dueDate) > 0) {
      return {
        amount: Math.min(owed, scaleToShare(trip, member, item.amount)),
        dueDate: item.dueDate,
      };
    }
  }
  return null;
}

/** Members the wallet expects money from: going and not excused. */
export const requiredMembers = (trip: Trip) =>
  trip.members.filter((m) => m.rsvp === "going" && !m.exempt);

export function tripStats(trip: Trip) {
  const going = trip.members.filter((m) => m.rsvp === "going");
  const count = (rsvp: Member["rsvp"]) =>
    trip.members.filter((m) => m.rsvp === rsvp).length;
  const target = going.reduce((sum, m) => sum + memberShare(trip, m), 0);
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

  if (ended && !trip.settlement.closedAt && trip.status !== "draft") {
    items.push({
      id: "settle",
      title: "Trip ended · close it out",
      detail: "Settle balances and send everyone their statement",
      tone: "warning",
      to: "settlement",
    });
  }

  const reported = trip.documents.flatMap((doc): ActionItem[] => {
    if (!doc.report) return [];
    const by = trip.members.find((m) => m.id === doc.report?.by);
    return [
      {
        id: `doc-reported-${doc.id}`,
        title: "Document reported",
        detail: `${doc.name}${by ? ` · by ${shortName(by.name)}` : ""}`,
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
    const parts = [formatNaira(overdue)];
    if (dueDate) parts.push(`due ${formatShortDate(dueDate)}`);
    parts.push(`${plural(member.remindersSent, "reminder")} sent`);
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

  return [...items, ...reported, ...trip.actionItems];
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
  trip.approvalThreshold > 0 &&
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
  const next = installmentStates(trip.paymentSchedule).find(
    (s) => s.state === "next",
  );
  if (next) return next.installment.dueDate;
  if (trip.rsvpDeadline && daysUntil(trip.rsvpDeadline) >= 0) {
    return trip.rsvpDeadline;
  }
  return null;
}

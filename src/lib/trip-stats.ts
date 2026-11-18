import type { ActionItem, Installment, Member, Trip } from "@/types/trip";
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

export const memberShare = (trip: Trip, member: Member) =>
  member.exempt ? 0 : trip.budgetPerPerson;

export function memberOverdue(trip: Trip, member: Member) {
  if (member.rsvp !== "going" || member.exempt) return 0;
  const { amount } = amountDueSoFar(trip.paymentSchedule);
  return Math.max(0, amount - member.paid);
}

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
  for (const member of trip.members) {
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

  return [...items, ...trip.actionItems];
}

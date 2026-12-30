/* Payments person by person, refunds, co-organisers' permissions and copying a trip.
   TODO(backend): these routes don't exist in BRDRS-BACKEND yet. The practice server answers them, so its data/organizer.mjs
   shows what each one takes and gives. Without them the pages still show what the trip itself says, and saving fails out loud. */
import { ApiError, api } from "@/services/api/client";
import { toDay, tripUrl } from "@/services/trips";
import { depositOf } from "@/lib/schemas/trip";
import { memberShare, paymentDatesFor, tripPhase } from "@/lib/trip-stats";
import { tripDays } from "@/lib/itinerary";
import type { Trip } from "@/types/trip";
import hammock from "./media/hammock.jpg";
import { today } from "./lib";
import type { Can, Due, GroupTrip, Person } from "./types";

interface ApiPayments {
  people: {
    memberId: string;
    /** Their own dates; empty when they follow the group's. */
    dues: { dueDate: string; amount: number }[];
    inParts: boolean;
    bank: {
      amount: number;
      sentAt: string;
      state: "WAITING" | "RETURNED";
      reason: string | null;
    } | null;
    history: { paidAt: string; amount: number; method: string }[];
    droppedOut: { at: string; note: string | null } | null;
    refund: { amount: number; at: string; state: "SENT" | "STUCK" } | null;
    permissions: Can[] | null;
  }[];
  bookings: {
    id: string;
    title: string;
    amount: number;
    paid: number;
    /** What the business gives back if it's called off today. */
    returnable: number;
    note: string;
  }[];
  /** Taken from the wallet so far. */
  serviceFee: number;
  cancelled: { at: string; reason: string | null } | null;
  reviews: { askedAt: string; done: string[] } | null;
}
export type Payments = ApiPayments;

const at = (tripId: string, memberId: string, path = "") =>
  tripUrl(tripId, `/members/${encodeURIComponent(memberId)}${path}`);

export type Cover = "offer" | "share" | "wait";
export type CopyPart =
  "plan" | "people" | "rooms" | "payments" | "docs" | "team";
const PARTS: Record<CopyPart, string> = {
  plan: "PLAN",
  people: "PEOPLE",
  rooms: "ROOMS",
  payments: "PAYMENT_DATES",
  docs: "CHECKLIST",
  team: "CO_ORGANIZERS",
};

export const groupsService = {
  /** Null when the backend can't say, so the trip's own figures are used. */
  payments: (tripId: string): Promise<Payments | null> =>
    api.get<ApiPayments>(tripUrl(tripId, "/payments")).catch((error) => {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }),
  record: (
    tripId: string,
    memberId: string,
    p: { amount: number; how: string; on: string },
  ) =>
    api.post(tripUrl(tripId, "/payments"), {
      memberId,
      amount: p.amount,
      method: p.how,
      paidOn: p.on,
    }),
  setDues: (tripId: string, memberId: string, dues: Due[], inParts: boolean) =>
    api.put(at(tripId, memberId, "/dues"), {
      dues: dues.map((d) => ({ dueDate: d.on, amount: d.amount })),
      inParts,
    }),
  refund: (
    tripId: string,
    memberId: string,
    r: { amount: number; cover: Cover; note: string },
  ) =>
    api.post(at(tripId, memberId, "/refund"), {
      amount: r.amount,
      cover: r.cover.toUpperCase(),
      message: r.note || undefined,
    }),
  allow: (tripId: string, memberId: string, permissions: Can[]) =>
    api.patch(at(tripId, memberId), { permissions }),
  handOver: (tripId: string, memberId: string) =>
    api.post(tripUrl(tripId, "/hand-over"), { memberId }),
  askReviews: (tripId: string, bookingIds: string[]) =>
    api.post(tripUrl(tripId, "/reviews/ask"), { bookingIds }),
  copy: (
    tripId: string,
    c: { name: string; start: string; include: CopyPart[] },
  ) =>
    api.post<{ id: string }>(tripUrl(tripId, "/copy"), {
      name: c.name,
      startDate: c.start,
      include: c.include.map((p) => PARTS[p]),
    }),
};

const cents = (n: number) => Math.round(n * 100) / 100;

/** The trip these pages show, from the one the rest of the portal has loaded. */
export function fromTrip(t: Trip, pay: Payments | null): GroupTrip {
  const start = t.startDate ?? today(),
    phase = tripPhase(t);
  const people = t.members.map((m): Person => {
    const p = pay?.people.find((x) => x.memberId === m.id),
      share = memberShare(t, m),
      scale = t.budgetPerPerson ? share / t.budgetPerPerson : 1;
    const dues: Due[] = p?.dues.length
      ? p.dues.map((d) => ({ on: toDay(d.dueDate), amount: d.amount }))
      : t.paymentSchedule.length
        ? paymentDatesFor(t, m).map((d) => ({
            on: d.dueDate,
            amount: cents(d.amount * scale),
          }))
        : // Nothing is due before the trip until the wallet has dates.
          [{ on: start, amount: share }];
    const reminded = t.reminders
      .filter((r) => r.kind === "payment" && r.memberIds.includes(m.id))
      .map((r) => toDay(r.lastSentAt ?? r.sentAt))
      .sort()
      .at(-1);
    return {
      id: m.id,
      name: m.name,
      contact: m.email ?? m.phone ?? "the BRDRS app",
      role:
        m.role === "organizer"
          ? "organiser"
          : m.role === "co-organizer"
            ? "co"
            : "member",
      you: m.isYou,
      exempt: m.exempt,
      share,
      paid: m.paid,
      dues: dues.sort((a, b) => a.on.localeCompare(b.on)),
      onPlan: p?.inParts,
      bank: p?.bank
        ? {
            amount: p.bank.amount,
            sent: toDay(p.bank.sentAt),
            state: p.bank.state === "WAITING" ? "waiting" : "returned",
            why: p.bank.reason ?? undefined,
          }
        : undefined,
      history: (p?.history ?? []).map((h) => ({
        on: toDay(h.paidAt),
        amount: h.amount,
        how: h.method,
      })),
      reminded,
      out:
        m.rsvp === "declined"
          ? {
              on: toDay(p?.droppedOut?.at ?? m.lastActiveAt ?? today()),
              said: p?.droppedOut?.note ?? undefined,
            }
          : undefined,
      refund: p?.refund
        ? {
            amount: p.refund.amount,
            on: toDay(p.refund.at),
            state: p.refund.state === "STUCK" ? "stuck" : "sent",
          }
        : undefined,
      can:
        m.role === "co-organizer"
          ? (p?.permissions ?? ["invite", "plan", "money", "remind"])
          : undefined,
    };
  });
  // Someone asked to help who hasn't answered isn't helping yet.
  const quiet = new Set(
    t.members
      .filter(
        (m) =>
          m.role === "co-organizer" && m.rsvp === "pending" && !m.lastActiveAt,
      )
      .map((m) => m.id),
  );
  return {
    id: t.id,
    name: t.name,
    place: t.destination ?? "",
    start,
    end: t.endDate ?? start,
    status:
      phase === "cancelled"
        ? "cancelled"
        : phase === "past"
          ? "finished"
          : t.status === "locked"
            ? "locked"
            : "collecting",
    keeps: t.depositBack === false ? depositOf(t)?.amount : undefined,
    currency: t.currency,
    img: t.coverImageUrl ?? hammock,
    people: people.map((p) =>
      quiet.has(p.id) ? { ...p, role: "member" as const } : p,
    ),
    costs:
      pay?.bookings.map((b) => ({
        id: b.id,
        title: b.title,
        amount: b.amount,
        paid: b.paid,
        back: b.returnable,
        note: b.note,
      })) ??
      t.plans
        .filter(
          (p) => p.status === "locked" && !p.eachPays && !p.bookedElsewhere,
        )
        .map((p) => ({
          id: p.id,
          title: p.title,
          amount: p.total,
          paid: p.total,
          back: 0,
          note: "Ask them what they give back",
        })),
    fee: pay?.serviceFee ?? 0,
    autoRemind: t.wallet?.autoReminders ?? false,
    noDates: !t.wallet || !t.paymentSchedule.length,
    asked: people
      .filter((p) => quiet.has(p.id))
      .map((p) => ({
        id: p.id,
        name: p.name,
        contact: p.contact,
        can: p.can ?? [],
      })),
    cancelled:
      phase === "cancelled"
        ? {
            on: toDay(pay?.cancelled?.at ?? today()),
            why: pay?.cancelled?.reason ?? "",
          }
        : undefined,
    thanks: thanksOf(t),
    reviews: pay?.reviews
      ? { asked: toDay(pay.reviews.askedAt), done: pay.reviews.done }
      : undefined,
    returned: !!t.settledAt,
    cash: t.walletCash,
    plan: tripDays(t)
      .map((date, i) => ({
        day: `Day ${i + 1}`,
        plans: t.plans.filter((p) => p.date === date).map((p) => p.title),
      }))
      .filter((d) => d.plans.length),
    jobs: t.checklist.map((c) => c.text),
  };
}
/** A thank-you is an announcement sent once everyone is home. */
const thanksOf = (t: Trip) => {
  const said = t.chat?.messages.findLast(
    (m) => m.announcement && t.endDate && toDay(m.at) > t.endDate && m.text,
  );
  return said && { on: toDay(said.at), text: said.text };
};

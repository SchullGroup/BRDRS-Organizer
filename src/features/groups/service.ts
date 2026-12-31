/* Payments person by person, refunds, co-organisers' permissions, templates and copying a trip. */
import { LIVE } from "@/config/env";
import { ApiError, api } from "@/services/api/client";
import { toDay, tripUrl } from "@/services/trips";
import { depositOf } from "@/lib/schemas/trip";
import { memberShare, paymentDatesFor, tripPhase } from "@/lib/trip-stats";
import { tripDays } from "@/lib/itinerary";
import type { Trip } from "@/types/trip";
import hammock from "./media/hammock.jpg";
import { today } from "./lib";
import type {
  Can,
  Due,
  Gap,
  GroupTrip,
  Person,
  Refund,
  Template,
} from "./types";

interface ApiPayments {
  people: {
    memberId: string;
    /** Their own dates; empty when they follow the group's. */
    dues: { dueDate: string; amount: number }[];
    /** What they pay and when, whoever's dates they follow. */
    dates?: { dueDate: string; amount: number }[];
    heldInCash?: number;
    waived?: { at: string; amount: number; reason: string | null }[];
    inParts: boolean;
    bank: {
      amount: number;
      sentAt: string;
      state: "WAITING" | "RETURNED";
      reason: string | null;
    } | null;
    history: {
      id?: string;
      paidAt: string;
      amount: number;
      method: string;
      outsideBrdrs?: boolean;
      bankedAt?: string | null;
    }[];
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
interface ApiRefund {
  id: string;
  memberId: string | null;
  name: string;
  amount: number;
  status: "PENDING" | "SENT" | "STUCK" | "WAITING";
  byHand: boolean;
  why: string | null;
  createdAt: string;
  sentAt: string | null;
}
interface ApiGap {
  id: string;
  name: string;
  amount: number;
  status: "OPEN" | "ASKED" | "OFFERED" | "COVERED" | "CLOSED";
  asks: { status: "PENDING" | "ACCEPTED" | "DECLINED" }[];
}
export type Payments = ApiPayments & { refunds?: Refund[]; gaps?: Gap[] };

const GAP: Partial<Record<ApiGap["status"], Gap["state"]>> = {
  OPEN: "open",
  ASKED: "asked",
  OFFERED: "offered",
};
/** Only the ones nobody has covered yet. */
const toGaps = (g: ApiGap): Gap[] => {
  const state = GAP[g.status],
    count = (status: string) =>
      g.asks.filter((a) => a.status === status).length;
  return state
    ? [
        {
          id: g.id,
          name: g.name,
          amount: g.amount,
          state,
          yes: count("ACCEPTED"),
          toAnswer: count("PENDING"),
        },
      ]
    : [];
};

const toRefund = (r: ApiRefund): Refund => ({
  id: r.id,
  person: r.memberId ?? "",
  name: r.name,
  amount: r.amount,
  state:
    r.status === "PENDING"
      ? r.byHand
        ? "hand"
        : "coming"
      : r.status === "WAITING"
        ? "short"
        : r.status === "STUCK"
          ? "stuck"
          : "sent",
  why: r.why ?? undefined,
  on: toDay(r.sentAt ?? r.createdAt),
});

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
  /** Null when there's nothing to see, or it isn't yours to see: the trip's own figures are used. */
  payments: async (tripId: string): Promise<Payments | null> => {
    try {
      const [payments, refunds, gaps] = await Promise.all([
        api.get<ApiPayments>(tripUrl(tripId, "/payments")),
        LIVE ? api.get<ApiRefund[]>(tripUrl(tripId, "/refunds")) : undefined,
        LIVE ? api.get<ApiGap[]>(tripUrl(tripId, "/gaps")) : undefined,
      ]);
      // An agreed refund of nothing is kept as a record; there's nothing to follow.
      return {
        ...payments,
        refunds: refunds?.filter((r) => r.amount > 0).map(toRefund),
        gaps: gaps?.flatMap(toGaps),
      };
    } catch (error) {
      if (error instanceof ApiError && [403, 404].includes(error.status))
        return null;
      throw error;
    }
  },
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
  unrecord: (tripId: string, paymentId: string) =>
    api.delete(tripUrl(tripId, `/payments/${encodeURIComponent(paymentId)}`)),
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
  retryRefund: async (tripId: string, id: string, toWallet: boolean) => {
    const r = await api.post<ApiRefund>(
      tripUrl(tripId, `/refunds/${encodeURIComponent(id)}/retry`),
      { to: toWallet ? "WALLET" : "ORIGINAL" },
    );
    if (r.status === "STUCK")
      throw new ApiError(`It didn’t go through again. ${r.why ?? ""}`, 409);
  },
  cover: (tripId: string, gap: string, how: "SHARE" | "COVER" | "OFFER") =>
    api.post(tripUrl(tripId, `/gaps/${encodeURIComponent(gap)}`), { how }),
  handedBack: (tripId: string, id: string) =>
    api.post(tripUrl(tripId, `/refunds/${encodeURIComponent(id)}/handed-back`)),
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
    api.post<{ id: string; paymentDates?: boolean }>(tripUrl(tripId, "/copy"), {
      name: c.name,
      startDate: c.start,
      include: c.include.map((p) => PARTS[p]),
    }),
  templates: async () => (await api.get<Template[]>(TEMPLATES)).map(withPhoto),
  saveTemplate: async (t: Template) =>
    withPhoto(await api.post<Template>(TEMPLATES, toTemplate(t))),
  dropTemplate: (id: string) =>
    api.delete(`${TEMPLATES}/${encodeURIComponent(id)}`),
};

const TEMPLATES = "/group-trips/templates";
const withPhoto = (t: Template): Template => ({ ...t, img: t.img || hammock });
/** What a saved template may hold. The rest of a very long plan is left behind. */
const toTemplate = (t: Template) => ({
  name: t.name,
  note: t.note,
  // Our own stand-in photo has no address of its own.
  img: t.img.startsWith("https:") ? t.img : undefined,
  each: t.each || undefined,
  currency: t.currency,
  people: t.people,
  days: t.days.slice(0, 60).map((d) => ({
    day: d.day.slice(0, 120),
    plans: d.plans.slice(0, 30).map((p) => p.slice(0, 200)),
  })),
  payments: t.payments.slice(0, 36),
  jobs: t.jobs.slice(0, 100),
});

const isBefore = (a?: { at: string } | null, b?: { at: string } | null) =>
  !!a && !!b && a.at < b.at;
const cents = (n: number) => Math.round(n * 100) / 100;

/** The trip these pages show, from the one the rest of the portal has loaded. */
export function fromTrip(t: Trip, pay: Payments | null): GroupTrip {
  const start = t.startDate ?? today(),
    phase = tripPhase(t),
    /** Called off or closed, so everyone may have something coming back. */
    gone = phase === "cancelled" || !!t.settledAt;
  const people = t.members.map((m): Person => {
    const p = pay?.people.find((x) => x.memberId === m.id),
      share = m.standing ? 0 : memberShare(t, m),
      scale = t.budgetPerPerson ? share / t.budgetPerPerson : 1;
    const own = p?.dates?.length ? p.dates : p?.dues;
    const dues: Due[] = m.standing
      ? []
      : own?.length
        ? own.map((d) => ({ on: toDay(d.dueDate), amount: d.amount }))
        : t.paymentSchedule.length
          ? paymentDatesFor(t, m).map((d) => ({
              on: d.dueDate,
              amount: cents(d.amount * scale),
            }))
          : // Nothing is due before the trip until the wallet has dates.
            [{ on: start, amount: share }];
    // Someone who came back keeps the record of what they were sent when they left.
    const refund =
      LIVE &&
      !gone &&
      (m.rsvp !== "declined" || isBefore(p?.refund, p?.droppedOut))
        ? null
        : p?.refund;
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
      cash: p?.heldInCash,
      waived: p?.waived?.map((w) => ({
        on: toDay(w.at),
        amount: w.amount,
        why: w.reason ?? undefined,
      })),
      history: (p?.history ?? []).map((h) => ({
        undo: h.outsideBrdrs && !h.bankedAt ? h.id : undefined,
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
      refund: refund
        ? {
            amount: refund.amount,
            on: toDay(refund.at),
            state: refund.state === "STUCK" ? "stuck" : "sent",
          }
        : undefined,
      can:
        m.role === "co-organizer"
          ? (m.can ?? p?.permissions ?? ["invite", "plan", "money", "remind"])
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
    dates: LIVE
      ? t.paymentSchedule.map((d) => ({ on: d.dueDate, amount: d.amount }))
      : undefined,
    refunds: pay?.refunds,
    gaps: pay?.gaps,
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
    plan: tripDays(t).map((date, i) => ({
      day: `Day ${i + 1}`,
      plans: t.plans.filter((p) => p.date === date).map((p) => p.title),
    })),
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

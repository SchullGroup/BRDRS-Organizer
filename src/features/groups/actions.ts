/* What an organiser can do to a trip's money and people, for a real trip and for the samples.
   Each one resolves once it's saved, and rejects when it isn't: nothing says "sent" before it is. */
import { groupsService, type Cover } from "./service";
import { sharesBack, today } from "./lib";
import {
  edit,
  editPerson,
  loadPayments,
  remind as remindSample,
} from "./store";
import { LIVE } from "@/config/env";
import { tripsService } from "@/services/trips";
import type { TripsContextValue } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";
import type { Can, Due, GroupTrip } from "./types";

export interface Actions {
  /** One message each, already filled in. */
  remind: (list: { id: string; text: string }[]) => Promise<unknown>;
  autoRemind: (on: boolean) => Promise<unknown>;
  record: (
    id: string,
    p: { amount: number; how: string; on: string },
  ) => Promise<unknown>;
  /** Takes off a payment recorded by mistake. */
  unrecord?: (paymentId: string) => Promise<unknown>;
  setDues: (id: string, dues: Due[], inParts: boolean) => Promise<unknown>;
  refund: (
    id: string,
    r: { amount: number; cover: Cover; each: number; note: string },
  ) => Promise<unknown>;
  /** Sends a refund that didn't get there again. */
  retryRefund?: (refundId: string, toWallet: boolean) => Promise<unknown>;
  /** What to do about a share nobody is paying: ask everyone, pay it yourself, or offer the place. */
  cover?: (gapId: string, how: "SHARE" | "COVER" | "OFFER") => Promise<unknown>;
  /** The organiser gave this one back in person. */
  handedBack?: (refundId: string) => Promise<unknown>;
  cancel: (c: { evenly: boolean; why: string }) => Promise<unknown>;
  allow: (id: string, can: Can[]) => Promise<unknown>;
  promote: (id: string, can: Can[]) => Promise<unknown>;
  demote: (id: string) => Promise<unknown>;
  /** You stop helping. The trip no longer opens here afterwards. */
  stop: (id: string) => Promise<unknown>;
  invite: (p: {
    name: string;
    contact: string;
    can: Can[];
  }) => Promise<unknown>;
  askAgain: (id: string) => Promise<unknown>;
  takeBack: (id: string) => Promise<unknown>;
  handOver: (id: string) => Promise<unknown>;
  thank: (text: string) => Promise<unknown>;
  askReviews: (bookingIds: string[]) => Promise<unknown>;
}

const CHANNELS = ["push", "sms", "email"] as const;

export function realActions(trip: Trip, app: TripsContextValue): Actions {
  const id = trip.id;
  /** Saves with a route the rest of the portal doesn't know, then brings both up to date. */
  const save = async (request: Promise<unknown>) => {
    await request;
    await Promise.all([app.loadTrip(id), loadPayments(id)]).catch(() => {});
  };
  const send = (
    memberIds: string[],
    kind: "payment" | "rsvp",
    message: string,
  ) =>
    app.sendReminder(id, {
      kind,
      memberIds,
      channels: [...CHANNELS],
      message,
      repeatEveryDays: null,
    });
  return {
    remind: (list) =>
      Promise.all(list.map((x) => send([x.id], "payment", x.text))),
    autoRemind: (on) => app.updateWallet(trip, { autoReminders: on }),
    record: (who, p) => save(groupsService.record(id, who, p)),
    unrecord: (payment) => save(groupsService.unrecord(id, payment)),
    retryRefund: (refund, toWallet) =>
      save(groupsService.retryRefund(id, refund, toWallet)),
    cover: (gap, how) => save(groupsService.cover(id, gap, how)),
    handedBack: (refund) => save(groupsService.handedBack(id, refund)),
    setDues: (who, dues, inParts) =>
      save(groupsService.setDues(id, who, dues, inParts)),
    refund: async (who, r) => {
      const paid = trip.members.find((m) => m.id === who)?.paid;
      await save(
        LIVE || paid || r.cover === "share"
          ? groupsService.refund(id, who, r)
          : app.removeMember(id, who),
      );
      void app.reloadTrips();
    },
    cancel: async ({ evenly, why }) => {
      await app.cancelTrip(id, why, evenly ? "evenly" : "by-amount");
      await loadPayments(id).catch(() => {});
    },
    allow: (who, can) => save(groupsService.allow(id, who, can)),
    promote: async (who, can) => {
      await app.setMemberRole(id, [who], "co-organizer");
      await save(groupsService.allow(id, who, can));
    },
    demote: async (who) => {
      await app.setMemberRole(id, [who], "member");
      await loadPayments(id).catch(() => {});
    },
    stop: async (who) => {
      await tripsService.setMemberRole(id, who, "member");
      void app.reloadTrips();
    },
    invite: async ({ name, contact, can }) => {
      const { invited } = await app.inviteMembers(id, {
        invitees: [
          contact.includes("@")
            ? { name, email: contact }
            : { name, phoneNumber: contact },
        ],
        role: "co-organizer",
      });
      if (!invited) throw new Error("Already on the trip");
      // Only the backend knows the id it gave them.
      const { members } = await tripsService.get(id, "");
      const added = members.find(
        (m) => m.email === contact || m.phone === contact,
      );
      if (added) await save(groupsService.allow(id, added.id, can));
    },
    askAgain: (who) =>
      LIVE
        ? tripsService.inviteAgain(id, who)
        : send(
            [who],
            "rsvp",
            `Hi {first name}, would you help me run ${trip.name}?`,
          ),
    takeBack: (who) => app.removeMember(id, who),
    handOver: (who) => save(groupsService.handOver(id, who)),
    thank: (text) =>
      app.postAnnouncement(id, { audience: "going", text, pin: false }),
    askReviews: (list) => save(groupsService.askReviews(id, list)),
  };
}

const soon = () => new Promise<void>((done) => setTimeout(done, 500));
/** The same, on a sample. Nothing leaves the page. */
export function sampleActions(key: string): Actions {
  const now = (change: () => void) => async () => {
    await soon();
    change();
  };
  return {
    remind: (list) =>
      now(() =>
        remindSample(
          key,
          list.map((x) => x.id),
        ),
      )(),
    autoRemind: (on) => now(() => edit(key, () => ({ autoRemind: on })))(),
    record: (id, p) =>
      now(() =>
        editPerson(key, id, (x) => ({
          paid: x.paid + p.amount,
          bank: x.bank?.state === "returned" ? undefined : x.bank,
          history: [...x.history, p],
        })),
      )(),
    setDues: (id, dues, onPlan) =>
      now(() =>
        editPerson(key, id, (p) => ({
          dues: [...(p.paid ? [{ on: today(), amount: p.paid }] : []), ...dues],
          onPlan,
        })),
      )(),
    refund: (id, r) =>
      now(() =>
        edit(key, (t) => ({ people: t.people.map((x) => off(x, id, r)) })),
      )(),
    cancel: ({ evenly, why }) =>
      now(() => edit(key, (t) => calledOff(t, evenly, why)))(),
    allow: (id, can) => now(() => editPerson(key, id, () => ({ can })))(),
    promote: (id, can) =>
      now(() => editPerson(key, id, () => ({ role: "co", can })))(),
    demote: (id) =>
      now(() =>
        editPerson(key, id, () => ({ role: "member", can: undefined })),
      )(),
    stop: (id) =>
      now(() =>
        editPerson(key, id, () => ({ role: "member", can: undefined })),
      )(),
    invite: (p) =>
      now(() =>
        edit(key, (t) => ({ asked: [...t.asked, { ...p, id: p.contact }] })),
      )(),
    askAgain: soon,
    takeBack: (id) =>
      now(() =>
        edit(key, (t) => ({
          asked: t.asked.filter((x) => (x.id ?? x.contact) !== id),
        })),
      )(),
    handOver: (id) =>
      now(() =>
        edit(key, (t) => ({
          people: t.people.map((x) =>
            x.id === id
              ? { ...x, role: "organiser" as const, can: undefined }
              : x.role === "organiser"
                ? { ...x, role: "co" as const }
                : x,
          ),
        })),
      )(),
    thank: (text) =>
      now(() => edit(key, () => ({ thanks: { on: today(), text } })))(),
    askReviews: () =>
      now(() => edit(key, () => ({ reviews: { asked: today(), done: [] } })))(),
  };
}
type RefundInput = Parameters<Actions["refund"]>[1];
const off = (x: GroupTrip["people"][number], id: string, r: RefundInput) =>
  x.id === id
    ? {
        ...x,
        out: x.out ?? { on: today() },
        bank: undefined,
        refund: { amount: r.amount, on: today(), state: "sent" as const },
      }
    : r.cover === "share" && !x.out && !x.exempt
      ? {
          ...x,
          share: x.share + r.each,
          dues: x.dues.map((d, i) =>
            i === x.dues.length - 1 ? { ...d, amount: d.amount + r.each } : d,
          ),
        }
      : x;
const calledOff = (
  t: GroupTrip,
  evenly: boolean,
  why: string,
): Partial<GroupTrip> => {
  const { rows } = sharesBack(t, evenly);
  return {
    status: "cancelled",
    cancelled: { on: today(), why },
    people: t.people.map((p) => {
      const back = rows.find((x) => x.person.id === p.id)?.back;
      return back
        ? {
            ...p,
            refund: { amount: back, on: today(), state: "sent" as const },
          }
        : p;
    }),
  };
};

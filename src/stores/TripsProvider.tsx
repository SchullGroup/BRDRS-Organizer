import { useCallback, useMemo, useState, type ReactNode } from "react";
import {
  CURRENT_USER,
  DEFAULT_LEDGER,
  EMPTY_LOGISTICS,
  MOCK_TRIPS,
} from "@/data/mockTrips";
import {
  formatNaira,
  plural,
  shortName,
  startOfToday,
  toISODate,
} from "@/lib/format";
import { evenShares, sharesFor } from "@/lib/ledger";
import { WALLET_PAYER } from "@/lib/schemas/money";
import { isActiveTrip, planTotal } from "@/lib/trip-stats";
import type { Split, Trip } from "@/types/trip";
import * as logistics from "./logistics-actions";
import { activity, newId, yourMessage } from "./trip-helpers";
import {
  TripsContext,
  type NewTripInput,
  type TripsContextValue,
} from "./trips-context";

function slugify(name: string) {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "trip"
  );
}

const newBookingRef = () => `EX-${Math.floor(10_000 + Math.random() * 90_000)}`;

export function TripsProvider({ children }: { children: ReactNode }) {
  const [trips, setTrips] = useState<Trip[]>(MOCK_TRIPS);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const updateTrip = useCallback(
    (tripId: string, update: (trip: Trip) => Trip) =>
      setTrips((all) =>
        all.map((trip) => (trip.id === tripId ? update(trip) : trip)),
      ),
    [],
  );

  const createTrip = useCallback(
    (input: NewTripInput) => {
      const base = slugify(input.name);
      const taken = new Set(trips.map((t) => t.id));
      let id = base;
      for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;

      const now = new Date().toISOString();
      const trip: Trip = {
        ...input,
        id,
        inviteCode: newId("inv").slice(4),
        inviteOpens: 0,
        wallet: null,
        walletBalance: 0,
        plans: [],
        polls: [],
        splits: [],
        ledger: DEFAULT_LEDGER,
        messages: [],
        pinnedMessageId: null,
        chatMuted: false,
        ...EMPTY_LOGISTICS,
        members: [
          {
            id: newId("mem"),
            name: CURRENT_USER.name,
            email: CURRENT_USER.email,
            role: "organizer",
            rsvp: "going",
            paid: 0,
            remindersSent: 0,
            invitedAt: now,
            lastActiveAt: now,
            isYou: true,
          },
        ],
        joinRequests: [],
        readiness: [],
        paymentSchedule: [],
        actionItems: [],
        activity: [activity("created the trip")],
      };
      setTrips((all) => [trip, ...all]);
      setSelectedId(id);
      return trip;
    },
    [trips],
  );

  const value = useMemo<TripsContextValue>(() => {
    const getTrip = (tripId: string | undefined) =>
      tripId ? trips.find((t) => t.id === tripId) : undefined;

    return {
      trips,
      currentTrip:
        getTrip(selectedId ?? undefined) ??
        trips.find(isActiveTrip) ??
        trips[0],
      selectTrip: setSelectedId,
      getTrip,
      createTrip,

      approveJoinRequest: (tripId, requestId) =>
        updateTrip(tripId, (trip) => {
          const request = trip.joinRequests.find((r) => r.id === requestId);
          if (!request) return trip;
          const now = new Date().toISOString();
          return {
            ...trip,
            joinRequests: trip.joinRequests.filter((r) => r.id !== requestId),
            members: [
              ...trip.members,
              {
                id: newId("mem"),
                name: request.name,
                role: "member",
                rsvp: "going",
                paid: 0,
                remindersSent: 0,
                invitedAt: now,
                lastActiveAt: request.requestedAt,
              },
            ],
            activity: [
              activity(`approved ${shortName(request.name)}`),
              ...trip.activity,
            ],
          };
        }),

      denyJoinRequest: (tripId, requestId) =>
        updateTrip(tripId, (trip) => ({
          ...trip,
          joinRequests: trip.joinRequests.filter((r) => r.id !== requestId),
        })),

      setMemberRole: (tripId, memberIds, role) =>
        updateTrip(tripId, (trip) => ({
          ...trip,
          members: trip.members.map((m) =>
            memberIds.includes(m.id) && !m.isYou ? { ...m, role } : m,
          ),
        })),

      setMemberExempt: (tripId, memberId, exempt) =>
        updateTrip(tripId, (trip) => ({
          ...trip,
          members: trip.members.map((m) =>
            m.id === memberId ? { ...m, exempt } : m,
          ),
        })),

      removeMember: (tripId, memberId) =>
        updateTrip(tripId, (trip) => {
          const member = trip.members.find((m) => m.id === memberId);
          if (!member || member.isYou) return trip;
          return {
            ...trip,
            members: trip.members.filter((m) => m.id !== memberId),
            activity: [
              activity(`removed ${shortName(member.name)}`),
              ...trip.activity,
            ],
          };
        }),

      sendPaymentReminders: (tripId, { memberIds, cadence }) =>
        updateTrip(tripId, (trip) => {
          const reminded = trip.members.filter(
            (m) => memberIds.includes(m.id) && !m.isYou,
          );
          if (!reminded.length) return trip;
          const who =
            reminded.length === 1
              ? shortName(reminded[0].name)
              : plural(reminded.length, "member");
          const text =
            cadence === "until-paid"
              ? `set up payment reminders for ${who} until paid`
              : `sent a payment reminder to ${who}`;
          return {
            ...trip,
            members: trip.members.map((m) =>
              reminded.includes(m)
                ? {
                    ...m,
                    remindersSent: m.remindersSent + 1,
                    autoRemind: cadence === "until-paid",
                  }
                : m,
            ),
            activity: [activity(text), ...trip.activity],
          };
        }),

      lockBookings: (tripId, planIds, mode) =>
        updateTrip(tripId, (trip) => {
          const plans = trip.plans.filter(
            (p) => planIds.includes(p.id) && p.status === "held",
          );
          if (!plans.length) return trip;
          const what = plural(plans.length, "booking");
          if (mode === "auto") {
            return {
              ...trip,
              plans: trip.plans.map((p) =>
                plans.includes(p) ? { ...p, autoLock: true } : p,
              ),
              activity: [
                activity(`scheduled ${what} to lock once payments clear`),
                ...trip.activity,
              ],
            };
          }
          const charged = plans.reduce((sum, p) => sum + planTotal(p), 0);
          return {
            ...trip,
            walletBalance: trip.walletBalance - charged,
            plans: trip.plans.map((p) =>
              plans.includes(p)
                ? {
                    ...p,
                    status: "locked",
                    autoLock: false,
                    bookingRef: p.bookingRef ?? newBookingRef(),
                  }
                : p,
            ),
            activity: [activity(`locked ${what}`), ...trip.activity],
          };
        }),

      closePoll: (tripId, pollId) =>
        updateTrip(tripId, (trip) => {
          const poll = trip.polls.find((p) => p.id === pollId);
          if (!poll || poll.status !== "open") return trip;
          // Ties go to the option listed first.
          const winner = poll.options.reduce((best, o) =>
            o.votes > best.votes ? o : best,
          );
          return {
            ...trip,
            polls: trip.polls.map((p) =>
              p.id === pollId
                ? {
                    ...p,
                    status: "closed",
                    closedOn: toISODate(startOfToday()),
                    winnerAdded: !!p.planId,
                  }
                : p,
            ),
            plans: trip.plans.map((p) =>
              p.id === poll.planId
                ? {
                    ...p,
                    title: `${p.title} — ${winner.label}`,
                    pricePerPerson: winner.pricePerPerson ?? 0,
                    status: "held",
                    pollId: undefined,
                  }
                : p,
            ),
            activity: [
              activity(`closed “${poll.question}”: ${winner.label} won`),
              ...trip.activity,
            ],
          };
        }),

      remindPollVoters: (tripId, pollId) =>
        updateTrip(tripId, (trip) => {
          const poll = trip.polls.find((p) => p.id === pollId);
          if (!poll) return trip;
          return {
            ...trip,
            activity: [
              activity(`reminded the group to vote on “${poll.question}”`),
              ...trip.activity,
            ],
          };
        }),

      sendMessage: (tripId, text) =>
        updateTrip(tripId, (trip) => ({
          ...trip,
          messages: [...trip.messages, yourMessage(trip, { text })],
        })),

      postAnnouncement: (tripId, { audience, text, pin }) =>
        updateTrip(tripId, (trip) => {
          const message = yourMessage(trip, { text, announcement: audience });
          return {
            ...trip,
            messages: [...trip.messages, message],
            pinnedMessageId: pin ? message.id : trip.pinnedMessageId,
            activity: [activity("posted an announcement"), ...trip.activity],
          };
        }),

      unpinMessage: (tripId) =>
        updateTrip(tripId, (trip) => ({ ...trip, pinnedMessageId: null })),

      setChatMuted: (tripId, muted) =>
        updateTrip(tripId, (trip) => ({ ...trip, chatMuted: muted })),

      saveWallet: (tripId, input) =>
        updateTrip(tripId, (trip) => ({
          ...trip,
          wallet: {
            mode: input.mode,
            autoCharge: input.autoCharge,
            autoRemind: input.autoRemind,
            coOrganizerSpendLimit: trip.wallet?.coOrganizerSpendLimit ?? 0,
          },
          budgetPerPerson: input.perPerson,
          paymentSchedule: input.schedule,
          members: trip.members.map((m) => ({
            ...m,
            // Only people going can be asked to pay in.
            exempt:
              m.rsvp === "going" ? !input.required.includes(m.id) : m.exempt,
            share: input.shares[m.id] ?? m.share,
          })),
          activity: [
            activity(
              trip.wallet
                ? "updated the group wallet"
                : "set up the group wallet",
            ),
            ...trip.activity,
          ],
        })),

      setAutoCharge: (tripId, on) =>
        updateTrip(tripId, (trip) =>
          trip.wallet
            ? {
                ...trip,
                wallet: { ...trip.wallet, autoCharge: on },
                activity: [
                  activity(on ? "resumed auto-charge" : "paused auto-charge"),
                  ...trip.activity,
                ],
              }
            : trip,
        ),

      updateLedger: (tripId, patch) =>
        updateTrip(tripId, (trip) => ({
          ...trip,
          ledger: { ...trip.ledger, ...patch },
        })),

      createSplit: (tripId, input) =>
        updateTrip(tripId, (trip) => {
          const fromWallet = input.paidBy === WALLET_PAYER;
          const amounts =
            input.method === "even"
              ? evenShares(input.amount, input.memberIds)
              : input.memberIds.map((id) => input.custom[id] ?? 0);
          const now = new Date().toISOString();
          const split: Split = {
            id: newId("spl"),
            title: input.title,
            amount: input.amount,
            paidBy: fromWallet ? undefined : input.paidBy,
            fromWallet,
            method: input.method,
            // The payer and wallet-paid shares need no paying back.
            shares: sharesFor(
              input.memberIds,
              amounts,
              (id) => fromWallet || id === input.paidBy,
            ),
            date: input.date,
            createdAt: now,
          };
          return {
            ...trip,
            splits: [split, ...trip.splits],
            walletBalance: fromWallet
              ? trip.walletBalance - input.amount
              : trip.walletBalance,
            messages: [
              ...trip.messages,
              yourMessage(trip, { text: "", splitId: split.id }),
            ],
            activity: [
              activity(`split ${input.title} · ${formatNaira(input.amount)}`),
              ...trip.activity,
            ],
          };
        }),

      saveRoom: (tripId, input, roomId) =>
        updateTrip(tripId, (t) => logistics.saveRoom(t, input, roomId)),
      deleteRoom: (tripId, roomId) =>
        updateTrip(tripId, (t) => logistics.deleteRoom(t, roomId)),
      assignRoom: (tripId, memberId, roomId) =>
        updateTrip(tripId, (t) => logistics.assignRoom(t, memberId, roomId)),
      importRooms: (tripId) => updateTrip(tripId, logistics.importRooms),
      setRoomSplit: (tripId, on) =>
        updateTrip(tripId, (t) => ({ ...t, roomSplit: on })),

      updateDocSettings: (tripId, patch) =>
        updateTrip(tripId, (t) => ({
          ...t,
          docSettings: { ...t.docSettings, ...patch },
        })),
      uploadDocument: (tripId, input) =>
        updateTrip(tripId, (t) => logistics.uploadDocument(t, input)),
      setDocVisibility: (tripId, docId, visibleTo) =>
        updateTrip(tripId, (t) => ({
          ...t,
          documents: t.documents.map((d) =>
            d.id === docId && !d.requirement ? { ...d, visibleTo } : d,
          ),
        })),
      deleteDocument: (tripId, docId) =>
        updateTrip(tripId, (t) => logistics.deleteDocument(t, docId)),
      dismissReport: (tripId, docId) =>
        updateTrip(tripId, (t) => ({
          ...t,
          documents: t.documents.map((d) =>
            d.id === docId ? { ...d, report: undefined } : d,
          ),
        })),
      requestDocuments: (tripId, requests) =>
        updateTrip(tripId, (t) => logistics.requestDocuments(t, requests)),

      addChecklistItem: (tripId, item) =>
        updateTrip(tripId, (t) => ({
          ...t,
          checklist: [
            ...t.checklist,
            { id: newId("chk"), ...item, done: false, packedBy: [] },
          ],
        })),
      updateChecklistItem: (tripId, itemId, patch) =>
        updateTrip(tripId, (t) => ({
          ...t,
          checklist: t.checklist.map((i) =>
            i.id === itemId ? { ...i, ...patch } : i,
          ),
        })),
      removeChecklistItem: (tripId, itemId) =>
        updateTrip(tripId, (t) => ({
          ...t,
          checklist: t.checklist.filter((i) => i.id !== itemId),
        })),

      setLeftoverChoice: (tripId, choice) =>
        updateTrip(tripId, (t) =>
          t.settlement.closedAt
            ? t
            : { ...t, settlement: { ...t.settlement, leftover: choice } },
        ),
      nudgePayback: (tripId, splitId, memberId) =>
        updateTrip(tripId, (t) => logistics.nudgePayback(t, splitId, memberId)),
      closeTrip: (tripId) => updateTrip(tripId, logistics.closeTrip),
    };
  }, [trips, selectedId, createTrip, updateTrip]);

  return (
    <TripsContext.Provider value={value}>{children}</TripsContext.Provider>
  );
}

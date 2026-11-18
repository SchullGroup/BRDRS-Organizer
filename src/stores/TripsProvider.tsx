import { useCallback, useMemo, useState, type ReactNode } from "react";
import { CURRENT_USER, MOCK_TRIPS } from "@/data/mockTrips";
import { plural, shortName, startOfToday, toISODate } from "@/lib/format";
import { isActiveTrip, planTotal } from "@/lib/trip-stats";
import type { ActivityItem, Trip } from "@/types/trip";
import {
  TripsContext,
  type NewTripInput,
  type TripsContextValue,
} from "./trips-context";

const newId = (prefix: string) =>
  `${prefix}_${Math.random().toString(36).slice(2, 10)}`;

function slugify(name: string) {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "trip"
  );
}

const newBookingRef = () => `EX-${Math.floor(10_000 + Math.random() * 90_000)}`;

const activity = (text: string): ActivityItem => ({
  id: newId("act"),
  actor: "You",
  text,
  at: new Date().toISOString(),
});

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
        walletBalance: 0,
        plans: [],
        polls: [],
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
    };
  }, [trips, selectedId, createTrip, updateTrip]);

  return (
    <TripsContext.Provider value={value}>{children}</TripsContext.Provider>
  );
}

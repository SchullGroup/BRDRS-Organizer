import { useCallback, useMemo, useState, type ReactNode } from "react";
import { CURRENT_USER, MOCK_TRIPS } from "@/data/mockTrips";
import { plural, shortName } from "@/lib/format";
import { isActiveTrip } from "@/lib/trip-stats";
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
        bookings: { locked: 0, total: 0 },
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

      sendReminders: (tripId, memberIds) =>
        updateTrip(tripId, (trip) => {
          const reminded = trip.members.filter(
            (m) => memberIds.includes(m.id) && !m.isYou,
          );
          if (!reminded.length) return trip;
          const who =
            reminded.length === 1
              ? shortName(reminded[0].name)
              : plural(reminded.length, "member");
          return {
            ...trip,
            members: trip.members.map((m) =>
              reminded.includes(m)
                ? { ...m, remindersSent: m.remindersSent + 1 }
                : m,
            ),
            activity: [activity(`sent a reminder to ${who}`), ...trip.activity],
          };
        }),
    };
  }, [trips, selectedId, createTrip, updateTrip]);

  return (
    <TripsContext.Provider value={value}>{children}</TripsContext.Provider>
  );
}

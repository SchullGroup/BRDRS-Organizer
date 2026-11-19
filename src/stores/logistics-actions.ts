/** Rooms, documents and settlement changes, as trip → trip updates. */
import { plural, shortName, startOfToday, toISODate } from "@/lib/format";
import { canSettle, isClosed } from "@/lib/settlement";
import { openSpots } from "@/lib/rooms";
import type { Trip } from "@/types/trip";
import { activity, newId } from "./trip-helpers";
import type { RoomInput, UploadInput } from "./trips-context";

const memberName = (trip: Trip, memberId: string) => {
  const member = trip.members.find((m) => m.id === memberId);
  return member ? shortName(member.name) : "someone";
};

/* ---------- Rooms ---------- */

export function saveRoom(trip: Trip, input: RoomInput, roomId?: string): Trip {
  if (roomId) {
    return {
      ...trip,
      rooms: trip.rooms.map((r) => (r.id === roomId ? { ...r, ...input } : r)),
    };
  }
  return {
    ...trip,
    rooms: [...trip.rooms, { id: newId("room"), ...input, occupantIds: [] }],
    activity: [activity(`added ${input.name}`), ...trip.activity],
  };
}

export function deleteRoom(trip: Trip, roomId: string): Trip {
  const room = trip.rooms.find((r) => r.id === roomId);
  if (!room) return trip;
  return {
    ...trip,
    rooms: trip.rooms.filter((r) => r.id !== roomId),
    activity: [activity(`removed ${room.name}`), ...trip.activity],
  };
}

export function assignRoom(
  trip: Trip,
  memberId: string,
  roomId: string | null,
): Trip {
  const target = roomId ? trip.rooms.find((r) => r.id === roomId) : null;
  if (roomId && (!target || target.occupantIds.includes(memberId))) {
    return trip;
  }
  if (target && !openSpots(target)) return trip;
  return {
    ...trip,
    rooms: trip.rooms.map((r) => {
      const without = r.occupantIds.filter((id) => id !== memberId);
      return {
        ...r,
        occupantIds: r.id === roomId ? [...without, memberId] : without,
      };
    }),
  };
}

export function importRooms(trip: Trip): Trip {
  const booking = trip.stay?.booking ?? [];
  if (!booking.length) return trip;
  const start = trip.rooms.length;
  return {
    ...trip,
    rooms: [
      ...trip.rooms,
      ...booking.map((b, i) => ({
        id: newId("room"),
        name: `Room ${start + i + 1}`,
        ...b,
        occupantIds: [],
      })),
    ],
    activity: [
      activity(
        `imported ${plural(booking.length, "room")} from ${trip.stay!.name}`,
      ),
      ...trip.activity,
    ],
  };
}

/* ---------- Documents ---------- */

export function uploadDocument(trip: Trip, input: UploadInput): Trip {
  return {
    ...trip,
    documents: [
      ...trip.documents,
      {
        id: newId("doc"),
        ...input,
        // Required documents like passports are for organizers only.
        visibleTo: input.requirement ? "organizers" : input.visibleTo,
        addedAt: toISODate(startOfToday()),
      },
    ],
    activity: [activity(`uploaded ${input.name}`), ...trip.activity],
  };
}

export function deleteDocument(trip: Trip, docId: string): Trip {
  const doc = trip.documents.find((d) => d.id === docId);
  if (!doc) return trip;
  return {
    ...trip,
    documents: trip.documents.filter((d) => d.id !== docId),
    activity: [activity(`removed ${doc.name}`), ...trip.activity],
  };
}

export function requestDocuments(
  trip: Trip,
  requests: { requirement: string; memberId: string }[],
): Trip {
  if (!requests.length) return trip;
  const at = new Date().toISOString();
  const people = [...new Set(requests.map((r) => r.memberId))];
  const what = [...new Set(requests.map((r) => r.requirement.toLowerCase()))];
  const who =
    people.length === 1
      ? memberName(trip, people[0])
      : plural(people.length, "person", "people");
  return {
    ...trip,
    docRequests: [...trip.docRequests, ...requests.map((r) => ({ ...r, at }))],
    activity: [
      activity(`asked ${who} for their ${what.join(" and ")}`),
      ...trip.activity,
    ],
  };
}

/* ---------- Settlement ---------- */

export function nudgePayback(
  trip: Trip,
  splitId: string,
  memberId: string,
): Trip {
  const split = trip.splits.find((s) => s.id === splitId);
  if (!split) return trip;
  return {
    ...trip,
    splits: trip.splits.map((s) =>
      s.id === splitId
        ? {
            ...s,
            shares: s.shares.map((share) =>
              share.memberId === memberId ? { ...share, nudged: true } : share,
            ),
          }
        : s,
    ),
    activity: [
      activity(`nudged ${memberName(trip, memberId)} about ${split.title}`),
      ...trip.activity,
    ],
  };
}

export function closeTrip(trip: Trip): Trip {
  if (isClosed(trip) || !canSettle(trip)) return trip;
  const now = new Date().toISOString();
  return {
    ...trip,
    status: "settled",
    // Refunded, or moved to the squad wallet: either way it leaves this trip.
    walletBalance: 0,
    settlement: {
      ...trip.settlement,
      closedAt: now,
      leftoverAtClose: trip.walletBalance,
    },
    messages: [
      ...trip.messages,
      {
        id: newId("msg"),
        text: "You closed the trip. Everyone got their statement.",
        at: now,
      },
    ],
    activity: [
      activity("closed the trip and sent statements"),
      ...trip.activity,
    ],
  };
}

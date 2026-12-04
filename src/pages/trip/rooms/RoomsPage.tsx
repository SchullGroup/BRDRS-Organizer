import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BedDouble, SearchX } from "lucide-react";
import { ToggleRow } from "@/components/form/ToggleRow";
import { PageHeader } from "@/components/PageHeader";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { Toast } from "@/components/ui/Toast";
import { useAction } from "@/hooks/useAction";
import { downloadCsv } from "@/lib/csv";
import {
  firstName,
  formatDateRange,
  formatMoney,
  listNames,
  plural,
  shortName,
} from "@/lib/format";
import {
  memberStatus,
  openSpots,
  ownStay,
  roomCostEach,
  roomNights,
  roomOf,
  roomTotal,
  tripNights,
  unassignedMembers,
} from "@/lib/rooms";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import type { Member, Room, Trip } from "@/types/trip";
import { useTripOutlet } from "../trip-outlet";
import { RoomDialog, type AddedRoom } from "./RoomDialog";

/** The most open spots a room draws; the rest are counted. */
const SPOTS_SHOWN = 4;

/** Which dialog is open: a new room, or the room being edited. */
type Editing = { room?: Room } | null;

/** "Room 4 added. David is in." */
function addedMessage({ name, occupants, unplaced }: AddedRoom) {
  const parts = [`${name} added.`];
  if (occupants.length) {
    parts.push(
      `${listNames(occupants)} ${occupants.length === 1 ? "is" : "are"} in.`,
    );
  }
  if (unplaced.length) {
    parts.push(`We couldn't put ${listNames(unplaced)} in it.`);
  }
  return parts.join(" ");
}

function exportRoomingList(trip: Trip) {
  const { currency } = trip;
  const name = (id: string) =>
    trip.members.find((m) => m.id === id)?.name ?? "";
  downloadCsv(`${trip.id}-rooming-list.csv`, [
    [
      "Room",
      "Type",
      "Booking reference",
      `Price per night (${currency})`,
      "Nights",
      `Total (${currency})`,
      "Guests",
      `Each (${currency})`,
    ],
    ...trip.rooms.map((room) => [
      room.name,
      room.type,
      room.bookingRef ?? "",
      room.pricePerNight,
      roomNights(trip, room),
      roomTotal(trip, room),
      room.occupantIds.map(name).join("; "),
      room.occupantIds.length ? roomCostEach(trip, room) : "",
    ]),
  ]);
}

export const RoomsPage = () => {
  const trip = useTripOutlet();
  const [editing, setEditing] = useState<Editing>(null);
  const [added, setAdded] = useState<AddedRoom | null>(null);
  const closeToast = useCallback(() => setAdded(null), []);
  const { deleteRoom } = useTrips();
  const undo = useAction();
  const hasRooms = trip.rooms.length > 0;

  const undoAdd = ({ roomId, name }: AddedRoom) => {
    const room = trip.rooms.find((r) => r.id === roomId);
    if (!room) return;
    void undo.run(
      () => deleteRoom(trip.id, room),
      `We couldn't remove ${name}. Delete it from its Edit button.`,
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Rooms"
        description={
          hasRooms
            ? [
                formatDateRange(trip.startDate, trip.endDate, {
                  withYear: false,
                }),
                plural(tripNights(trip), "night"),
              ].join(" · ")
            : "Assign who sleeps where"
        }
        actions={
          <>
            {hasRooms && (
              <Button variant="outline" onClick={() => exportRoomingList(trip)}>
                Export rooming list
              </Button>
            )}
            <Button onClick={() => setEditing({})}>Add room</Button>
          </>
        }
      />

      <FormAlert message={undo.error} />

      {hasRooms ? (
        <RoomBoard trip={trip} onEdit={(room) => setEditing({ room })} />
      ) : (
        <NoRooms onAdd={() => setEditing({})} />
      )}

      <RoomDialog
        trip={trip}
        room={editing?.room}
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
        onAdded={setAdded}
      />
      {added && (
        <Toast
          key={added.roomId}
          message={addedMessage(added)}
          action={{ label: "Undo", onClick: () => undoAdd(added) }}
          onClose={closeToast}
        />
      )}
    </div>
  );
};

const RoomBoard = ({
  trip,
  onEdit,
}: {
  trip: Trip;
  onEdit: (room: Room) => void;
}) => {
  const { assignRoom } = useTrips();
  const { error, run } = useAction();
  const [params] = useSearchParams();
  const rawQuery = (params.get("q") ?? "").trim();
  const query = rawQuery.toLowerCase();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const members = new Map(trip.members.map((m) => [m.id, m]));
  const selected = selectedId ? members.get(selectedId) : undefined;
  const selectedRoom = selected ? roomOf(trip, selected.id) : undefined;

  // Escape puts the person back down.
  useEffect(() => {
    if (!selectedId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedId(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selectedId]);

  const pick = (member: Member) => {
    const next = selectedId === member.id ? null : member.id;
    setSelectedId(next);
    setAnnouncement(
      next
        ? `${member.name} picked. Choose an open spot, or press Escape.`
        : "",
    );
  };

  const place = async (roomId: string | null) => {
    if (!selected) return;
    const room = trip.rooms.find((r) => r.id === roomId);
    setSelectedId(null);
    setAnnouncement(
      room
        ? `${selected.name} moved to ${room.name}`
        : `${selected.name} is no longer in a room`,
    );
    const done = await run(
      () => assignRoom(trip, selected.id, roomId),
      `We couldn't move ${firstName(selected.name)}. Try again.`,
    );
    if (!done) setAnnouncement("");
  };

  const matches = (member: Member | undefined) =>
    !!member && member.name.toLowerCase().includes(query);
  const pool = unassignedMembers(trip).filter((m) => !query || matches(m));
  const rooms = trip.rooms.filter(
    (r) =>
      !query ||
      r.name.toLowerCase().includes(query) ||
      r.type.toLowerCase().includes(query) ||
      r.occupantIds.some((id) => matches(members.get(id))),
  );

  return (
    <>
      <FormAlert message={error} />
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <p role="status" className="sr-only">
          {announcement}
        </p>

        <Pool
          trip={trip}
          pool={pool}
          selected={selected}
          selectedRoom={selectedRoom}
          onPick={pick}
          onUnassign={() => void place(null)}
        />

        {rooms.length ? (
          <ul className="grid flex-1 grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-5">
            {rooms.map((room) => (
              <RoomCard
                key={room.id}
                trip={trip}
                room={room}
                members={members}
                selected={selected}
                canPlace={!!selected && selectedRoom?.id !== room.id}
                onPick={pick}
                onPlace={() => void place(room.id)}
                onEdit={() => onEdit(room)}
              />
            ))}
          </ul>
        ) : (
          <div className="flex flex-1 flex-col items-center gap-2 rounded-xl border border-slate-200 py-16 text-center">
            <SearchX className="size-5 text-slate-400" />
            <p className="text-sm font-medium text-slate-900">
              No rooms match “{rawQuery}”
            </p>
            <p className="text-sm text-slate-500">Try a room or a name.</p>
          </div>
        )}
      </div>
    </>
  );
};

const Pool = ({
  trip,
  pool,
  selected,
  selectedRoom,
  onPick,
  onUnassign,
}: {
  trip: Trip;
  pool: Member[];
  selected: Member | undefined;
  selectedRoom: Room | undefined;
  onPick: (member: Member) => void;
  onUnassign: () => void;
}) => {
  const { setRoomSplit } = useTrips();
  const { error, run } = useAction();
  return (
    <section
      aria-labelledby="pool-title"
      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:sticky lg:top-4 lg:w-65 lg:shrink-0"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="pool-title" className="font-semibold text-slate-900">
          Not in a room
        </h2>
        <span className="text-sm tabular-nums text-slate-500">
          {pool.length}
        </span>
      </div>
      <p className="-mt-1 text-xs text-slate-500">
        {pool.length || selected
          ? "Pick a person, then an open spot"
          : "Everyone has a room"}
      </p>

      {selected && selectedRoom && (
        <button
          type="button"
          onClick={onUnassign}
          className="cursor-pointer rounded-xl border border-dashed border-blue-400 bg-blue-50/60 px-3 py-3 text-sm font-medium text-blue-700 hover:bg-blue-50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          Take {firstName(selected.name)} out of {selectedRoom.name}
        </button>
      )}

      {pool.length > 0 && (
        <ul className="flex flex-col gap-2">
          {pool.map((member) => {
            const isSelected = selected?.id === member.id;
            return (
              <li key={member.id}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onPick(member)}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-3 rounded-xl border bg-white p-2.5 text-left transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500",
                    isSelected
                      ? "border-blue-500 ring-1 ring-blue-500"
                      : "border-slate-200 hover:border-slate-300",
                  )}
                >
                  <Avatar name={member.name} single />
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] text-slate-900">
                      {member.name}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {memberStatus(member)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <ToggleRow
        label="Add room cost to each person's share"
        description={
          trip.roomSplit
            ? "Each person's share includes their part of their room, so putting someone in a room, or moving them, changes what they owe."
            : "Turn on to add each person's part of their room to what they owe the wallet."
        }
        checked={trip.roomSplit}
        onChange={(on) =>
          void run(
            () => setRoomSplit(trip.id, on),
            "We couldn't save that. Try again.",
          )
        }
        className="border-t border-slate-200 pt-3"
      />
      <FormAlert message={error} />
    </section>
  );
};

const RoomCard = ({
  trip,
  room,
  members,
  selected,
  canPlace,
  onPick,
  onPlace,
  onEdit,
}: {
  trip: Trip;
  room: Room;
  members: Map<string, Member>;
  selected: Member | undefined;
  canPlace: boolean;
  onPick: (member: Member) => void;
  onPlace: () => void;
  onEdit: () => void;
}) => {
  const spots = openSpots(room);
  const stay = ownStay(trip, room);
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const occupants = room.occupantIds
    .map((id) => members.get(id))
    .filter((m): m is Member => !!m);

  return (
    <li className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="relative flex h-22 items-start bg-blue-50 p-3">
        <BedDouble
          aria-hidden
          className="absolute bottom-3 right-3 size-6 text-blue-200"
        />
        <Badge
          tone={spots ? "info" : "neutral"}
          className="bg-white/80 backdrop-blur-sm"
        >
          {spots ? `${plural(spots, "spot")} open` : "Full"}
        </Badge>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate font-semibold text-slate-900">
              {room.name}
            </h3>
            <p className="truncate text-xs text-slate-500">
              {[room.type, `${money(room.pricePerNight)}/night`]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {stay && (
              <p className="truncate text-xs text-slate-500">
                {formatDateRange(stay.checkIn, stay.checkOut, {
                  withYear: false,
                })}{" "}
                · {plural(roomNights(trip, room), "night")}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onEdit}
            className="shrink-0 cursor-pointer rounded text-sm font-semibold text-blue-600 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            Edit<span className="sr-only"> {room.name}</span>
          </button>
        </div>

        <ul className="flex flex-col gap-2">
          {occupants.map((member) => {
            const isSelected = selected?.id === member.id;
            return (
              <li
                key={member.id}
                className={cn(
                  "flex items-center gap-3 rounded-xl border p-2",
                  isSelected
                    ? "border-blue-500 ring-1 ring-blue-500"
                    : "border-slate-200",
                )}
              >
                <Avatar name={member.name} single />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] text-slate-900">
                    {shortName(member.name)}
                  </span>
                  {member.rsvp === "declined" && (
                    <span className="block text-xs text-red-600">
                      {memberStatus(member)}
                    </span>
                  )}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  aria-pressed={isSelected}
                  onClick={() => onPick(member)}
                >
                  {isSelected ? "Cancel" : "Move"}
                  <span className="sr-only"> {member.name}</span>
                </Button>
              </li>
            );
          })}
          {Array.from({ length: Math.min(spots, SPOTS_SHOWN) }, (_, i) =>
            canPlace && selected ? (
              <li key={`spot-${i}`}>
                <button
                  type="button"
                  onClick={onPlace}
                  className="flex h-12 w-full cursor-pointer items-center justify-center rounded-xl border border-dashed border-blue-400 bg-blue-50/60 text-sm text-blue-700 transition-colors hover:bg-blue-50 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  Place {firstName(selected.name)} here
                  <span className="sr-only"> in {room.name}</span>
                </button>
              </li>
            ) : (
              <li
                key={`spot-${i}`}
                className="flex h-12 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-400"
              >
                Open spot
              </li>
            ),
          )}
          {spots > SPOTS_SHOWN && (
            <li className="text-center text-xs text-slate-500">
              and {plural(spots - SPOTS_SHOWN, "more spot")}
            </li>
          )}
        </ul>

        <div className="mt-auto flex items-baseline justify-between gap-3 border-t border-slate-200 pt-3 text-sm">
          <span className="text-slate-500 tabular-nums">
            {money(roomTotal(trip, room))} total
          </span>
          <span className="font-semibold tabular-nums text-slate-900">
            {!trip.roomSplit
              ? "Not in shares"
              : occupants.length
                ? `${money(roomCostEach(trip, room))} each`
                : "No one yet"}
          </span>
        </div>
      </div>
    </li>
  );
};

const NoRooms = ({ onAdd }: { onAdd: () => void }) => (
  <section className="flex flex-col items-center rounded-xl border border-slate-200 px-6 py-20 text-center sm:py-36">
    <span className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
      <BedDouble className="size-5" />
    </span>
    <h2 className="mt-4 font-semibold text-slate-900">No rooms yet</h2>
    <p className="mt-2 max-w-sm text-sm text-pretty text-slate-500">
      Add the rooms you've booked, then assign who sleeps where. You'll see what
      each person's part of their room comes to.
    </p>
    <Button className="mt-5" onClick={onAdd}>
      Add room
    </Button>
  </section>
);

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BedDouble } from "lucide-react";
import { ToggleRow } from "@/components/form/ToggleRow";
import { PageHeader } from "@/components/PageHeader";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { SectionCard } from "@/components/ui/SectionCard";
import { useAction } from "@/hooks/useAction";
import { downloadCsv } from "@/lib/csv";
import {
  answerLabel,
  firstName,
  formatDateRange,
  formatMoney,
  listNames,
  plural,
  shortName,
} from "@/components/format";
import {
  openSpots,
  ownStay,
  roomCostEach,
  roomNights,
  roomOf,
  roomTotal,
  unassignedMembers,
} from "@/lib/rooms";
import { Empty } from "@/kit/kit";
import { toast } from "@/kit/toast";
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
    parts.push(`We couldn’t put ${listNames(unplaced)} in it.`);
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
  const { deleteRoom } = useTrips();
  const undo = useAction();
  const hasRooms = trip.rooms.length > 0;

  /** The toast outlives this render, so it reads the latest rooms. */
  const undoRef = useRef<(added: AddedRoom) => void>(() => {});
  const undoAdd = ({ roomId, name }: AddedRoom) => {
    const room = trip.rooms.find((r) => r.id === roomId);
    if (!room) return;
    void undo.run(
      () => deleteRoom(trip.id, room),
      `We couldn’t remove ${name}. Delete it from its Edit button.`,
    );
  };
  useEffect(() => {
    undoRef.current = undoAdd;
  });

  const beds = trip.rooms.reduce((sum, room) => sum + openSpots(room), 0);
  const waiting = unassignedMembers(trip).filter(
    (m) => m.rsvp === "going",
  ).length;

  return (
    <div className="k-page">
      <PageHeader
        title="Rooms"
        description={
          !hasRooms
            ? "Add the rooms you’ve booked, then choose who sleeps where."
            : waiting
              ? `${plural(waiting, "person", "people")} who ${waiting === 1 ? "is going still needs" : "are going still need"} a bed. You have ${beds ? plural(beds, "bed") : "none"} free.`
              : `Everyone who’s going has a bed${beds ? `, with ${beds} to spare` : ""}.`
        }
        actions={
          <>
            <Button onClick={() => setEditing({})}>Add a room</Button>
            {hasRooms && (
              <Button
                variant="outline"
                onClick={() => {
                  exportRoomingList(trip);
                  toast("Rooming list downloaded");
                }}
              >
                Download the rooming list
              </Button>
            )}
          </>
        }
      />

      <FormAlert message={undo.error} />

      {hasRooms ? (
        <RoomBoard trip={trip} onEdit={(room) => setEditing({ room })} />
      ) : (
        <section className="k-card">
          <Empty
            mood="asleep"
            title="No rooms yet"
            actions={<Button onClick={() => setEditing({})}>Add a room</Button>}
          >
            Once they’re in, you’ll see who still needs a bed and what each
            person’s part of their room comes to.
          </Empty>
        </section>
      )}

      <RoomDialog
        trip={trip}
        room={editing?.room}
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
        onAdded={(added) =>
          toast(addedMessage(added), {
            label: "Undo",
            run: () => undoRef.current(added),
          })
        }
      />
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
        ? `${member.name} picked. Choose an empty bed, or press Escape.`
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
      `We couldn’t move ${firstName(selected.name)}. Try again.`,
    );
    if (!done) {
      setAnnouncement("");
      return;
    }
    toast(
      room
        ? `${firstName(selected.name)} is in ${room.name}`
        : `${firstName(selected.name)} is out of ${selectedRoom?.name ?? "the room"}`,
    );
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
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[19rem_minmax(0,1fr)]">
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
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17.5rem),1fr))] gap-5">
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
          <section className="k-card">
            <Empty title={`No rooms match “${rawQuery}”`}>
              Try a room or a person’s name.
            </Empty>
          </section>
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
  const [asking, setAsking] = useState(false);
  // What the switch moves: the price of every room with someone in it.
  const cost = trip.rooms.reduce(
    (sum, room) => sum + (room.occupantIds.length ? roomTotal(trip, room) : 0),
    0,
  );
  const money = (amount: number) => formatMoney(amount, trip.currency);
  return (
    <div className="grid gap-5 xl:sticky xl:top-5">
      <SectionCard
        title="Needs a bed"
        action={
          <span className="tabular-nums text-(--soft)">{pool.length}</span>
        }
        note={
          selected
            ? `Now choose a bed for ${firstName(selected.name)}`
            : pool.length
              ? "Pick someone, then an empty bed"
              : "Everyone has a room"
        }
      >
        {selected && selectedRoom && (
          <Button
            variant="outline"
            className="k-btn wide mb-3"
            onClick={onUnassign}
          >
            Take {firstName(selected.name)} out of {selectedRoom.name}
          </Button>
        )}
        {pool.length > 0 && (
          <ul className="grid grid-cols-1 gap-2">
            {pool.map((member) => {
              const isSelected = selected?.id === member.id;
              return (
                <li key={member.id}>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onPick(member)}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-3 rounded-(--r) p-3 text-left transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--ink)",
                      isSelected
                        ? "bg-(--tint) ring-2 ring-(--ink)"
                        : "bg-(--raise) hover:bg-(--line)",
                    )}
                  >
                    <Avatar name={member.name} />
                    <span className="min-w-0">
                      <b className="block truncate font-semibold">
                        {member.name}
                      </b>
                      <span className="block text-[14px] text-(--soft)">
                        {answerLabel(member)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>
      <SectionCard>
        <ToggleRow
          label="People pay for their own room"
          description={
            trip.roomSplit
              ? "Each person’s share includes their part of their room, so moving someone changes what they owe."
              : "Turn this on to add each person’s part of their room to their share."
          }
          checked={trip.roomSplit}
          onChange={async (on) => {
            // It changes what everyone owes, so say by how much first.
            if (cost > 0) return setAsking(true);
            const done = await run(
              () => setRoomSplit(trip.id, on),
              "We couldn’t save that. Try again.",
            );
            if (done) toast("Saved");
          }}
        />
        <FormAlert message={error} />
      </SectionCard>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={
          trip.roomSplit
            ? "Take rooms off people’s shares?"
            : "Add rooms to people’s shares?"
        }
        description={
          trip.roomSplit
            ? `People will owe ${money(cost)} less between them. Rooms become part of what the group pays for together.`
            : `People will owe ${money(cost)} more between them, on top of their share of the trip. If that share already covers rooms, leave this off or they’ll pay for them twice.`
        }
        confirmLabel={
          trip.roomSplit ? "Take rooms off" : `Add ${money(cost)} to shares`
        }
        onConfirm={async () => {
          await setRoomSplit(trip.id, !trip.roomSplit);
          toast(
            trip.roomSplit
              ? "Rooms are off people’s shares"
              : "Rooms are on people’s shares",
          );
        }}
        errorMessage="We couldn’t save that. Try again."
      />
    </div>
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
    <li className="k-card flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-[21px] leading-tight font-bold tracking-[-0.03em]">
            {room.name}
          </h3>
          {room.type && (
            <p className="mt-1 truncate text-[15px] text-(--soft)">
              {room.type}
            </p>
          )}
          {stay && (
            <p className="truncate text-[15px] text-(--soft)">
              {formatDateRange(stay.checkIn, stay.checkOut, {
                withYear: false,
              })}
            </p>
          )}
        </div>
        <Button variant="outline" size="sm" onClick={onEdit}>
          Edit<span className="sr-only"> {room.name}</span>
        </Button>
      </div>

      <ul className="mt-5 grid gap-2">
        {occupants.map((member) => {
          const isSelected = selected?.id === member.id;
          return (
            <li
              key={member.id}
              className={cn(
                "flex min-h-15 items-center gap-3 rounded-(--r) py-2 pr-2 pl-3",
                isSelected ? "bg-(--tint) ring-2 ring-(--ink)" : "bg-(--raise)",
              )}
            >
              <Avatar name={member.name} />
              <span className="min-w-0 flex-1">
                <b className="block truncate font-semibold">
                  {shortName(member.name)}
                </b>
                {member.rsvp !== "going" && (
                  <span
                    className={cn(
                      "block text-[14px]",
                      member.rsvp === "declined"
                        ? "text-(--bad)"
                        : "text-(--soft)",
                    )}
                  >
                    {answerLabel(member)}
                  </span>
                )}
              </span>
              <Button
                variant="ghost"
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
                className="flex h-15 w-full cursor-pointer items-center gap-3 rounded-(--r) bg-(--tint) px-3 text-left font-semibold text-(--ink) transition-[background-color,scale] duration-150 hover:bg-(--blue-2) hover:text-white focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--ink) active:scale-[0.98]"
              >
                <BedDouble aria-hidden className="mx-2 size-5 shrink-0" />
                <span className="min-w-0 truncate">
                  Put {firstName(selected.name)} here
                  <span className="sr-only"> in {room.name}</span>
                </span>
              </button>
            </li>
          ) : (
            <li
              key={`spot-${i}`}
              className="flex h-15 items-center gap-3 rounded-(--r) border border-dashed border-(--line-2) px-3 text-(--soft)"
            >
              <BedDouble aria-hidden className="mx-2 size-5 shrink-0" />
              Empty bed
            </li>
          ),
        )}
        {spots > SPOTS_SHOWN && (
          <li className="text-[15px] text-(--soft)">
            and {plural(spots - SPOTS_SHOWN, "more bed")}
          </li>
        )}
      </ul>

      <div className="mt-auto flex items-end justify-between gap-3 pt-5">
        <span className="text-[15px] text-(--soft) tabular-nums">
          {money(room.pricePerNight)} a night
          <br />
          {money(roomTotal(trip, room))} for{" "}
          {plural(roomNights(trip, room), "night")}
        </span>
        {occupants.length > 0 && (
          <span className="shrink-0 text-right text-[15px] text-(--soft)">
            <b className="font-display block text-[22px] leading-tight font-extrabold tracking-[-0.03em] tabular-nums text-(--text)">
              {money(roomCostEach(trip, room))}
            </b>
            each
          </span>
        )}
      </div>
    </li>
  );
};

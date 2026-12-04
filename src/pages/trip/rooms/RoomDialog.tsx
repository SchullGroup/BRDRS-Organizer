import { useEffect, useState } from "react";
import { BedDouble } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field, inputClass } from "@/components/form/Field";
import { Select } from "@/components/form/Select";
import { ToggleRow } from "@/components/form/ToggleRow";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import {
  cleanAmount,
  CURRENCY_SYMBOLS,
  firstName,
  formatDateRange,
  formatMoney,
  groupAmount,
  onlyDigits,
  parseAmount,
  plural,
} from "@/lib/format";
import {
  memberStatus,
  nightsBetween,
  ownStay,
  tripNights,
  unassignedMembers,
} from "@/lib/rooms";
import {
  MAX_BEDS,
  roomSchema,
  type RoomFormValues,
} from "@/lib/schemas/logistics";
import { cn } from "@/lib/utils";
import type { RoomOption, SavedRoom } from "@/services/logistics";
import { useTrips } from "@/stores/trips-context";
import type { Room, Trip } from "@/types/trip";

/** A room that's just been added, and who went in it. */
export interface AddedRoom {
  roomId: string;
  name: string;
  /** First names of the people put in it. */
  occupants: string[];
  /** First names of the people who couldn't be. */
  unplaced: string[];
}

interface RoomDialogProps {
  trip: Trip;
  /** The room to edit; adds a new one when absent. */
  room?: Room;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called once a new room is saved. */
  onAdded?: (added: AddedRoom) => void;
}

export const RoomDialog = ({
  trip,
  room,
  open,
  onOpenChange,
  onAdded,
}: RoomDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    icon={<BedDouble className="size-5" />}
    title={room ? `Edit ${room.name}` : "Add room"}
    description={
      room
        ? "Change the room's details. Its people stay where they are."
        : "Add a room you've booked and who sleeps in it"
    }
  >
    {/* Mounted only while open, so the form starts fresh each time. */}
    <RoomForm
      trip={trip}
      room={room}
      onDone={() => onOpenChange(false)}
      onAdded={onAdded}
    />
  </Dialog>
);

function initialValues(trip: Trip, room?: Room): RoomFormValues {
  if (room) {
    // Dates that match the trip's are shown as the whole trip.
    const stay = ownStay(trip, room);
    return {
      name: room.name,
      type: room.type,
      pricePerNight: String(room.pricePerNight),
      beds: String(room.beds),
      checkIn: stay?.checkIn ?? "",
      checkOut: stay?.checkOut ?? "",
    };
  }
  const last = trip.rooms.at(-1);
  return {
    name: `Room ${trip.rooms.length + 1}`,
    type: last?.type ?? "",
    pricePerNight: last ? String(last.pricePerNight) : "",
    beds: String(last?.beds ?? 2),
    checkIn: "",
    checkOut: "",
  };
}

/**
 * "Deluxe Twin · ₦30,000/night · sleeps 2". How many are left isn't shown:
 * it's the hotel's stated count less this trip's, not live availability.
 */
function optionLabel(trip: Trip, option: RoomOption) {
  return [
    option.name,
    `${formatMoney(option.pricePerNight, trip.currency)}/night`,
    option.sleeps ? `sleeps ${option.sleeps}` : null,
    option.roomsLeft === 0 ? "none left" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The hotel room types a new room can come from; empty when there are none. */
function useRoomOptions(trip: Trip, adding: boolean) {
  const { roomOptions } = useTrips();
  const [options, setOptions] = useState<RoomOption[]>([]);
  useEffect(() => {
    if (!adding) return;
    let current = true;
    // Without them the room is typed in, as before.
    roomOptions(trip.id).then(
      (list) => current && setOptions(list),
      () => {},
    );
    return () => {
      current = false;
    };
  }, [trip.id, adding, roomOptions]);
  return options;
}

const RoomForm = ({
  trip,
  room,
  onDone,
  onAdded,
}: {
  trip: Trip;
  room?: Room;
  onDone: () => void;
  onAdded?: (added: AddedRoom) => void;
}) => {
  const { saveRoom, deleteRoom, setRoomSplit } = useTrips();
  const { pending, error, run } = useAction();
  const { values, errors, setValue, validate } = useZodForm(
    initialValues(trip, room),
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const options = useRoomOptions(trip, !room);
  const [optionId, setOptionId] = useState("");
  const option = options.find((o) => o.offeringId === optionId);
  const hotels = [...new Set(options.map((o) => o.hotel))];

  const chooseOption = (id: string) => {
    setOptionId(id);
    const chosen = options.find((o) => o.offeringId === id);
    if (!chosen) return;
    // The backend takes the type and price from the hotel.
    setValue("type", chosen.name);
    setValue("pricePerNight", String(chosen.pricePerNight));
    if (chosen.sleeps) setValue("beds", String(chosen.sleeps));
  };
  const people = room?.occupantIds.length ?? 0;

  // Only a new room takes people here; the board moves them after that.
  const pool = room ? [] : unassignedMembers(trip);
  const beds = Number(values.beds) || 0;
  const [occupantIds, setOccupantIds] = useState(() =>
    pool
      .filter((m) => m.rsvp === "going")
      .slice(0, beds)
      .map((m) => m.id),
  );
  // Fewer beds than people ticked leaves the last ones out.
  const inRoom = occupantIds.slice(0, beds);
  const [split, setSplit] = useState(trip.roomSplit);

  const ownDates = values.checkIn && values.checkOut > values.checkIn;
  const nights = ownDates
    ? nightsBetween(values.checkIn, values.checkOut)
    : tripNights(trip);
  const total = (parseAmount(values.pricePerNight) || 0) * nights;
  const money = (amount: number) => formatMoney(amount, trip.currency);
  const nameOf = (id: string) =>
    firstName(trip.members.find((m) => m.id === id)?.name ?? "");
  const each =
    !split || !total || !inRoom.length
      ? null
      : inRoom.length === 1
        ? `${money(total)} for ${nameOf(inRoom[0])}`
        : `${money(Math.round((total / inRoom.length) * 100) / 100)} each`;

  const submit = async () => {
    const data = validate(roomSchema(trip, room));
    if (!data) return;
    let saved: SavedRoom | undefined;
    const done = await run(async () => {
      // The setting first: saving the room twice would add two rooms.
      if (split !== trip.roomSplit) await setRoomSplit(trip.id, split);
      saved = await saveRoom(
        trip.id,
        {
          ...data,
          occupantIds: inRoom,
          fromBooking: option && {
            planId: option.planId,
            offeringId: option.offeringId,
          },
        },
        room?.id,
      );
    }, "We couldn't save the room. Try again.");
    if (!done || !saved) return;
    onDone();
    if (!room) {
      const { roomId, unplaced } = saved;
      onAdded?.({
        roomId,
        name: data.name,
        occupants: inRoom.filter((id) => !unplaced.includes(id)).map(nameOf),
        unplaced: unplaced.map(nameOf),
      });
    }
  };

  const remove = async (target: Room) => {
    const done = await run(
      () => deleteRoom(trip.id, target),
      `We couldn't delete ${target.name}. Try again.`,
    );
    if (done) onDone();
  };

  if (room && confirmDelete) {
    return (
      <div className="mt-5 flex flex-col gap-5">
        <FormAlert message={error} />
        <p className="text-[15px] text-slate-700">
          {people
            ? `${plural(people, "person", "people")} in ${room.name} will go back to “Not in a room”.`
            : `${room.name} is empty, so no one needs to move.`}
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => setConfirmDelete(false)}
          >
            Keep room
          </Button>
          <Button
            variant="destructive"
            isLoading={pending}
            onClick={() => void remove(room)}
          >
            Delete {room.name}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="mt-5 flex flex-col gap-5"
    >
      <FormAlert message={error} />
      {options.length > 0 && (
        <Field
          label="From your booking"
          hint={
            option
              ? `Its type and price come from ${option.hotel}`
              : "Pick a room type from a hotel on the itinerary, or type one in"
          }
        >
          {(control) => (
            <Select
              {...control}
              value={optionId}
              onChange={(e) => chooseOption(e.target.value)}
            >
              <option value="">Type in a room</option>
              {hotels.map((hotel) => (
                <optgroup key={hotel} label={hotel}>
                  {options
                    .filter((o) => o.hotel === hotel)
                    .map((o) => (
                      <option
                        key={o.offeringId}
                        value={o.offeringId}
                        disabled={o.roomsLeft === 0}
                      >
                        {optionLabel(trip, o)}
                      </option>
                    ))}
                </optgroup>
              ))}
            </Select>
          )}
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" error={errors.name}>
          {(control) => (
            <input
              {...control}
              data-field="name"
              maxLength={60}
              placeholder="Room 4"
              value={values.name}
              onChange={(e) => setValue("name", e.target.value)}
              className={inputClass}
            />
          )}
        </Field>
        <Field label="Room type (optional)" error={errors.type}>
          {(control) => (
            <input
              {...control}
              data-field="type"
              maxLength={60}
              placeholder="Deluxe Twin"
              disabled={!!option}
              value={values.type}
              onChange={(e) => setValue("type", e.target.value)}
              className={inputClass}
            />
          )}
        </Field>
        <Field
          label="Price per night"
          hint="For the whole room"
          error={errors.pricePerNight}
        >
          {(control) => (
            <AffixInput
              {...control}
              data-field="pricePerNight"
              prefix={CURRENCY_SYMBOLS[trip.currency]}
              inputMode="decimal"
              placeholder="30,000"
              disabled={!!option}
              value={groupAmount(values.pricePerNight)}
              onChange={(v) => setValue("pricePerNight", cleanAmount(v))}
            />
          )}
        </Field>
        <Field label="Sleeps" hint={`1 to ${MAX_BEDS}`} error={errors.beds}>
          {(control) => (
            <AffixInput
              {...control}
              data-field="beds"
              suffix="people"
              inputMode="numeric"
              placeholder="2"
              maxLength={2}
              value={values.beds}
              onChange={(v) => setValue("beds", onlyDigits(v).slice(0, 2))}
            />
          )}
        </Field>
        <Field
          label="Check-in (optional)"
          error={errors.checkIn}
          hint={
            values.checkIn || values.checkOut
              ? undefined
              : `Leave both empty for the whole trip, ${formatDateRange(trip.startDate, trip.endDate, { withYear: false })}`
          }
        >
          {(control) => (
            <input
              {...control}
              data-field="checkIn"
              type="date"
              min={trip.startDate ?? undefined}
              max={trip.endDate ?? undefined}
              value={values.checkIn}
              onChange={(e) => setValue("checkIn", e.target.value)}
              className={inputClass}
            />
          )}
        </Field>
        <Field label="Check-out (optional)" error={errors.checkOut}>
          {(control) => (
            <input
              {...control}
              data-field="checkOut"
              type="date"
              min={values.checkIn || trip.startDate || undefined}
              max={trip.endDate ?? undefined}
              value={values.checkOut}
              onChange={(e) => setValue("checkOut", e.target.value)}
              className={inputClass}
            />
          )}
        </Field>
      </div>

      {!room && (
        <fieldset aria-labelledby="room-people" className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <p id="room-people" className="text-sm text-slate-700">
              Who sleeps here
            </p>
            {beds > 0 && (
              <p className="text-xs text-slate-500">
                Up to {plural(beds, "person", "people")}
              </p>
            )}
          </div>
          <ul className="flex max-h-60 flex-col divide-y divide-slate-200 overflow-y-auto rounded-xl border border-slate-200">
            {pool.map((member) => {
              const id = `room-${member.id}`;
              const checked = inRoom.includes(member.id);
              const full = !checked && inRoom.length >= beds;
              return (
                <li
                  key={member.id}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5",
                    full && "opacity-60",
                  )}
                >
                  <input
                    id={id}
                    type="checkbox"
                    checked={checked}
                    disabled={full}
                    onChange={() =>
                      setOccupantIds(
                        checked
                          ? inRoom.filter((m) => m !== member.id)
                          : [...inRoom, member.id],
                      )
                    }
                    className="size-4.5 shrink-0 cursor-pointer accent-blue-500 disabled:cursor-not-allowed"
                  />
                  <Avatar name={member.name} single className="size-7" />
                  <label
                    htmlFor={id}
                    className={cn(
                      "min-w-0 flex-1",
                      full ? "cursor-default" : "cursor-pointer",
                    )}
                  >
                    <span className="block truncate text-[15px] text-slate-900">
                      {member.isYou ? `${member.name} (you)` : member.name}
                    </span>
                    <span className="block text-xs text-slate-500">
                      Not in a room · {memberStatus(member).toLowerCase()}
                    </span>
                  </label>
                </li>
              );
            })}
            {Array.from({ length: Math.max(0, beds - inRoom.length) }).map(
              (_, i) => (
                <li
                  key={`open-${i}`}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm text-slate-500"
                >
                  <span>Open spot</span>
                  <span className="text-xs">Fill it later</span>
                </li>
              ),
            )}
          </ul>
          {!pool.length && (
            <p className="text-xs text-slate-500">
              Everyone already has a room.
            </p>
          )}
        </fieldset>
      )}

      {!room && (
        <ToggleRow
          label="Add room cost to each person's share"
          description={
            split && inRoom.length
              ? "For every room on the trip. What the people you put here owe goes up by their part."
              : "For every room on the trip: each person owes their part of their room."
          }
          checked={split}
          onChange={setSplit}
        />
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        {!room && (
          <p
            aria-live="polite"
            className="mr-auto min-w-0 text-xs text-slate-500"
          >
            <span className="block">
              {total ? money(total) : "—"} total · {plural(nights, "night")}
            </span>
            {each && (
              <span className="block text-[15px] font-semibold text-slate-900">
                {each}
              </span>
            )}
          </p>
        )}
        {room && (
          <Button
            type="button"
            variant="ghost"
            className="mr-auto text-red-600 hover:bg-red-50"
            disabled={pending}
            onClick={() => setConfirmDelete(true)}
          >
            Delete room
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          className={room ? undefined : "ml-auto"}
          disabled={pending}
          onClick={onDone}
        >
          Cancel
        </Button>
        <Button type="submit" isLoading={pending}>
          {room ? "Save changes" : "Add room"}
        </Button>
      </div>
    </form>
  );
};

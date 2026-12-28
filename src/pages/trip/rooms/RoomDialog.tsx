import { useEffect, useState } from "react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field, inputClass } from "@/components/form/Field";
import { PeoplePicker } from "@/components/form/PeoplePicker";
import { Select } from "@/components/form/Select";
import { ToggleRow } from "@/components/form/ToggleRow";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import {
  CURRENCY_SYMBOLS,
  answerLabel,
  cleanAmount,
  firstName,
  formatDateRange,
  formatMoney,
  groupAmount,
  onlyDigits,
  parseAmount,
  plural,
} from "@/components/format";
import {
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
import { Notice } from "@/kit/kit";
import { toast } from "@/kit/toast";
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
    title={room ? `Edit ${room.name}` : "Add a room"}
    description={
      room
        ? "Change its name, price or dates."
        : "One you’ve booked, and who’s sleeping in it."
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
 * "Deluxe Twin, ₦30,000 a night, sleeps 2". How many are left isn't shown:
 * it's the hotel's stated count less this trip's, not live availability.
 */
function optionLabel(trip: Trip, option: RoomOption) {
  return [
    option.name,
    `${formatMoney(option.pricePerNight, trip.currency)} a night`,
    option.sleeps ? `sleeps ${option.sleeps}` : null,
    option.roomsLeft === 0 ? "none left" : null,
  ]
    .filter(Boolean)
    .join(", ");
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
        ? `${money(total)}`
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
    }, "We couldn’t save the room. Try again.");
    if (!done || !saved) return;
    onDone();
    if (room) toast(`${data.name} saved`);
    else {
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
      `We couldn’t delete ${target.name}. Try again.`,
    );
    if (!done) return;
    onDone();
    toast(`${target.name} deleted`);
  };

  if (room && confirmDelete) {
    return (
      <div className="mt-6 flex flex-col gap-6">
        <FormAlert message={error} />
        <Notice tone="bad" title={`Delete ${room.name}?`}>
          {people
            ? `The ${plural(people, "person", "people")} in it will need another bed.`
            : "It’s empty, so nobody needs to move."}
        </Notice>
        <div className="o-foot">
          <Button
            variant="destructive"
            isLoading={pending}
            onClick={() => void remove(room)}
          >
            Delete it
          </Button>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => setConfirmDelete(false)}
          >
            Keep it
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
      className="mt-6 flex flex-col gap-6"
    >
      <FormAlert message={error} />
      {options.length > 0 && (
        <Field
          label="From your booking"
          hint={
            option
              ? `The type and price come from ${option.hotel}`
              : "From a hotel on your itinerary"
          }
        >
          {(control) => (
            <Select
              {...control}
              value={optionId}
              onChange={(e) => chooseOption(e.target.value)}
            >
              <option value="">I’ll type it in</option>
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
      <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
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
              placeholder="Deluxe twin"
              disabled={!!option}
              value={values.type}
              onChange={(e) => setValue("type", e.target.value)}
              className={inputClass}
            />
          )}
        </Field>
        <Field
          label="Price a night"
          hint="For the whole room"
          error={errors.pricePerNight}
        >
          {(control) => (
            <AffixInput
              {...control}
              data-field="pricePerNight"
              prefix={CURRENCY_SYMBOLS[trip.currency]}
              inputMode="decimal"
              placeholder="0"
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
          label="From (optional)"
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
        <Field label="Until (optional)" error={errors.checkOut}>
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
        <fieldset
          aria-labelledby="room-people"
          className="flex min-w-0 flex-col gap-2"
        >
          <div className="flex items-baseline justify-between gap-3">
            <p id="room-people" className="o-label">
              Who’s sleeping here?
            </p>
            {beds > 0 && pool.length > 0 && (
              <p className="o-hint">
                {inRoom.length} of {plural(beds, "bed")} filled
              </p>
            )}
          </div>
          {pool.length ? (
            <PeoplePicker
              label="Who’s sleeping here?"
              people={pool}
              picked={inRoom}
              onChange={setOccupantIds}
              locked={(member) =>
                !inRoom.includes(member.id) && inRoom.length >= beds
              }
              note={answerLabel}
              className="max-h-60"
            />
          ) : (
            <p className="o-hint">Everyone already has a room.</p>
          )}
        </fieldset>
      )}

      {!room && (
        <ToggleRow
          label="People pay for their own room"
          description={
            split && inRoom.length
              ? "This goes for every room on the trip. The people you’ve picked will owe their part of this one."
              : "This goes for every room on the trip. Each person owes their part of their room."
          }
          checked={split}
          onChange={setSplit}
        />
      )}

      <div className="flex flex-col gap-5">
        {!room && total > 0 && (
          <p aria-live="polite" className="o-total">
            <span>
              {money(total)} for {plural(nights, "night")}
            </span>
            {each && <b>{each}</b>}
          </p>
        )}
        <div className="o-foot">
          <Button type="submit" isLoading={pending}>
            {room ? "Save" : "Add the room"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={onDone}
          >
            Cancel
          </Button>
          {room && (
            <Button
              type="button"
              variant="ghost"
              className="apart text-(--bad)"
              disabled={pending}
              onClick={() => setConfirmDelete(true)}
            >
              Delete
            </Button>
          )}
        </div>
      </div>
    </form>
  );
};

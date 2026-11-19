import { useState } from "react";
import { BedDouble } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field, inputClass } from "@/components/form/Field";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useZodForm } from "@/hooks/useZodForm";
import { groupDigits, onlyDigits, plural } from "@/lib/format";
import {
  MAX_BEDS,
  roomSchema,
  type RoomFormValues,
} from "@/lib/schemas/logistics";
import { useTrips } from "@/stores/trips-context";
import type { Room, Trip } from "@/types/trip";

interface RoomDialogProps {
  trip: Trip;
  /** The room to edit; adds a new one when absent. */
  room?: Room;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const RoomDialog = ({
  trip,
  room,
  open,
  onOpenChange,
}: RoomDialogProps) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    icon={<BedDouble className="size-5" />}
    title={room ? `Edit ${room.name}` : "Add room"}
    description={
      room
        ? "Change the room's details. Its people stay where they are."
        : "Add a room you've booked, then put people in it."
    }
  >
    {/* Mounted only while open, so the form starts fresh each time. */}
    <RoomForm trip={trip} room={room} onDone={() => onOpenChange(false)} />
  </Dialog>
);

function initialValues(trip: Trip, room?: Room): RoomFormValues {
  if (room) {
    return {
      name: room.name,
      type: room.type,
      pricePerNight: String(room.pricePerNight),
      beds: String(room.beds),
    };
  }
  const last = trip.rooms.at(-1);
  return {
    name: `Room ${trip.rooms.length + 1}`,
    type: last?.type ?? "",
    pricePerNight: last ? String(last.pricePerNight) : "",
    beds: String(last?.beds ?? 2),
  };
}

const RoomForm = ({
  trip,
  room,
  onDone,
}: {
  trip: Trip;
  room?: Room;
  onDone: () => void;
}) => {
  const { saveRoom, deleteRoom } = useTrips();
  const { values, errors, setValue, validate } = useZodForm(
    initialValues(trip, room),
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const people = room?.occupantIds.length ?? 0;

  if (room && confirmDelete) {
    return (
      <div className="mt-5 flex flex-col gap-5">
        <p className="text-[15px] text-slate-700">
          {people
            ? `${plural(people, "person", "people")} in ${room.name} will go back to “Not in a room”.`
            : `${room.name} is empty, so no one needs to move.`}
        </p>
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="outline" onClick={() => setConfirmDelete(false)}>
            Keep room
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              deleteRoom(trip.id, room.id);
              onDone();
            }}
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
        const data = validate(roomSchema(trip, room));
        if (!data) return;
        saveRoom(trip.id, data, room?.id);
        onDone();
      }}
      className="mt-5 flex flex-col gap-5"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" error={errors.name}>
          {(control) => (
            <input
              {...control}
              data-field="name"
              maxLength={30}
              placeholder="Room 4"
              value={values.name}
              onChange={(e) => setValue("name", e.target.value)}
              className={inputClass}
            />
          )}
        </Field>
        <Field label="Room type" error={errors.type}>
          {(control) => (
            <input
              {...control}
              data-field="type"
              maxLength={40}
              placeholder="Deluxe Twin"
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
              prefix="₦"
              inputMode="numeric"
              placeholder="30,000"
              value={groupDigits(values.pricePerNight)}
              onChange={(v) => setValue("pricePerNight", onlyDigits(v))}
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
              maxLength={1}
              value={values.beds}
              onChange={(v) => setValue("beds", onlyDigits(v).slice(0, 1))}
            />
          )}
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        {room && (
          <Button
            type="button"
            variant="ghost"
            className="mr-auto text-red-600 hover:bg-red-50"
            onClick={() => setConfirmDelete(true)}
          >
            Delete room
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          className={room ? undefined : "ml-auto"}
          onClick={onDone}
        >
          Cancel
        </Button>
        <Button type="submit">{room ? "Save changes" : "Add room"}</Button>
      </div>
    </form>
  );
};

import { useState } from "react";
import { BedDouble } from "lucide-react";
import { AffixInput } from "@/components/form/AffixInput";
import { Field, inputClass } from "@/components/form/Field";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { useAction } from "@/hooks/useAction";
import { useZodForm } from "@/hooks/useZodForm";
import {
  cleanAmount,
  CURRENCY_SYMBOLS,
  groupAmount,
  onlyDigits,
  plural,
} from "@/lib/format";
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
  const { pending, error, run } = useAction();
  const { values, errors, setValue, validate } = useZodForm(
    initialValues(trip, room),
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const people = room?.occupantIds.length ?? 0;

  const submit = async () => {
    const data = validate(roomSchema(trip, room));
    if (!data) return;
    const done = await run(
      () => saveRoom(trip.id, data, room?.id),
      "We couldn't save the room. Try again.",
    );
    if (done) onDone();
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
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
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

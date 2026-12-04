import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Ban } from "lucide-react";
import { Field, inputClass } from "@/components/form/Field";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { SectionCard } from "@/components/ui/SectionCard";
import { useAction } from "@/hooks/useAction";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useTrips } from "@/stores/trips-context";
import { canCancel, canDelete } from "@/lib/trip-status";
import type { Trip } from "@/types/trip";

/** Cancelling and deleting, for the organizer. */
export const TripEndCard = ({ trip }: { trip: Trip }) => {
  const [cancelling, setCancelling] = useState(false);
  const cancel = canCancel(trip);
  const remove = canDelete(trip);
  if (!cancel && !remove) return null;

  return (
    <SectionCard title={cancel ? "Cancel the trip" : "Delete the trip"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-slate-600">
          {cancel
            ? "Everyone is told it's off, and what's left in the group wallet is refunded to the people who paid in. It can't be undone."
            : "Takes it off your trips for good. A trip that ever had money or splits is kept as cancelled instead."}
        </p>
        {cancel ? (
          <Button variant="destructive" onClick={() => setCancelling(true)}>
            Cancel trip
          </Button>
        ) : (
          <DeleteTripButton trip={trip} />
        )}
      </div>
      <CancelTripDialog
        trip={trip}
        open={cancelling}
        onOpenChange={setCancelling}
      />
    </SectionCard>
  );
};

/** Deletes the trip after asking, then goes back to My trips. */
export const DeleteTripButton = ({
  trip,
  variant = "destructive",
}: {
  trip: Trip;
  variant?: "destructive" | "outline";
}) => {
  const [open, setOpen] = useState(false);
  const { deleteTrip } = useTrips();
  const navigate = useNavigate();
  const draft = trip.status === "draft";
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        {draft ? "Delete draft" : "Delete trip"}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={draft ? "Delete this draft?" : "Delete this trip?"}
        description={`${trip.name} and everything on it, its plans, documents and chat, are deleted for good.`}
        confirmLabel="Delete"
        cancelLabel="Keep it"
        onConfirm={async () => {
          await deleteTrip(trip.id);
          navigate("/trips", { replace: true });
        }}
        errorMessage="We couldn't delete the trip. Try again."
      />
    </>
  );
};

const CancelTripDialog = ({
  trip,
  open,
  onOpenChange,
}: {
  trip: Trip;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog
    open={open}
    onOpenChange={onOpenChange}
    icon={<Ban className="size-5" />}
    title={`Cancel ${trip.name}?`}
    description="You can't reopen it afterwards."
    className="max-w-md"
  >
    {/* Mounted only while open, so an earlier failure isn't shown again. */}
    <CancelTrip trip={trip} onDone={() => onOpenChange(false)} />
  </Dialog>
);

const CancelTrip = ({ trip, onDone }: { trip: Trip; onDone: () => void }) => {
  const { cancelTrip } = useTrips();
  const { pending, error, run } = useAction();
  const [reason, setReason] = useState("");
  const balance = trip.walletBalance;

  return (
    <form
      className="mt-5 flex flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const done = await run(
          () => cancelTrip(trip.id, reason.trim()),
          "We couldn't cancel the trip. Try again.",
        );
        if (done) onDone();
      }}
    >
      <ul className="flex flex-col gap-2.5 text-[15px] text-slate-700">
        <li>Everyone on the trip is told it's cancelled.</li>
        <li>
          {balance > 0
            ? `The ${formatMoney(balance, trip.currency)} in the group wallet is refunded to the people who paid in, in proportion to what each paid.`
            : "There's nothing in the group wallet to refund."}
        </li>
        <li>Nothing on the trip can be changed afterwards.</li>
      </ul>
      <Field
        label="Reason (optional)"
        hint="Included in the message to everyone"
      >
        {(control) => (
          <textarea
            {...control}
            rows={3}
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={cn(inputClass, "h-auto resize-y py-2.5")}
          />
        )}
      </Field>
      <FormAlert message={error} />
      <div className="flex justify-end gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={onDone}
        >
          Keep the trip
        </Button>
        <Button type="submit" variant="destructive" isLoading={pending}>
          Cancel trip
        </Button>
      </div>
    </form>
  );
};

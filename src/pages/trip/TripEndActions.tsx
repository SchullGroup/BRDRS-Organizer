import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Btn } from "@/kit/kit";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { SectionCard } from "@/components/ui/SectionCard";
import { tripPath } from "@/config/navigation";
import { useTrips } from "@/stores/trips-context";
import { canCancel, canDelete } from "@/lib/trip-status";
import type { Trip } from "@/types/trip";

/** Cancelling and deleting, for the organizer. */
export const TripEndCard = ({ trip }: { trip: Trip }) => {
  const cancel = canCancel(trip);
  if (!cancel && !canDelete(trip)) return null;

  return (
    <SectionCard
      title={cancel ? "Cancel the trip" : "Delete the trip"}
      note={
        cancel
          ? "See what everyone would get back first. Nothing happens until you confirm."
          : "It goes from your trips for good. A trip that ever had money in it is kept as cancelled instead."
      }
    >
      {cancel ? (
        <Btn kind="ghost" to={tripPath(trip.id, "cancel")}>
          Cancel this trip
        </Btn>
      ) : (
        <DeleteTripButton trip={trip} />
      )}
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
        description={`${trip.name} goes for good, with its plans, documents and chat.`}
        confirmLabel={draft ? "Delete draft" : "Delete trip"}
        cancelLabel="Keep it"
        onConfirm={async () => {
          await deleteTrip(trip.id);
          navigate("/trips", { replace: true });
        }}
        errorMessage="We couldn’t delete the trip. Try again."
      />
    </>
  );
};

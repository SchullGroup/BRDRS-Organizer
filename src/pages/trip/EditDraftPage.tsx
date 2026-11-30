import { useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { tripPath } from "@/config/navigation";
import { tripFormValues } from "@/lib/schemas/trip";
import { TripForm } from "@/pages/trips/TripForm";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";
import { useTripOutlet } from "./trip-outlet";

export const EditDraftPage = () => {
  const trip = useTripOutlet();
  return <EditDraft key={trip.id} trip={trip} />;
};

const EditDraft = ({ trip }: { trip: Trip }) => {
  const navigate = useNavigate();
  const { saveTrip } = useTrips();
  // Coming from an import, the details are set: start on the budget.
  const [params] = useSearchParams();
  const [initialStep] = useState<1 | 2>(
    params.get("step") === "budget" ? 2 : 1,
  );
  // Checked once: publishing from here goes on to the invite step instead.
  const [editable] = useState(
    trip.status === "draft" && trip.myRole === "organizer",
  );
  if (!editable) return <Navigate to={tripPath(trip.id)} replace />;

  return (
    <TripForm
      title="Finish your draft"
      description="Fill in what's missing, then publish it and invite people."
      initial={tripFormValues(trip)}
      initialCoverUrl={trip.coverImageUrl}
      currency={trip.currency}
      submitLabel="Publish trip"
      submitError="We couldn't publish the trip. Try again."
      onSave={async (input, kind) => {
        const publish = kind === "trip";
        await saveTrip(trip, input, publish);
        navigate(tripPath(trip.id, publish ? "invite" : ""));
      }}
      onCancel={() => navigate(tripPath(trip.id))}
      initialStep={initialStep}
    />
  );
};

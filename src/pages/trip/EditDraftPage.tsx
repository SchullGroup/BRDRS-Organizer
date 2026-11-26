import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { tripPath } from "@/config/navigation";
import type { TripFormValues } from "@/lib/schemas/trip";
import { TripForm } from "@/pages/trips/TripForm";
import { useTrips } from "@/stores/trips-context";
import type { Trip } from "@/types/trip";
import { useTripOutlet } from "./trip-outlet";

const digits = (amount: number | null) =>
  amount === null ? "" : String(amount);

const toFormValues = (trip: Trip): TripFormValues => ({
  name: trip.name,
  destination: trip.destination,
  startDate: trip.startDate ?? "",
  endDate: trip.endDate ?? "",
  coverImage: null,
  note: trip.note,
  budgetPerPerson: digits(trip.budgetPerPerson || null),
  maxGroupSize: digits(trip.maxGroupSize),
  rsvpDeadline: trip.rsvpDeadline ?? "",
  approvalThreshold: digits(trip.approvalThreshold),
  currencies: trip.currencies,
  approveJoinRequests: trip.approveJoinRequests,
  coOrganizersEditMoney: trip.coOrganizersEditMoney,
  trustedContacts: trip.trustedContacts,
});

export const EditDraftPage = () => {
  const trip = useTripOutlet();
  return <EditDraft key={trip.id} trip={trip} />;
};

const EditDraft = ({ trip }: { trip: Trip }) => {
  const navigate = useNavigate();
  const { saveDraft } = useTrips();
  // Checked once: publishing from here goes on to the members page instead.
  const [editable] = useState(
    trip.status === "draft" && trip.myRole === "organizer",
  );
  if (!editable) return <Navigate to={tripPath(trip.id)} replace />;

  return (
    <TripForm
      title="Finish your draft"
      description="Fill in what's missing, then publish it and invite people."
      initial={toFormValues(trip)}
      initialCoverUrl={trip.coverImageUrl}
      currency={trip.currency}
      submitLabel="Publish trip"
      submitError="We couldn't publish the trip. Try again."
      onSave={async (input, kind) => {
        const publish = kind === "trip";
        await saveDraft(trip, input, publish);
        navigate(tripPath(trip.id, publish ? "members" : ""));
      }}
      onCancel={() => navigate(tripPath(trip.id))}
    />
  );
};

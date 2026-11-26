import { useNavigate } from "react-router-dom";
import { tripPath } from "@/config/navigation";
import type { TripFormValues } from "@/lib/schemas/trip";
import { useTrips } from "@/stores/trips-context";
import { TripForm } from "./TripForm";

const INITIAL_VALUES: TripFormValues = {
  name: "",
  destination: "",
  startDate: "",
  endDate: "",
  coverImage: null,
  note: "",
  budgetPerPerson: "",
  maxGroupSize: "",
  rsvpDeadline: "",
  approvalThreshold: "",
  currencies: ["NGN"],
  approveJoinRequests: true,
  coOrganizersEditMoney: false,
  trustedContacts: true,
};

export const CreateTripPage = () => {
  const navigate = useNavigate();
  const { createTrip } = useTrips();

  return (
    <TripForm
      title="Create a group trip"
      description="You'll be the organizer. Everything can be changed later."
      initial={INITIAL_VALUES}
      currency="NGN"
      submitLabel="Continue to invites"
      submitError="We couldn't create the trip. Try again."
      onSave={async (input, kind) => {
        const draft = kind === "draft";
        const id = await createTrip(input, draft);
        navigate(tripPath(id, draft ? "" : "members"));
      }}
      onCancel={() => navigate("/trips")}
    />
  );
};

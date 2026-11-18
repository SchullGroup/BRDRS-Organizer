import { createContext, useContext } from "react";
import type { MemberRole, Trip } from "@/types/trip";

export type NewTripInput = Pick<
  Trip,
  | "name"
  | "destination"
  | "startDate"
  | "endDate"
  | "rsvpDeadline"
  | "status"
  | "note"
  | "coverImageUrl"
  | "budgetPerPerson"
  | "maxGroupSize"
  | "approvalThreshold"
  | "currencies"
  | "approveJoinRequests"
  | "coOrganizersEditMoney"
  | "trustedContacts"
>;

export interface TripsContextValue {
  trips: Trip[];
  /** The trip the sidebar is showing, if there is one. */
  currentTrip: Trip | undefined;
  selectTrip: (tripId: string) => void;
  getTrip: (tripId: string | undefined) => Trip | undefined;
  createTrip: (input: NewTripInput) => Trip;
  approveJoinRequest: (tripId: string, requestId: string) => void;
  denyJoinRequest: (tripId: string, requestId: string) => void;
  setMemberRole: (
    tripId: string,
    memberIds: string[],
    role: MemberRole,
  ) => void;
  setMemberExempt: (tripId: string, memberId: string, exempt: boolean) => void;
  removeMember: (tripId: string, memberId: string) => void;
  sendReminders: (tripId: string, memberIds: string[]) => void;
}

export const TripsContext = createContext<TripsContextValue | null>(null);

export function useTrips() {
  const value = useContext(TripsContext);
  if (!value) throw new Error("useTrips must be used inside <TripsProvider>");
  return value;
}

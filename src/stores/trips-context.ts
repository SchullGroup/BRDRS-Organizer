import { createContext, useContext } from "react";
import type {
  MemberRole,
  ReminderCadence,
  ReminderChannel,
  Trip,
} from "@/types/trip";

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
  sendPaymentReminders: (tripId: string, reminder: PaymentReminder) => void;
  /** "now" charges the wallet; "auto" locks once payments clear. */
  lockBookings: (tripId: string, planIds: string[], mode: LockMode) => void;
  closePoll: (tripId: string, pollId: string) => void;
  remindPollVoters: (tripId: string, pollId: string) => void;
}

export interface PaymentReminder {
  memberIds: string[];
  channels: ReminderChannel[];
  cadence: ReminderCadence;
  message: string;
}

export type LockMode = "now" | "auto";

export const TripsContext = createContext<TripsContextValue | null>(null);

export function useTrips() {
  const value = useContext(TripsContext);
  if (!value) throw new Error("useTrips must be used inside <TripsProvider>");
  return value;
}

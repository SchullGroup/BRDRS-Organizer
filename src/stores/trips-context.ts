import { createContext, useContext } from "react";
import type { SplitInput, WalletInput } from "@/lib/schemas/money";
import type {
  AnnouncementAudience,
  ChecklistItem,
  DocSettings,
  DocVisibility,
  LeftoverChoice,
  LedgerSettings,
  MemberRole,
  ReminderCadence,
  ReminderChannel,
  Trip,
  TripDocument,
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

  sendMessage: (tripId: string, text: string) => void;
  postAnnouncement: (tripId: string, announcement: AnnouncementInput) => void;
  unpinMessage: (tripId: string) => void;
  setChatMuted: (tripId: string, muted: boolean) => void;

  /** Sets up the wallet, or saves changes to it. */
  saveWallet: (tripId: string, input: WalletInput) => void;
  setAutoCharge: (tripId: string, on: boolean) => void;
  updateLedger: (tripId: string, patch: Partial<LedgerSettings>) => void;
  /** Records the split and shares it in the chat. */
  createSplit: (tripId: string, input: SplitInput) => void;

  /** Adds a room, or updates it when `roomId` is given. */
  saveRoom: (tripId: string, input: RoomInput, roomId?: string) => void;
  /** Its occupants go back to "Not in a room". */
  deleteRoom: (tripId: string, roomId: string) => void;
  /** Moves the member into the room, or out of every room with null. */
  assignRoom: (tripId: string, memberId: string, roomId: string | null) => void;
  /** Adds a room for each one on the stay's booking. */
  importRooms: (tripId: string) => void;
  setRoomSplit: (tripId: string, on: boolean) => void;

  updateDocSettings: (tripId: string, patch: Partial<DocSettings>) => void;
  uploadDocument: (tripId: string, input: UploadInput) => void;
  setDocVisibility: (
    tripId: string,
    docId: string,
    visibleTo: DocVisibility,
  ) => void;
  deleteDocument: (tripId: string, docId: string) => void;
  /** Keeps a reported document and clears the report. */
  dismissReport: (tripId: string, docId: string) => void;
  /** Asks each member to upload each required document they're missing. */
  requestDocuments: (
    tripId: string,
    requests: { requirement: string; memberId: string }[],
  ) => void;

  addChecklistItem: (
    tripId: string,
    item: Pick<ChecklistItem, "text" | "kind">,
  ) => void;
  updateChecklistItem: (
    tripId: string,
    itemId: string,
    patch: Partial<Pick<ChecklistItem, "assigneeId" | "done">>,
  ) => void;
  removeChecklistItem: (tripId: string, itemId: string) => void;

  setLeftoverChoice: (tripId: string, choice: LeftoverChoice) => void;
  nudgePayback: (tripId: string, splitId: string, memberId: string) => void;
  /** Settles up, handles the leftover and sends everyone their statement. */
  closeTrip: (tripId: string) => void;
}

export interface RoomInput {
  name: string;
  type: string;
  pricePerNight: number;
  beds: number;
}

export interface UploadInput {
  name: string;
  fileType: TripDocument["fileType"];
  sizeKb: number;
  uploadedBy: string;
  visibleTo: DocVisibility;
  requirement?: string;
}

export interface AnnouncementInput {
  audience: AnnouncementAudience;
  text: string;
  pin: boolean;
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

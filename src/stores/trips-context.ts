import { createContext, useContext } from "react";
import type {
  PayInInput,
  SpendInput,
  SplitInput,
  WalletInput,
} from "@/lib/schemas/money";
import type {
  ChecklistInput,
  ChecklistPatch,
  DocumentInput,
  RoomInput,
  SavedRoom,
  TemplateResult,
} from "@/services/logistics";
import type { Invitee, InviteResult, TripInput } from "@/services/trips";
import type {
  AnnouncementAudience,
  AssignableRole,
  ChecklistItem,
  DocSettings,
  DocVisibility,
  LedgerSettings,
  Member,
  ReminderChannel,
  Room,
  Split,
  SplitShare,
  Trip,
  TripBasics,
  TripDocument,
  TripsStats,
  TripSummary,
} from "@/types/trip";

/**
 * Trips, kept in step with BRDRS-BACKEND. Calls that return a promise are
 * saved there and reject with an ApiError when that fails; the rest only
 * change what's in memory until their endpoints are connected.
 */
export interface TripsContextValue {
  /** Trips you organize or co-organize; null until they've loaded. */
  trips: TripSummary[] | null;
  stats: TripsStats | null;
  /** Why the trips couldn't be loaded, if the last try failed. */
  tripsError: string | null;
  reloadTrips: () => Promise<void>;
  /** The trip the sidebar is showing, if there is one. */
  currentTrip: TripBasics | undefined;
  selectTrip: (tripId: string) => void;
  /** The whole trip, once loadTrip has fetched it. */
  getTrip: (tripId: string | undefined) => Trip | undefined;
  /** The trip's name and dates, as soon as either has loaded. */
  getTripBasics: (tripId: string | undefined) => TripBasics | undefined;
  loadTrip: (tripId: string) => Promise<void>;
  /** Resolves to the new trip's id. */
  createTrip: (input: TripInput, draft: boolean) => Promise<string>;
  /** Saves a trip's settings, and makes a draft live with `publish`. */
  saveTrip: (trip: Trip, input: TripInput, publish?: boolean) => Promise<void>;

  /** Emails get an invite; people with only a phone number aren't told. */
  inviteMembers: (tripId: string, invitees: Invitee[]) => Promise<InviteResult>;
  approveJoinRequest: (tripId: string, requestId: string) => Promise<void>;
  denyJoinRequest: (tripId: string, requestId: string) => Promise<void>;
  setMemberRole: (
    tripId: string,
    memberIds: string[],
    role: AssignableRole,
  ) => Promise<void>;
  setMemberExempt: (
    tripId: string,
    memberId: string,
    exempt: boolean,
  ) => Promise<void>;
  removeMember: (tripId: string, memberId: string) => Promise<void>;
  /** Resolves to how many people it went to. */
  sendPaymentReminder: (
    tripId: string,
    reminder: PaymentReminder,
  ) => Promise<number>;

  /** "now" charges the wallet; "auto" locks once payments clear. */
  lockBookings: (tripId: string, planIds: string[], mode: LockMode) => void;
  closePoll: (tripId: string, pollId: string) => void;
  remindPollVoters: (tripId: string, pollId: string) => void;

  sendMessage: (tripId: string, text: string) => void;
  postAnnouncement: (tripId: string, announcement: AnnouncementInput) => void;
  unpinMessage: (tripId: string) => void;
  setChatMuted: (tripId: string, muted: boolean) => void;

  /** Sets up the wallet, or saves changes to it. */
  saveWallet: (trip: Trip, input: WalletInput) => Promise<void>;
  /** Shows the change right away, and takes it back if saving fails. */
  updateLedger: (trip: Trip, patch: Partial<LedgerSettings>) => Promise<void>;
  /** Records the split and shares it in the chat. */
  createSplit: (tripId: string, input: SplitInput) => Promise<void>;
  /** Records that a part of a split was paid back outside BRDRS. */
  markPaidBack: (
    tripId: string,
    split: Split,
    share: SplitShare,
  ) => Promise<void>;
  /**
   * Pays your part of a split back to whoever paid, from your BRDRS Wallet.
   * Needs instant settle.
   */
  payBack: (
    tripId: string,
    split: Split,
    share: SplitShare,
    pin: string,
  ) => Promise<void>;
  /**
   * Pays into the group wallet from your BRDRS Wallet. Resolves to what was
   * taken from it, in `input.currency`.
   */
  payIn: (tripId: string, input: PayInInput) => Promise<number>;
  /** Records a booking or cost paid for out of the group wallet. */
  recordSpend: (tripId: string, input: SpendInput) => Promise<void>;
  /** Asks members to pay what they owe, each with their own amount. */
  nudge: (trip: Trip, members: Member[]) => Promise<void>;
  /** Every payment in and out of the wallet, as CSV text. */
  getWalletCsv: (tripId: string) => Promise<string>;

  /**
   * Adds a room and puts `input.occupantIds` in it, or updates it when
   * `roomId` is given.
   */
  saveRoom: (
    tripId: string,
    input: RoomInput,
    roomId?: string,
  ) => Promise<SavedRoom>;
  /** Its occupants go back to "Not in a room". */
  deleteRoom: (tripId: string, room: Room) => Promise<void>;
  /**
   * Moves the member into the room, or out of every room with null. Shows
   * right away, and takes it back if saving fails.
   */
  assignRoom: (
    trip: Trip,
    memberId: string,
    roomId: string | null,
  ) => Promise<void>;
  /** Shows the change right away, and takes it back if saving fails. */
  setRoomSplit: (tripId: string, on: boolean) => Promise<void>;

  /** Shows the change right away, and takes it back if saving fails. */
  updateDocSettings: (trip: Trip, patch: Partial<DocSettings>) => Promise<void>;
  /** Adds a file that has already been uploaded. */
  addDocument: (tripId: string, input: DocumentInput) => Promise<void>;
  /** Shows the change right away, and takes it back if saving fails. */
  setDocVisibility: (
    tripId: string,
    doc: TripDocument,
    visibleTo: DocVisibility,
  ) => Promise<void>;
  deleteDocument: (tripId: string, doc: TripDocument) => Promise<void>;
  /** Keeps a reported document and clears the report. */
  dismissReport: (tripId: string, docId: string) => Promise<void>;
  /** Asks each member to upload each required document they're missing. */
  requestDocuments: (
    trip: Trip,
    requests: { docType: string; memberId: string }[],
  ) => Promise<void>;

  addChecklistItem: (tripId: string, input: ChecklistInput) => Promise<void>;
  /** Shows the change right away, and takes it back if saving fails. */
  updateChecklistItem: (
    tripId: string,
    item: ChecklistItem,
    patch: ChecklistPatch,
  ) => Promise<void>;
  removeChecklistItem: (tripId: string, itemId: string) => Promise<void>;
  /** Adds the template's items that aren't on the list yet. */
  applyTemplate: (
    tripId: string,
    templateId: string,
  ) => Promise<TemplateResult>;

  /** Puts the figures for closing the trip on it. */
  loadSettlement: (tripId: string) => Promise<void>;
  /** Refunds the leftover and tells everyone the trip is settled. */
  closeTrip: (tripId: string) => Promise<void>;
}

export interface AnnouncementInput {
  audience: AnnouncementAudience;
  text: string;
  pin: boolean;
}

export interface PaymentReminder {
  memberIds: string[];
  channels: ReminderChannel[];
  message: string;
}

export type LockMode = "now" | "auto";

export const TripsContext = createContext<TripsContextValue | null>(null);

export function useTrips() {
  const value = useContext(TripsContext);
  if (!value) throw new Error("useTrips must be used inside <TripsProvider>");
  return value;
}

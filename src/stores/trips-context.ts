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
  DocRequestInput,
  DocumentInput,
  RoomInput,
  RoomOption,
  SavedRoom,
  TemplateResult,
} from "@/services/logistics";
import type { PlanInput, PollInput } from "@/lib/schemas/itinerary";
import type {
  ImportFrom,
  ImportInput,
  ImportPreview,
  ImportResult,
  ImportSource,
  LockPreview,
  LockResult,
} from "@/services/itinerary";
import type {
  InviteInput,
  InviteResult,
  ReminderInput,
  ReminderPreview,
  TripInput,
} from "@/services/trips";
import type {
  AnnouncementAudience,
  AssignableRole,
  ChatMessage,
  ChecklistItem,
  DocSettings,
  DocVisibility,
  InviteExpiry,
  LedgerSettings,
  LockMode,
  Member,
  OfferingRef,
  Plan,
  Poll,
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

  /** Emails, texts, or notifies them in the app if they have an account. */
  inviteMembers: (tripId: string, input: InviteInput) => Promise<InviteResult>;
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
  setInviteExpiry: (tripId: string, expiry: InviteExpiry) => Promise<void>;
  /** The old link stops working straight away. */
  resetInviteLink: (tripId: string) => Promise<void>;
  /** Resolves to how many people it went to. */
  sendReminder: (tripId: string, reminder: ReminderInput) => Promise<number>;
  /** Who it would go to and what they'd get. Sends nothing. */
  previewReminder: (
    tripId: string,
    reminder: ReminderInput,
  ) => Promise<ReminderPreview>;

  addPlan: (tripId: string, plan: PlanInput) => Promise<void>;
  /** Plans that are locked or in a poll can't be changed. */
  updatePlan: (tripId: string, plan: Plan, input: PlanInput) => Promise<void>;
  /** A plan in a poll goes with its poll. Locked plans can't be removed. */
  removePlan: (tripId: string, planId: string) => Promise<void>;
  startPoll: (tripId: string, poll: PollInput) => Promise<void>;
  /** An open poll takes its plan with it; a closed one leaves it. */
  deletePoll: (tripId: string, pollId: string) => Promise<void>;
  /** Another choice for an open poll; the votes so far stay. */
  addPollOption: (
    tripId: string,
    poll: Poll,
    option: { label: string; pricePerPerson?: number; offering?: OfferingRef },
  ) => Promise<void>;
  /** What locking these plans would cost, and whether the trip is ready. */
  previewLock: (tripId: string, planIds: string[]) => Promise<LockPreview>;
  /**
   * "now" charges the wallet; "auto" locks once everyone going has paid.
   * Plans that can't be booked are listed in what it resolves to.
   */
  lockBookings: (
    tripId: string,
    planIds: string[],
    mode: LockMode,
  ) => Promise<LockResult>;
  /** Without an option, the one with the most votes wins. */
  closePoll: (
    tripId: string,
    pollId: string,
    optionId?: string,
  ) => Promise<void>;
  /** Resolves to how many people were reminded. */
  remindPollVoters: (tripId: string, pollId: string) => Promise<number>;
  /** The organizer signs off a plan a co-organizer added over the limit. */
  approvePlan: (tripId: string, planId: string) => Promise<void>;

  /** Your solo itineraries that can become a group trip. */
  importSources: () => Promise<ImportSource[]>;
  /** What importing an itinerary would bring over. Changes nothing. */
  importPreview: (from: ImportFrom) => Promise<ImportPreview>;
  /** Makes a draft trip from a solo itinerary, and selects it. */
  importItinerary: (input: ImportInput) => Promise<ImportResult>;
  /** Takes the imported plans and polls off the trip. */
  undoImport: (tripId: string) => Promise<void>;

  /** Gets the latest messages, keeping earlier ones already loaded. */
  loadChat: (tripId: string) => Promise<void>;
  loadEarlierMessages: (tripId: string) => Promise<void>;
  /** Searches every message, not only those loaded. */
  searchMessages: (tripId: string, query: string) => Promise<ChatMessage[]>;
  /** You've seen the chat up to now. Failing is harmless. */
  markChatRead: (tripId: string) => void;
  /**
   * Shows it in the chat straight away, then sends it. If that fails it
   * stays, marked failed, to send again or remove.
   */
  sendMessage: (tripId: string, text: string) => void;
  resendMessage: (tripId: string, localId: string) => void;
  /** Takes a message that didn't send out of the chat. */
  discardMessage: (tripId: string, localId: string) => void;
  /** Resolves to how many people were notified. */
  postAnnouncement: (
    tripId: string,
    announcement: AnnouncementInput,
  ) => Promise<number>;
  pinMessage: (tripId: string, messageId: string) => Promise<void>;
  unpinMessage: (tripId: string, messageId: string) => Promise<void>;
  /** Anyone's, as an organizer. It stays in the chat as deleted. */
  deleteMessage: (tripId: string, messageId: string) => Promise<void>;
  /** Shows the change right away, and takes it back if saving fails. */
  setChatMuted: (tripId: string, muted: boolean) => Promise<void>;

  /** Sets up the wallet, or saves changes to it. */
  saveWallet: (trip: Trip, input: WalletInput) => Promise<void>;
  /**
   * Stops or restarts auto-charge. The backend replaces the whole wallet, so
   * it takes the wallet as saved.
   */
  pauseAutoCharge: (
    trip: Trip,
    saved: WalletInput,
    paused: boolean,
  ) => Promise<void>;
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
  /** Room types of the hotels on the itinerary booked through BRDRS. */
  roomOptions: (tripId: string) => Promise<RoomOption[]>;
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
  /** Adds a file that has already been uploaded privately. */
  addDocument: (tripId: string, input: DocumentInput) => Promise<void>;
  /**
   * A fresh link to open a document with, or null when there isn't one. A
   * private file's works for about 5 minutes.
   */
  documentLink: (tripId: string, docId: string) => Promise<string | null>;
  /** Shows the change right away, and takes it back if saving fails. */
  setDocVisibility: (
    tripId: string,
    doc: TripDocument,
    visibleTo: DocVisibility,
  ) => Promise<void>;
  deleteDocument: (tripId: string, doc: TripDocument) => Promise<void>;
  /** Keeps a reported document and clears the report. */
  dismissReport: (tripId: string, docId: string) => Promise<void>;
  /** Asks each of them for whichever of these documents they're missing. */
  requestDocuments: (trip: Trip, input: DocRequestInput) => Promise<void>;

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

export const TripsContext = createContext<TripsContextValue | null>(null);

export function useTrips() {
  const value = useContext(TripsContext);
  if (!value) throw new Error("useTrips must be used inside <TripsProvider>");
  return value;
}

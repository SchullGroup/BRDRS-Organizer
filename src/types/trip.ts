export const CURRENCIES = ["NGN", "GHS", "GBP", "USD"] as const;
export type Currency = (typeof CURRENCIES)[number];

export type TripStatus = "draft" | "collecting" | "settled";
export type MemberRole = "organizer" | "co-organizer" | "member" | "invitee";
export type Rsvp = "going" | "maybe" | "pending" | "declined";

export interface Member {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  /** Currency the member pays in, when it isn't naira. */
  payCurrency?: Currency;
  role: MemberRole;
  rsvp: Rsvp;
  /** Naira paid into the group wallet so far. */
  paid: number;
  /** Excused from paying a share. */
  exempt?: boolean;
  /** Naira this member pays when contributions are custom per person. */
  share?: number;
  remindersSent: number;
  /** Payment reminders repeat until they've paid. */
  autoRemind?: boolean;
  invitedAt: string;
  lastActiveAt: string | null;
  isYou?: boolean;
}

export interface JoinRequest {
  id: string;
  name: string;
  /** How they found the trip, e.g. "Friend of Yusuf". */
  source: string;
  requestedAt: string;
}

export interface ReadinessItem {
  id: string;
  label: string;
  detail: string;
  state: "done" | "attention" | "blocked";
}

export interface Installment {
  id: string;
  /** ISO date, YYYY-MM-DD. */
  dueDate: string;
  label: string;
  /** Naira per person. */
  amount: number;
}

export interface ActionItem {
  id: string;
  title: string;
  detail: string;
  tone: "warning" | "danger" | "info";
  /** Path relative to the trip, e.g. "itinerary". */
  to: string;
}

export interface ActivityItem {
  id: string;
  actor: string;
  text: string;
  at: string;
}

export interface Trip {
  id: string;
  name: string;
  destination: string;
  /** ISO dates, YYYY-MM-DD. Drafts may not have them yet. */
  startDate: string | null;
  endDate: string | null;
  rsvpDeadline: string | null;
  status: TripStatus;
  coverImageUrl?: string;
  note: string;
  budgetPerPerson: number;
  maxGroupSize: number;
  /** Bookings above this naira amount need the organizer's approval. */
  approvalThreshold: number;
  currencies: Currency[];
  approveJoinRequests: boolean;
  coOrganizersEditMoney: boolean;
  trustedContacts: boolean;
  inviteCode: string;
  inviteOpens: number;
  members: Member[];
  joinRequests: JoinRequest[];
  readiness: ReadinessItem[];
  paymentSchedule: Installment[];
  /** Null until the organizer sets up the group wallet. */
  wallet: WalletSettings | null;
  /** Naira in the group wallet not yet spent on locked bookings. */
  walletBalance: number;
  plans: Plan[];
  polls: Poll[];
  splits: Split[];
  ledger: LedgerSettings;
  /** Oldest first. */
  messages: ChatMessage[];
  pinnedMessageId: string | null;
  /** The organizer turned off chat notifications for themselves. */
  chatMuted: boolean;
  /** Where the group is staying, once it's booked. */
  stay?: Stay;
  rooms: Room[];
  /** Each person pays their own room's cost instead of an even share. */
  roomSplit: boolean;
  documents: TripDocument[];
  docSettings: DocSettings;
  /** Who was last asked to upload which required document. */
  docRequests: DocRequest[];
  checklist: ChecklistItem[];
  settlement: SettlementState;
  /** Open items that aren't derived from members, polls or join requests. */
  actionItems: ActionItem[];
  activity: ActivityItem[];
}

/**
 * "same": everyone pays budgetPerPerson. "custom": each member pays their
 * own `share`, on the same schedule scaled to it.
 */
export type ContributionMode = "same" | "custom";

export interface WalletSettings {
  mode: ContributionMode;
  /** Charge each member's BRDRS Wallet, then Card, on due dates. */
  autoCharge: boolean;
  /** 3 days before, on the due date, then every 3 days until paid. */
  autoRemind: boolean;
  /** Naira a co-organizer can spend from the wallet; 0 means they can't. */
  coOrganizerSpendLimit: number;
}

export type SplitMethod = "even" | "custom" | "by-room";

export interface SplitShare {
  memberId: string;
  /** Naira this member owes of the split. */
  amount: number;
  /** Paid back to whoever paid, or covered by the wallet. */
  settled: boolean;
  /** The organizer nudged them to pay it back. */
  nudged?: boolean;
}

export interface Split {
  id: string;
  title: string;
  /** Naira. */
  amount: number;
  /** The member who paid. Absent when the wallet paid on its own. */
  paidBy?: string;
  /** Paid out of the group wallet rather than someone's own pocket. */
  fromWallet: boolean;
  method: SplitMethod;
  shares: SplitShare[];
  /** ISO date, YYYY-MM-DD: when the cost was for. */
  date: string;
  createdAt: string;
  /** A receipt is attached, for the final statement. */
  receipt?: boolean;
}

/* ---------- Rooms ---------- */

/** A room type on the stay's booking, used to import rooms. */
export interface BookedRoom {
  type: string;
  /** Naira per night for the whole room. */
  pricePerNight: number;
  beds: number;
}

export interface Stay {
  name: string;
  booking: BookedRoom[];
}

export interface Room {
  id: string;
  name: string;
  type: string;
  /** Naira per night for the whole room. */
  pricePerNight: number;
  /** How many people it sleeps. */
  beds: number;
  occupantIds: string[];
}

/* ---------- Documents & checklist ---------- */

export type DocVisibility = "everyone" | "organizers";

export interface TripDocument {
  id: string;
  name: string;
  fileType: "pdf" | "img";
  sizeKb: number;
  /** Member who uploaded it. */
  uploadedBy: string;
  /** ISO date, YYYY-MM-DD. */
  addedAt: string;
  visibleTo: DocVisibility;
  /**
   * The required document this is, like "Passport". Required documents are
   * encrypted and only organizers can open them.
   */
  requirement?: string;
  /** Set while a member's report is waiting for review. */
  report?: { by: string; reason: string };
}

export interface DocSettings {
  /** Members can upload their own passports and tickets. */
  membersCanUpload: boolean;
  /** Who sees a new upload unless the uploader picks otherwise. */
  defaultVisibility: DocVisibility;
  /** Documents every member going must upload, like "Passport". */
  required: string[];
}

export interface DocRequest {
  requirement: string;
  memberId: string;
  at: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  /** "everyone" packs their own; "shared" is one person bringing it for all. */
  kind: "everyone" | "shared";
  /** Shared items: who's bringing it. */
  assigneeId?: string;
  /** Shared items: it's packed. */
  done?: boolean;
  /** Everyone items: members who've ticked it off in the app. */
  packedBy: string[];
}

/* ---------- Settlement ---------- */

export type LeftoverChoice = "refund" | "keep";

export interface SettlementState {
  /** What happens to money left in the wallet when the trip closes. */
  leftover: LeftoverChoice;
  /** Set once the trip is closed and statements are sent. */
  closedAt: string | null;
  /** Naira that was left in the wallet at close. */
  leftoverAtClose?: number;
}

export interface LedgerSettings {
  defaultMethod: SplitMethod;
  /** How long people have to pay back a split. */
  payBackHours: number;
  /** Remind people who owe every 3 days. */
  autoNudge: boolean;
  /** Pay back from the BRDRS Wallet or Card in one tap. */
  instantSettle: boolean;
}

export type AnnouncementAudience = "everyone" | "going" | "unpaid";

export type ChatAttachment =
  | { kind: "file"; name: string; sizeKb: number }
  | { kind: "location"; name: string; address: string };

export interface ChatMessage {
  id: string;
  /** Member who sent it; system notices have none. */
  authorId?: string;
  text: string;
  at: string;
  /** A split request shared in the chat. */
  splitId?: string;
  attachment?: ChatAttachment;
  /** Set on announcements: who they went to. */
  announcement?: AnnouncementAudience;
  /** Members who have read it, for your own messages. */
  seenBy?: number;
}

export type PlanCategory =
  "Experience" | "Food" | "Nightlife" | "Transport" | "Stay";

/**
 * "held": reserved with the supplier but not paid for.
 * "in-poll": waiting on a poll; its price comes from the poll's options.
 */
export type PlanStatus = "locked" | "held" | "in-poll";

export interface Plan {
  id: string;
  /** ISO date, YYYY-MM-DD. */
  date: string;
  /** 24-hour "HH:MM". */
  time: string;
  title: string;
  category: PlanCategory;
  /** Naira per person; 0 while the plan is in a poll. */
  pricePerPerson: number;
  /** How many members are booked in. */
  going: number;
  bookingRef?: string;
  status: PlanStatus;
  pollId?: string;
  /** Lock automatically once payments clear. */
  autoLock?: boolean;
}

export interface PollOption {
  id: string;
  label: string;
  votes: number;
  /** Naira per person if this option wins. */
  pricePerPerson?: number;
}

export interface Poll {
  id: string;
  question: string;
  /** Day of the trip the poll is about, if any. */
  date?: string;
  createdBy: string;
  status: "open" | "closed";
  closesOn?: string;
  closedOn?: string;
  options: PollOption[];
  /** Members who have voted. */
  voted: number;
  /** The itinerary plan the winner fills in. */
  planId?: string;
  winnerAdded?: boolean;
}

export type ReminderChannel = "push" | "sms" | "email";
export type ReminderCadence = "once" | "until-paid";
